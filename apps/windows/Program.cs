// Studio Desk for Windows: the Studio Desk website in its own window (Microsoft Edge WebView2, built into Windows 10 and 11).
// Downloads go to the Downloads folder, Print uses the Windows print dialog, outside links open in your browser,
// and WhatsApp links open the WhatsApp app directly.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program
{
    [STAThread]
    static void Main()
    {
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new MainForm());
    }
}

class MainForm : Form
{
    const string Home = "https://creez-studio.github.io/studio-desk/";
    const string Offline = "<body style=\"font:15px Segoe UI;background:#f4f3f0;color:#1c1c1c;display:grid;place-items:center;height:90vh;text-align:center\"><div>"
        + "<h2>No internet connection</h2><p style=\"color:#85837e\">Studio Desk needs the internet to load and sync your projects.</p>"
        + "<p><a href=\"" + Home + "\" style=\"background:#1c1c1c;color:#fff;padding:10px 18px;border-radius:9px;text-decoration:none\">Try again</a></p></div></body>";
    readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(244, 243, 240) };

    public MainForm()
    {
        Text = "Studio Desk";
        Size = new Size(1280, 820);
        MinimumSize = new Size(480, 520);
        StartPosition = FormStartPosition.CenterScreen;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        Controls.Add(web);
        Load += async (s, e) =>
        {
            try
            {
                var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "StudioDesk");
                await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, folder));
            }
            catch (Exception ex)
            {
                var ask = MessageBox.Show("Studio Desk needs Microsoft Edge WebView2. It comes with Windows 10 and 11 but seems to be missing.\n\nOpen the download page?\n\n" + ex.Message,
                    "Studio Desk", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
                if (ask == DialogResult.Yes) Open("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
                Close();
                return;
            }
            var c = web.CoreWebView2;
            c.Settings.IsStatusBarEnabled = false;
            c.NewWindowRequested += (o, a) => { a.Handled = true; if (IsApp(a.Uri)) c.Navigate(a.Uri); else Open(a.Uri); };
            c.NavigationStarting += (o, a) =>
            {
                if (IsApp(a.Uri) || a.Uri.StartsWith("data:") || a.Uri.StartsWith("about:")) return;
                a.Cancel = true;
                Open(a.Uri);
            };
            c.NavigationCompleted += (o, a) =>
            {
                if (!a.IsSuccess && a.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled && a.WebErrorStatus != CoreWebView2WebErrorStatus.ConnectionAborted)
                    c.NavigateToString(Offline);
            };
            c.Navigate(Home);
        };
    }

    static bool IsApp(string url) => url.StartsWith("https://creez-studio.github.io/studio-desk", StringComparison.OrdinalIgnoreCase);

    static void Open(string url)
    {
        var direct = WhatsAppDirect(url);
        if (direct != null) { try { Process.Start(new ProcessStartInfo(direct) { UseShellExecute = true }); return; } catch { } }
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
    }

    /* wa.me links open the WhatsApp app itself (when it is installed) instead of a browser page */
    static string WhatsAppDirect(string url)
    {
        if (!Uri.TryCreate(url, UriKind.Absolute, out var u)) return null;
        var host = u.Host.ToLowerInvariant();
        if (host != "wa.me" && host != "api.whatsapp.com" && host != "web.whatsapp.com") return null;
        using (var key = Microsoft.Win32.Registry.ClassesRoot.OpenSubKey("whatsapp")) { if (key == null) return null; }
        string phone = host == "wa.me" ? u.AbsolutePath.Trim('/') : "", text = "";
        foreach (var part in u.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var kv = part.Split('=', 2);
            var v = kv.Length > 1 ? Uri.UnescapeDataString(kv[1].Replace("+", " ")) : "";
            if (kv[0] == "phone") phone = v;
            if (kv[0] == "text") text = v;
        }
        phone = new string(phone.Where(char.IsDigit).ToArray());
        return "whatsapp://send?" + (phone.Length > 0 ? "phone=" + phone + "&" : "") + "text=" + Uri.EscapeDataString(text);
    }
}
