using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

internal sealed class RegisterDatabase : IDisposable
{
    private const int Row = 100;
    private const int Done = 101;
    private IntPtr db;

    public RegisterDatabase(string path)
    {
        try
        {
            Check(Native.sqlite3_open_v2(Utf8(path), out db, 6, IntPtr.Zero));
            Exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;");
            Exec("CREATE TABLE IF NOT EXISTS register (id INTEGER PRIMARY KEY CHECK(id=1), document TEXT NOT NULL);" +
                 "CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);");
            if (Read("SELECT json_valid('{}')") == "1")
            {
                Exec("CREATE VIEW IF NOT EXISTS sales AS SELECT json_extract(value,'$.number') AS invoice_number, value AS record FROM register, json_each(document,'$.state.sales');" +
                     "CREATE VIEW IF NOT EXISTS held_sales AS SELECT json_extract(value,'$.number') AS invoice_number, value AS record FROM register, json_each(document,'$.state.held');" +
                     "CREATE VIEW IF NOT EXISTS cash_movements AS SELECT key AS entry, value AS record FROM register, json_each(document,'$.state.cash');" +
                     "CREATE VIEW IF NOT EXISTS register_closes AS SELECT key AS entry, value AS record FROM register, json_each(document,'$.state.closes');" +
                     "CREATE VIEW IF NOT EXISTS loyalty_customers AS SELECT key AS mobile, value AS record FROM register, json_each(document,'$.state.customers');" +
                     "CREATE VIEW IF NOT EXISTS invoice_payments AS SELECT s.invoice_number, p.key AS entry, p.value AS record FROM sales s, json_each(s.record,'$.payments') p;" +
                     "CREATE VIEW IF NOT EXISTS invoice_returns AS SELECT s.invoice_number, r.key AS item_code, r.value AS quantity FROM sales s, json_each(s.record,'$.returns') r;");
            }
        }
        catch { Dispose(); throw; }
    }

    public string ReadDocument() { return Read("SELECT document FROM register WHERE id=1"); }
    public string ReadBackupFolder() { return Read("SELECT value FROM settings WHERE name='backupFolder'"); }
    public void SaveDocument(string json) { Write("INSERT OR REPLACE INTO register VALUES (1,?)", json); }
    public void SaveBackupFolder(string folder) { Write("INSERT OR REPLACE INTO settings VALUES ('backupFolder',?)", folder); }

    public static void Backup(string source, string destination)
    {
        string temporary = destination + "." + Guid.NewGuid().ToString("N") + ".tmp";
        IntPtr input = IntPtr.Zero, output = IntPtr.Zero;
        try
        {
            if (Native.sqlite3_open_v2(Utf8(source), out input, 1, IntPtr.Zero) != 0 ||
                Native.sqlite3_open_v2(Utf8(temporary), out output, 6, IntPtr.Zero) != 0)
                throw new IOException("Could not open the backup database.");
            Native.sqlite3_busy_timeout(input, 5000);
            IntPtr copy = Native.sqlite3_backup_init(output, Utf8("main"), input, Utf8("main"));
            if (copy == IntPtr.Zero) throw new IOException("Could not initialize the SQLite backup.");
            int step = Native.sqlite3_backup_step(copy, -1);
            int finish = Native.sqlite3_backup_finish(copy);
            if (step != Done || finish != 0) throw new IOException("The SQLite backup could not be completed.");
            Native.sqlite3_close(output);
            output = IntPtr.Zero;
            if (!Native.MoveFileEx(temporary, destination, 9))
                throw new IOException("Could not replace the backup file (Windows error " + Marshal.GetLastWin32Error() + ").");
        }
        finally
        {
            if (output != IntPtr.Zero) Native.sqlite3_close(output);
            if (input != IntPtr.Zero) Native.sqlite3_close(input);
            if (File.Exists(temporary)) File.Delete(temporary);
        }
    }

    private static byte[] Utf8(string value) { return Encoding.UTF8.GetBytes(value + "\0"); }

    private string Read(string sql)
    {
        IntPtr statement = Prepare(sql);
        try
        {
            int result = Native.sqlite3_step(statement);
            if (result == Done) return null;
            if (result != Row) Check(result);
            int length = Native.sqlite3_column_bytes(statement, 0);
            byte[] value = new byte[length];
            if (length > 0) Marshal.Copy(Native.sqlite3_column_text(statement, 0), value, 0, length);
            return Encoding.UTF8.GetString(value);
        }
        finally { Native.sqlite3_finalize(statement); }
    }

    private void Write(string sql, string value)
    {
        IntPtr statement = Prepare(sql);
        try
        {
            byte[] utf8 = Utf8(value);
            Check(Native.sqlite3_bind_text(statement, 1, utf8, utf8.Length - 1, new IntPtr(-1)));
            int result = Native.sqlite3_step(statement);
            if (result != Done) Check(result);
        }
        finally { Native.sqlite3_finalize(statement); }
    }

    private IntPtr Prepare(string sql)
    {
        IntPtr statement;
        Check(Native.sqlite3_prepare_v2(db, Utf8(sql), -1, out statement, IntPtr.Zero));
        return statement;
    }

    private void Exec(string sql) { Check(Native.sqlite3_exec(db, Utf8(sql), IntPtr.Zero, IntPtr.Zero, IntPtr.Zero)); }
    private void Check(int result)
    {
        if (result != 0) throw new IOException("SQLite operation failed (" + result + "): " + Marshal.PtrToStringAnsi(Native.sqlite3_errmsg(db)));
    }

    public void Dispose()
    {
        if (db != IntPtr.Zero) { Native.sqlite3_close(db); db = IntPtr.Zero; }
    }

    private static class Native
    {
        private const string Library = "winsqlite3.dll";
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] internal static extern bool MoveFileEx(string source, string destination, int flags);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_open_v2(byte[] file, out IntPtr db, int flags, IntPtr vfs);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_close(IntPtr db);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern IntPtr sqlite3_errmsg(IntPtr db);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_exec(IntPtr db, byte[] sql, IntPtr callback, IntPtr arg, IntPtr error);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_prepare_v2(IntPtr db, byte[] sql, int bytes, out IntPtr statement, IntPtr tail);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_bind_text(IntPtr statement, int index, byte[] text, int bytes, IntPtr destructor);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_step(IntPtr statement);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_finalize(IntPtr statement);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_column_bytes(IntPtr statement, int index);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern IntPtr sqlite3_column_text(IntPtr statement, int index);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_busy_timeout(IntPtr db, int ms);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern IntPtr sqlite3_backup_init(IntPtr output, byte[] outputName, IntPtr input, byte[] inputName);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_backup_step(IntPtr backup, int pages);
        [DllImport(Library, CallingConvention = CallingConvention.Cdecl)] internal static extern int sqlite3_backup_finish(IntPtr backup);
    }
}
