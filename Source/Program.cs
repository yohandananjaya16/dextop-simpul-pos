using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Timer = System.Threading.Timer;

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        bool serviceOnly = Array.IndexOf(args, "--serve-only") >= 0;
        try
        {
            string data = Environment.GetEnvironmentVariable("COUNTER_POS_DATA_DIR");
            if (String.IsNullOrWhiteSpace(data))
                data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Counter POS");
            data = Path.GetFullPath(data);
            Directory.CreateDirectory(data);
            using (var dataLock = OpenRegisterLock(data))
            {
                if (serviceOnly) RestoreStagedDatabases(data);
                using (var server = new RegisterServer(data, AppDomain.CurrentDomain.BaseDirectory))
                {
                if (serviceOnly)
                {
                    server.Start();
                    string readyFile = Environment.GetEnvironmentVariable("COUNTER_POS_READY_FILE");
                    File.WriteAllText(String.IsNullOrWhiteSpace(readyFile) ? Path.Combine(data, "session.url") : readyFile, server.Url);
                    int parentId;
                    if (Array.IndexOf(args, "--watch-stdin") >= 0)
                    {
                        using (Stream input = Console.OpenStandardInput())
                            while (input.ReadByte() != -1) { }
                    }
                    else if (Int32.TryParse(Environment.GetEnvironmentVariable("COUNTER_POS_PARENT_PID"), out parentId))
                    {
                        using (var parent = Process.GetProcessById(parentId)) parent.WaitForExit();
                    }
                    else Thread.Sleep(Timeout.Infinite);
                }
                else
                {
                    server.Start();
                    string edge = FindEdge();
                    string profile = Path.Combine(data, "EdgeProfile", Guid.NewGuid().ToString("N"));
                    var start = new ProcessStartInfo(edge, "--app=" + server.Url + " --no-first-run --disable-background-mode --user-data-dir=\"" + profile + "\"")
                    {
                        UseShellExecute = false
                    };
                    try
                    {
                        using (Process window = Process.Start(start)) window.WaitForExit();
                        while (server.UiRecentlyActive) Thread.Sleep(1000);
                    }
                    finally
                    {
                        try { if (Directory.Exists(profile)) Directory.Delete(profile, true); }
                        catch (IOException) { }
                        catch (UnauthorizedAccessException) { }
                    }
                }
                }
            }
        }
        catch (Exception error)
        {
            if (serviceOnly)
            {
                int code = error.HResult & 0xffff;
                Environment.ExitCode = error is IOException && (code == 32 || code == 33) ? 32 : 1;
            }
            else MessageBox.Show("Could not open Counter POS.\n\n" + error.Message, "Counter POS", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static FileStream OpenRegisterLock(string data)
    {
        for (int attempt = 0; ; attempt++)
        {
            try { return new FileStream(Path.Combine(data, "register.lock"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
            catch (IOException error)
            {
                int code = error.HResult & 0xffff;
                if (attempt >= 15 || (code != 32 && code != 33)) throw;
                Thread.Sleep(150);
            }
        }
    }

    private static void RestoreStagedDatabases(string data)
    {
        foreach (string name in new[] { "register.sqlite3", "erp.sqlite3" })
        {
            string current = Path.Combine(data, name);
            string staged = current + ".restore";
            if (!File.Exists(staged)) continue;
            if (File.Exists(current))
                File.Replace(staged, current, current + ".before-restore-" + Guid.NewGuid().ToString("N"), true);
            else File.Move(staged, current);
        }
    }

    private static string FindEdge()
    {
        foreach (string directory in new[] {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) })
        {
            string path = Path.Combine(directory, "Microsoft", "Edge", "Application", "msedge.exe");
            if (File.Exists(path)) return path;
        }
        throw new FileNotFoundException("Microsoft Edge is required to display the POS window.");
    }
}

internal sealed class RegisterDocument
{
    public string deviceId { get; set; }
    public long revision { get; set; }
    public long syncedRevision { get; set; }
    public string syncedEndpoint { get; set; }
    public string updatedAt { get; set; }
    public object state { get; set; }
}

internal sealed class StateUpdate
{
    public long revision { get; set; }
    public Dictionary<string, object> state { get; set; }
}

internal sealed class SyncConfiguration
{
    public string endpoint { get; set; }
    public string bearerToken { get; set; }
}

internal sealed class RegisterServer : IDisposable
{
    private const int MaxBody = 8 * 1024 * 1024;
    private readonly object gate = new object();
    private readonly TcpListener listener = new TcpListener(IPAddress.Loopback, 0);
    private readonly string key;
    private readonly string html;
    private readonly string databasePath;
    private readonly RegisterDatabase database;
    private readonly string settingsPath;
    private RegisterDocument document;
    private Timer timer;
    private Timer backupTimer;
    private string backupFolder;
    private string backupLabel = "Backup location not set";
    private long backupGeneration;
    private long copiedGeneration = -1;
    private int backupRunning;
    private volatile bool stopped;
    private string syncLabel = "Checking ERP configuration";
    private string activeEndpoint;
    private int syncRunning;
    private int failures;
    private DateTime retryAfter;
    private string authority;
    private long lastUiActivity = DateTime.UtcNow.Ticks;

    public string Url { get { return "http://" + authority + "/"; } }
    public bool UiRecentlyActive
    {
        get { return DateTime.UtcNow.Ticks - Interlocked.Read(ref lastUiActivity) < TimeSpan.FromSeconds(30).Ticks; }
    }

    public RegisterServer(string dataDirectory, string appDirectory)
    {
        byte[] secret = new byte[32];
        using (var random = RandomNumberGenerator.Create()) random.GetBytes(secret);
        key = Convert.ToBase64String(secret);
        databasePath = Path.Combine(dataDirectory, "register.sqlite3");
        string legacyPath = Path.Combine(dataDirectory, "register.json");
        string localSettings = Path.Combine(dataDirectory, "erp-sync.json");
        settingsPath = File.Exists(localSettings) ? localSettings : Path.Combine(appDirectory, "erp-sync.json");
        database = new RegisterDatabase(databasePath);
        try
        {
            string existing = database.ReadDocument();
            string previous = existing ?? (File.Exists(legacyPath) ? File.ReadAllText(legacyPath) : null);
            document = previous == null
                ? new RegisterDocument { deviceId = Guid.NewGuid().ToString("N") }
                : Json().Deserialize<RegisterDocument>(previous);
            if (document == null || String.IsNullOrEmpty(document.deviceId))
                throw new InvalidDataException("The local register data file could not be read.");
            if (existing == null) WriteDocument(document);
            backupFolder = database.ReadBackupFolder();
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Counter.POS.html"))
                html = stream == null ? "" : new StreamReader(stream, Encoding.UTF8).ReadToEnd();
        }
        catch { database.Dispose(); throw; }
    }

    private static JavaScriptSerializer Json()
    {
        return new JavaScriptSerializer { MaxJsonLength = MaxBody * 2, RecursionLimit = 64 };
    }

    public void Start()
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        listener.Start(16);
        authority = "127.0.0.1:" + ((IPEndPoint)listener.LocalEndpoint).Port;
        var thread = new Thread(Accept) { IsBackground = true };
        thread.Start();
        timer = new Timer(Sync, null, 0, 3000);
        backupTimer = new Timer(Backup, null, 0, 2000);
    }

    private void Accept()
    {
        while (!stopped)
        {
            try
            {
                var client = listener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(delegate { Handle(client); });
            }
            catch (SocketException) { if (stopped) return; }
            catch (ObjectDisposedException) { return; }
        }
    }

    private void Handle(TcpClient client)
    {
        using (client)
        {
            client.ReceiveTimeout = 3000;
            client.SendTimeout = 3000;
            using (NetworkStream stream = client.GetStream())
            {
                try
                {
                    string[] lines = ReadHeaders(stream).Split(new[] { "\r\n" }, StringSplitOptions.None);
                    string[] request = lines[0].Split(' ');
                    if (request.Length != 3) { Respond(stream, 400, "Bad request"); return; }
                    var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    for (int i = 1; i < lines.Length; i++)
                    {
                        int colon = lines[i].IndexOf(':');
                        if (colon > 0) headers[lines[i].Substring(0, colon)] = lines[i].Substring(colon + 1).Trim();
                    }
                    string host;
                    if (!headers.TryGetValue("Host", out host) || host != authority) { Respond(stream, 403, "Forbidden"); return; }
                    if (request[0] == "GET" && request[1] == "/")
                    {
                        Interlocked.Exchange(ref lastUiActivity, DateTime.UtcNow.Ticks);
                        string boot;
                        lock (gate) boot = Json().Serialize(new { key, document.revision, document.state, backupFolder }).Replace("<", "\\u003c");
                        Respond(stream, 200, html.Replace("<!--DESKTOP_BOOT-->", "<script>window.counterDesktop=" + boot + ";</script>"), "text/html");
                        return;
                    }
                    if (request[1] != "/state" && request[1] != "/sync" && request[1] != "/backup") { Respond(stream, 404, "Not found"); return; }
                    string suppliedKey;
                    if (!headers.TryGetValue("X-Counter-Key", out suppliedKey) || suppliedKey != key) { Respond(stream, 403, "Forbidden"); return; }
                    if (request[0] == "GET" && request[1] == "/sync")
                    {
                        Interlocked.Exchange(ref lastUiActivity, DateTime.UtcNow.Ticks);
                        lock (gate) Respond(stream, 200, Json().Serialize(new { label = syncLabel, backupLabel, document.revision, document.syncedRevision }), "application/json");
                        return;
                    }
                    if (request[0] != "POST" || request[1] == "/sync") { Respond(stream, 404, "Not found"); return; }
                    int length;
                    string contentLength;
                    if (!headers.TryGetValue("Content-Length", out contentLength) || !Int32.TryParse(contentLength, out length) || length <= 0 || length > MaxBody)
                    { Respond(stream, 400, "Invalid body size"); return; }
                    byte[] bytes = new byte[length];
                    int received = 0;
                    while (received < length)
                    {
                        int count = stream.Read(bytes, received, length - received);
                        if (count == 0) throw new EndOfStreamException();
                        received += count;
                    }
                    string body = Encoding.UTF8.GetString(bytes);
                    if (request[1] == "/backup") { ConfigureBackup(stream, Json().Deserialize<string>(body)); return; }
                    StateUpdate update = Json().Deserialize<StateUpdate>(body);
                    if (update == null || update.state == null) { Respond(stream, 400, "Missing register state"); return; }
                    lock (gate)
                    {
                        if (update.revision != document.revision) { Respond(stream, 409, "Register changed. Reopen the window."); return; }
                        var next = CopyDocument();
                        next.revision++;
                        next.updatedAt = DateTime.UtcNow.ToString("o");
                        next.state = update.state;
                        WriteDocument(next);
                        document = next;
                        if (activeEndpoint != null) syncLabel = "ERP sync pending";
                        Respond(stream, 200, Json().Serialize(new { revision = next.revision }), "application/json");
                    }
                }
                catch (IOException) { TryError(stream); }
                catch (ArgumentException) { TryError(stream); }
                catch (InvalidOperationException) { TryError(stream); }
                catch (UnauthorizedAccessException) { TryError(stream); }
            }
        }
    }

    private static string ReadHeaders(Stream stream)
    {
        using (var buffer = new MemoryStream())
        {
            int suffix = 0;
            while (buffer.Length < 16384)
            {
                int value = stream.ReadByte();
                if (value == -1) throw new EndOfStreamException();
                buffer.WriteByte((byte)value);
                suffix = (suffix << 8) | value;
                if (suffix == 0x0d0a0d0a) return Encoding.ASCII.GetString(buffer.ToArray());
            }
            throw new IOException("Request headers too large.");
        }
    }

    private static void Respond(Stream stream, int status, string text, string type = "text/plain")
    {
        byte[] body = Encoding.UTF8.GetBytes(text);
        string reason = status == 200 ? "OK" : status == 400 ? "Bad Request" : status == 403 ? "Forbidden"
            : status == 404 ? "Not Found" : status == 409 ? "Conflict" : "Internal Server Error";
        byte[] header = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + " " + reason + "\r\nContent-Type: " + type + "; charset=utf-8\r\nContent-Length: " + body.Length +
            "\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nCross-Origin-Resource-Policy: same-origin\r\n\r\n");
        stream.Write(header, 0, header.Length);
        stream.Write(body, 0, body.Length);
    }

    private static void TryError(Stream stream)
    {
        try { Respond(stream, 500, "Local register request failed."); }
        catch (IOException) { }
        catch (SocketException) { }
    }

    private RegisterDocument CopyDocument()
    {
        return new RegisterDocument { deviceId = document.deviceId, revision = document.revision,
            syncedRevision = document.syncedRevision, syncedEndpoint = document.syncedEndpoint, updatedAt = document.updatedAt, state = document.state };
    }

    private void WriteDocument(RegisterDocument next)
    {
        database.SaveDocument(Json().Serialize(next));
        backupGeneration++;
        if (!String.IsNullOrEmpty(backupFolder))
        {
            backupLabel = "Backup pending";
            if (backupTimer != null) ThreadPool.QueueUserWorkItem(Backup);
        }
    }

    private void ConfigureBackup(Stream stream, string requested)
    {
        string folder = (requested ?? "").Trim();
        if (folder.Length != 0)
        {
            if (folder.Length < 3 || !Char.IsLetter(folder[0]) || folder[1] != ':' || (folder[2] != '\\' && folder[2] != '/'))
            { Respond(stream, 400, "Enter a full drive and folder path, such as E:\\POS-Backup."); return; }
            folder = Path.GetFullPath(folder);
            if (String.Equals(folder.TrimEnd('\\'), Path.GetDirectoryName(databasePath).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase))
            { Respond(stream, 400, "Choose a folder separate from the primary register database."); return; }
            if (!Directory.Exists(folder))
            { Respond(stream, 400, "Create or connect the backup folder first."); return; }
        }
        lock (gate)
        {
            database.SaveBackupFolder(folder);
            backupFolder = folder;
            backupGeneration++;
            backupLabel = folder.Length == 0 ? "Backup location not set" : "Backup pending";
        }
        Respond(stream, 200, Json().Serialize(new { backupFolder = folder }), "application/json");
        ThreadPool.QueueUserWorkItem(Backup);
    }

    private void Backup(object unused)
    {
        if (Interlocked.Exchange(ref backupRunning, 1) != 0) return;
        string folder = null;
        long generation = -1;
        try
        {
            string destination;
            lock (gate)
            {
                if (stopped || String.IsNullOrEmpty(backupFolder) || copiedGeneration == backupGeneration) return;
                folder = backupFolder;
                generation = backupGeneration;
                destination = Path.Combine(folder, "Counter-POS-" + document.deviceId + ".sqlite3");
            }
            RegisterDatabase.Backup(databasePath, destination);
            lock (gate)
            {
                if (backupFolder != folder) return;
                copiedGeneration = generation;
                backupLabel = backupGeneration == generation ? "Backup up to date" : "Backup pending";
            }
        }
        catch (IOException) { BackupFailed(folder); }
        catch (UnauthorizedAccessException) { BackupFailed(folder); }
        finally { Interlocked.Exchange(ref backupRunning, 0); }
    }

    private void BackupFailed(string folder)
    {
        lock (gate)
        {
            if (backupFolder == folder) backupLabel = "Backup pending · Check backup drive";
        }
    }

    private void Sync(object unused)
    {
        if (Interlocked.Exchange(ref syncRunning, 1) != 0) return;
        try
        {
            SyncConfiguration config = File.Exists(settingsPath) ? Json().Deserialize<SyncConfiguration>(File.ReadAllText(settingsPath)) : null;
            if (config == null || String.IsNullOrWhiteSpace(config.endpoint))
            {
                lock (gate) { activeEndpoint = null; syncLabel = "Local only · ERP setup needed"; }
                return;
            }
            Uri endpoint;
            if (!Uri.TryCreate(config.endpoint, UriKind.Absolute, out endpoint) || endpoint.Scheme != Uri.UriSchemeHttps || !String.IsNullOrEmpty(endpoint.UserInfo))
            { lock (gate) syncLabel = "ERP setup error · HTTPS required"; return; }
            RegisterDocument snapshot;
            lock (gate)
            {
                if (activeEndpoint != endpoint.AbsoluteUri)
                {
                    activeEndpoint = endpoint.AbsoluteUri;
                    failures = 0;
                    retryAfter = DateTime.MinValue;
                }
                if (document.revision == 0 || (document.syncedEndpoint == activeEndpoint && document.revision <= document.syncedRevision))
                {
                    syncLabel = document.revision == 0 ? "ERP configured · No sales queued" : "ERP synced";
                    return;
                }
                if (DateTime.UtcNow < retryAfter) return;
                snapshot = CopyDocument();
                syncLabel = "Syncing to ERP";
            }
            string id = snapshot.deviceId + ":" + snapshot.revision;
            byte[] payload = Encoding.UTF8.GetBytes(Json().Serialize(new {
                schemaVersion = 1, snapshot.deviceId, snapshot.revision, snapshot.updatedAt, snapshot.state
            }));
            var request = (HttpWebRequest)WebRequest.Create(endpoint);
            request.Method = "POST";
            request.ContentType = "application/json";
            request.AllowAutoRedirect = false;
            request.Timeout = 8000;
            request.ReadWriteTimeout = 8000;
            request.Headers["Idempotency-Key"] = id;
            string bearer = Environment.GetEnvironmentVariable("COUNTER_POS_ERP_TOKEN");
            if (String.IsNullOrWhiteSpace(bearer)) bearer = config.bearerToken;
            if (!String.IsNullOrWhiteSpace(bearer)) request.Headers["Authorization"] = "Bearer " + bearer.Trim();
            request.ContentLength = payload.Length;
            using (Stream body = request.GetRequestStream()) body.Write(payload, 0, payload.Length);
            using (var response = (HttpWebResponse)request.GetResponse())
            {
                if ((int)response.StatusCode < 200 || (int)response.StatusCode >= 300) throw new IOException("ERP did not accept the snapshot.");
            }
            lock (gate)
            {
                var next = CopyDocument();
                next.syncedRevision = snapshot.revision;
                next.syncedEndpoint = endpoint.AbsoluteUri;
                WriteDocument(next);
                document = next;
                failures = 0;
                retryAfter = DateTime.MinValue;
                syncLabel = document.revision == document.syncedRevision ? "ERP synced" : "ERP sync pending";
            }
        }
        catch (Exception error)
        {
            var webError = error as WebException;
            var response = webError == null ? null : webError.Response as HttpWebResponse;
            string detail = response == null ? "" : " (HTTP " + (int)response.StatusCode + ")";
            if (response != null) response.Dispose();
            lock (gate)
            {
                failures = Math.Min(6, failures + 1);
                retryAfter = DateTime.UtcNow.AddSeconds(Math.Min(120, 3 * (1 << failures)));
                syncLabel = "ERP pending · Retrying" + detail;
            }
        }
        finally { Interlocked.Exchange(ref syncRunning, 0); }
    }

    public void Dispose()
    {
        stopped = true;
        if (timer != null) timer.Dispose();
        if (backupTimer != null) backupTimer.Dispose();
        listener.Stop();
        lock (gate) database.Dispose();
    }
}
