package com.creezstudio.studiodesk;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.OutputStream;

/* Studio Desk for Android: the Studio Desk website in a full-screen app.
   Files it saves go to Downloads/Studio Desk; Share and Print use the phone's own share sheet and print service.
   WhatsApp links open the WhatsApp app, Share sends the PDF straight into the client's chat,
   and WhatsApp messages set for later come back as notifications. */
public class MainActivity extends Activity {
  static final String HOME = "https://creez-studio.github.io/studio-desk/";
  static final int PICK_FILE = 7;
  static final String OFFLINE = "<html><body style=\"font:16px sans-serif;background:#f4f3f0;color:#1c1c1c;display:flex;align-items:center;justify-content:center;height:90vh;text-align:center;padding:20px\">"
    + "<div><h2>No internet connection</h2><p style=\"color:#85837e\">Studio Desk needs the internet to load and sync your projects.</p>"
    + "<p><a href=\"" + HOME + "\" style=\"display:inline-block;background:#1c1c1c;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none\">Try again</a></p></div></body></html>";

  WebView web;
  ValueCallback<Uri[]> pendingPick;

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setSupportMultipleWindows(false);
    s.setJavaScriptCanOpenWindowsAutomatically(true);
    s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " StudioDeskApp/1.1 StudioDesk/2");   // tells the site this app can remind
    CookieManager.getInstance().setAcceptCookie(true);
    WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
    web.addJavascriptInterface(new Bridge(), "SDNative");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (isApp(u)) return false;
        openOutside(u);
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) v.loadDataWithBaseURL(null, OFFLINE, "text/html", "utf-8", null);
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (pendingPick != null) pendingPick.onReceiveValue(null);
        pendingPick = cb;
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try { startActivityForResult(Intent.createChooser(pick, "Choose a file"), PICK_FILE); }
        catch (ActivityNotFoundException e) { pendingPick = null; return false; }
        return true;
      }
    });
    if (saved != null) web.restoreState(saved);
    else web.loadUrl(startUrl(getIntent()));
  }

  static boolean isApp(Uri u) {
    return u != null && "https".equals(u.getScheme()) && "creez-studio.github.io".equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/studio-desk");
  }
  static String startUrl(Intent i) {
    Uri d = i == null ? null : i.getData();
    return isApp(d) ? d.toString() : HOME;
  }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    Uri d = i.getData();
    if (!isApp(d)) return;
    String frag = d.getFragment();
    String cur = web.getUrl();
    /* a reminder tapped while the app is open: jump to it without reloading */
    if (frag != null && frag.startsWith("/remind/") && cur != null && isApp(Uri.parse(cur))) {
      String id = frag.substring(8).replaceAll("[^A-Za-z0-9-]", "");
      web.evaluateJavascript("location.hash = '#/remind/" + id + "'", null);
    } else web.loadUrl(d.toString());
  }
  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
  @Override protected void onPause() {
    web.evaluateJavascript("try { if (window.Store && Store.pending) Store.save(true); } catch (e) {}", null);
    CookieManager.getInstance().flush();
    web.onPause();
    super.onPause();
  }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    super.onActivityResult(req, res, data);
    if (req == PICK_FILE && pendingPick != null) {
      Uri u = res == RESULT_OK && data != null ? data.getData() : null;
      pendingPick.onReceiveValue(u == null ? null : new Uri[] { u });
      pendingPick = null;
    }
  }

  static boolean isWhatsApp(Uri u) {
    String h = u.getHost() == null ? "" : u.getHost().toLowerCase();
    return "wa.me".equals(h) || "api.whatsapp.com".equals(h) || "web.whatsapp.com".equals(h) || "whatsapp".equals(u.getScheme());
  }
  /* start an intent in WhatsApp, else WhatsApp Business; false if neither is installed */
  boolean inWhatsApp(Intent i) {
    for (String pkg : new String[] { "com.whatsapp", "com.whatsapp.w4b" }) {
      try { startActivity(new Intent(i).setPackage(pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; }
      catch (ActivityNotFoundException e) { /* try the next one */ }
    }
    return false;
  }

  void openOutside(Uri u) {
    if (isWhatsApp(u) && inWhatsApp(new Intent(Intent.ACTION_VIEW, u))) return;
    try {
      Intent i = "mailto".equals(u.getScheme()) ? new Intent(Intent.ACTION_SENDTO, u) : new Intent(Intent.ACTION_VIEW, u);
      startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    } catch (ActivityNotFoundException e) { toast("No app on this phone can open that link"); }
  }
  void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

  /* messages from the page (js/native.js) */
  class Bridge {
    @JavascriptInterface public void post(final String json) { runOnUiThread(() -> handle(json)); }
  }

  void handle(String json) {
    try {
      JSONObject m = new JSONObject(json);
      String type = m.optString("type"), name = m.optString("name"), mime = m.optString("mime", "application/octet-stream");
      switch (type) {
        case "save": {
          Uri u = save(name, mime, m.optString("data"));
          if (mime.equals("application/pdf")) {
            try { startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); }
            catch (ActivityNotFoundException e) { toast("Saved to Downloads/Studio Desk"); }
          } else toast("Saved to Downloads/Studio Desk: " + name);
          break;
        }
        case "share": {
          String data = m.optString("data");
          Uri u = data.isEmpty() ? null : save(name, mime, data);
          Intent send = new Intent(Intent.ACTION_SEND).setType(u != null ? mime : "text/plain").putExtra(Intent.EXTRA_TEXT, m.optString("text"));
          if (u != null) send.putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
          String phone = m.optString("phone").replaceAll("[^0-9]", "");
          /* with the client's number: straight into their WhatsApp chat, PDF and text together */
          if (!phone.isEmpty() && inWhatsApp(new Intent(send).putExtra("jid", phone + "@s.whatsapp.net"))) break;
          startActivity(Intent.createChooser(send, m.optString("title", "Share")));
          break;
        }
        case "print": {
          String title = m.optString("title", "Studio Desk");
          PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
          pm.print(title, web.createPrintDocumentAdapter(title),
            new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).setMinMargins(PrintAttributes.Margins.NO_MARGINS).build());
          break;
        }
        case "reminders": {
          JSONArray items = m.optJSONArray("items");
          ReminderReceiver.set(this, items == null ? new JSONArray() : items);
          if (items != null && items.length() > 0 && android.os.Build.VERSION.SDK_INT >= 33
              && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 9);
          break;
        }
        case "open": {
          Uri u = Uri.parse(m.optString("url"));
          if (isApp(u)) web.loadUrl(u.toString()); else openOutside(u);
          break;
        }
      }
    } catch (Exception e) { toast("Could not do that: " + e.getMessage()); }
  }

  /* writes into Downloads/Studio Desk (no storage permission needed on Android 10 and later) */
  Uri save(String name, String mime, String b64) throws Exception {
    byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
    String safe = name.replaceAll("[\\\\/:*?\"<>|]", "-");
    if (safe.isEmpty()) safe = "Studio Desk file";
    ContentResolver cr = getContentResolver();
    ContentValues v = new ContentValues();
    v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
    v.put(MediaStore.Downloads.MIME_TYPE, mime);
    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Studio Desk");
    v.put(MediaStore.Downloads.IS_PENDING, 1);
    Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
    if (u == null) throw new Exception("the Downloads folder is not available");
    try (OutputStream o = cr.openOutputStream(u)) { o.write(bytes); }
    v.clear();
    v.put(MediaStore.Downloads.IS_PENDING, 0);
    cr.update(u, v, null, null);
    return u;
  }
}
