using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class Launcher
{
    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [STAThread]
    private static void Main()
    {
        try
        {
            foreach (Process process in Process.GetProcessesByName("Counter POS"))
            {
                using (process)
                {
                    IntPtr window = process.MainWindowHandle;
                    if (window == IntPtr.Zero || process.MainWindowTitle != "Counter POS") continue;
                    if (IsIconic(window)) ShowWindowAsync(window, 9);
                    if (SetForegroundWindow(window)) return;
                }
            }
            string installed = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs", "Counter POS", "Counter POS.exe");
            string app = File.Exists(installed) ? installed : null;
            Version newest = new Version(0, 0);
            string stamp = Path.Combine(Path.GetDirectoryName(installed), "resources", "pos-version.txt");
            Version version;
            if (app != null && File.Exists(stamp) && Version.TryParse(File.ReadAllText(stamp).Trim(), out version)) newest = version;
            string releases = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "ReactDesktop", "Release");
            if (Directory.Exists(releases))
            {
                foreach (string release in Directory.GetDirectories(releases))
                {
                    string candidate = Path.Combine(release, "win-unpacked", "Counter POS.exe");
                    if (Version.TryParse(Path.GetFileName(release), out version) && version > newest && File.Exists(candidate))
                    {
                        newest = version;
                        app = candidate;
                    }
                }
            }
            if (app == null) throw new FileNotFoundException("Install Counter POS and open it again.");
            Process.Start(new ProcessStartInfo(app) { WorkingDirectory = Path.GetDirectoryName(app) }).Dispose();
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Counter POS", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
