// Studio Desk for Mac — a native window around the Studio Desk website.
// Your projects stay in sync with the phone and browser through your sign-in.
// Files the site saves (PDFs, backups) go to Downloads; printing uses the Mac print dialog.
import AppKit
import WebKit

let homeURL = URL(string: UserDefaults.standard.string(forKey: "StartURL") ?? "https://creez-studio.github.io/studio-desk/")!

/* Pages of Studio Desk itself open in the app; everything else (WhatsApp, Gmail, client sites) opens in the browser. */
func isApp(_ url: URL) -> Bool {
  guard ["http", "https"].contains(url.scheme?.lowercased() ?? ""), url.host == homeURL.host, url.port == homeURL.port else { return false }
  return url.path.hasPrefix(homeURL.path) || url.path + "/" == homeURL.path
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
  var window: NSWindow!
  var web: WKWebView!

  func applicationDidFinishLaunching(_ note: Notification) {
    buildMenu()
    let cfg = WKWebViewConfiguration()
    cfg.websiteDataStore = .default()
    cfg.userContentController.add(self, name: "sd")
    cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
    web = WKWebView(frame: .zero, configuration: cfg)
    web.navigationDelegate = self
    web.uiDelegate = self
    web.allowsBackForwardNavigationGestures = true
    if #available(macOS 13.3, *) { web.isInspectable = true }

    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    window.title = "Studio Desk"
    window.minSize = NSSize(width: 420, height: 480)
    window.contentView = web
    window.delegate = self
    window.isReleasedWhenClosed = false
    if !window.setFrameUsingName("StudioDeskMain") { window.center() }
    window.setFrameAutosaveName("StudioDeskMain")
    window.makeKeyAndOrderFront(nil)
    web.load(URLRequest(url: homeURL))
    NSApp.activate(ignoringOtherApps: true)
  }

  /* closing the window keeps the app running, like Mail; clicking the Dock icon brings it back */
  func windowShouldClose(_ sender: NSWindow) -> Bool { sender.orderOut(nil); return false }
  func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { showWindow(); return true }
  @objc func showWindow() { window.makeKeyAndOrderFront(nil) }

  /* save anything still being typed before quitting */
  func applicationShouldTerminate(_ app: NSApplication) -> NSApplication.TerminateReply {
    web.evaluateJavaScript("try { if (window.Store && Store.pending) Store.save(true); } catch (e) {} true") { _, _ in
      NSApp.reply(toApplicationShouldTerminate: true)
    }
    return .terminateLater
  }

  // MARK: menus
  func buildMenu() {
    let main = NSMenu()
    func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
      let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
      i.keyEquivalentModifierMask = mods
      if let t = target { i.target = t }
      return i
    }
    func menu(_ title: String, _ items: [NSMenuItem]) {
      let top = NSMenuItem(); let m = NSMenu(title: title)
      items.forEach { m.addItem($0) }
      top.submenu = m; main.addItem(top)
    }
    menu("Studio Desk", [
      item("About Studio Desk", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(),
      item("Hide Studio Desk", #selector(NSApplication.hide(_:)), "h"),
      item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
      item("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
      item("Quit Studio Desk", #selector(NSApplication.terminate(_:)), "q")])
    menu("Edit", [
      item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), .separator(),
      item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"),
      item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a")])
    menu("View", [
      item("Reload", #selector(reload), "r", target: self), .separator(),
      item("Actual Size", #selector(zoomReset), "0", target: self),
      item("Zoom In", #selector(zoomIn), "=", target: self),
      item("Zoom Out", #selector(zoomOut), "-", target: self), .separator(),
      item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
    menu("Go", [
      item("Dashboard", #selector(goHome), "1", target: self),
      item("Back", #selector(goBack), "[", target: self),
      item("Forward", #selector(goForward), "]", target: self)])
    let win = [item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), item("Zoom", #selector(NSWindow.performZoom(_:))),
               .separator(), item("Studio Desk", #selector(showWindow), "0", [.command, .option], target: self)]
    menu("Window", win)
    NSApp.mainMenu = main
    NSApp.windowsMenu = main.items.last?.submenu
  }
  @objc func reload() { web.url == nil || web.url?.scheme == "about" ? web.load(URLRequest(url: homeURL)) : web.reload() }
  @objc func zoomReset() { web.pageZoom = 1 }
  @objc func zoomIn() { web.pageZoom = min(2, web.pageZoom + 0.1) }
  @objc func zoomOut() { web.pageZoom = max(0.5, web.pageZoom - 0.1) }
  @objc func goHome() { showWindow(); web.evaluateJavaScript("location.hash = '#/dashboard'") }
  @objc func goBack() { web.goBack() }
  @objc func goForward() { web.goForward() }

  // MARK: links and navigation
  func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let url = action.request.url else { return decisionHandler(.cancel) }
    let scheme = url.scheme?.lowercased() ?? ""
    if action.shouldPerformDownload { return decisionHandler(.download) }
    if ["about", "blob", "data"].contains(scheme) || isApp(url) || action.targetFrame?.isMainFrame == false { return decisionHandler(.allow) }
    NSWorkspace.shared.open(url)
    decisionHandler(.cancel)
  }
  func webView(_ w: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
    decisionHandler(response.canShowMIMEType ? .allow : .download)
  }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    if let url = action.request.url { openURL(url) }
    return nil
  }
  func webView(_ w: WKWebView, didFailProvisionalNavigation nav: WKNavigation!, withError error: Error) {
    let e = error as NSError
    if e.code == NSURLErrorCancelled || e.domain == "WebKitErrorDomain" { return }
    w.loadHTMLString("""
      <body style="font:15px -apple-system;background:#f4f3f0;color:#1c1c1c;display:grid;place-items:center;height:90vh;text-align:center">
      <div><h2>No internet connection</h2><p style="color:#85837e">Studio Desk needs the internet to load and sync your projects.</p>
      <p><a href="\(homeURL.absoluteString)" style="background:#1c1c1c;color:#fff;padding:10px 18px;border-radius:9px;text-decoration:none">Try again</a></p></div></body>
      """, baseURL: nil)
  }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

  #if TESTING   // test builds only: run a script from SD_TEST_JS after the page loads and write the result to SD_TEST_OUT
  func webView(_ w: WKWebView, didFinish nav: WKNavigation!) {
    let env = ProcessInfo.processInfo.environment
    guard let path = env["SD_TEST_JS"], let js = try? String(contentsOfFile: path, encoding: .utf8), let out = env["SD_TEST_OUT"], w.url?.scheme != "about" else { return }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
      w.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
        let text: String
        switch r { case .success(let v): text = "\(v ?? "nil")"; case .failure(let e): text = "ERROR \(e)" }
        try? text.write(toFile: out, atomically: true, encoding: .utf8)
      }
    }
  }
  #endif

  // MARK: alert, confirm, prompt, file picker
  func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
    let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK"); a.runModal(); completionHandler()
  }
  func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
    let a = NSAlert(); a.messageText = message; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
    completionHandler(a.runModal() == .alertFirstButtonReturn)
  }
  func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
    let a = NSAlert(); a.messageText = prompt; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
    let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24)); field.stringValue = defaultText ?? ""; a.accessoryView = field
    completionHandler(a.runModal() == .alertFirstButtonReturn ? field.stringValue : nil)
  }
  func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = p.allowsMultipleSelection
    panel.canChooseDirectories = false
    panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
  }

  // MARK: messages from the page (js/native.js)
  func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let b = message.body as? [String: Any], let type = b["type"] as? String else { return }
    switch type {
    case "save":
      guard let data = Data(base64Encoded: b["data"] as? String ?? "") else { return }
      let url = uniqueDownload(b["name"] as? String ?? "Studio Desk file")
      do {
        try data.write(to: url)
        if url.pathExtension.lowercased() == "pdf" { NSWorkspace.shared.open(url) }   // PDFs open in Preview; backups just save
      } catch { alert("Could not save \(url.lastPathComponent)", error.localizedDescription) }
    case "print": printPage()
    case "open": if let s = b["url"] as? String, let u = URL(string: s) { openURL(u) }
    default: break
    }
  }

  func openURL(_ u: URL) { if isApp(u) { web.load(URLRequest(url: u)) } else { NSWorkspace.shared.open(u) } }

  func uniqueDownload(_ raw: String) -> URL {
    let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
    var name = raw.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
    if name.isEmpty || name.hasPrefix(".") { name = "Studio Desk file" + name }
    let base = (name as NSString).deletingPathExtension, ext = (name as NSString).pathExtension
    var url = dir.appendingPathComponent(name), n = 2
    while FileManager.default.fileExists(atPath: url.path) {
      url = dir.appendingPathComponent(ext.isEmpty ? "\(base) \(n)" : "\(base) \(n).\(ext)"); n += 1
    }
    return url
  }

  /* A4, no margins: the documents bring their own. In the dialog choose PDF → Save as PDF, or a printer. */
  func printPage() {
    let info = NSPrintInfo.shared.copy() as! NSPrintInfo
    info.paperSize = NSSize(width: 595.28, height: 841.89)
    info.topMargin = 0; info.bottomMargin = 0; info.leftMargin = 0; info.rightMargin = 0
    info.isHorizontallyCentered = false; info.isVerticallyCentered = false
    let op = web.printOperation(with: info)
    op.jobTitle = window.title
    if let path = UserDefaults.standard.string(forKey: "PrintTestPath") {     // used only to test printing
      op.printInfo.jobDisposition = .save
      op.printInfo.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = URL(fileURLWithPath: path)
      op.showsPrintPanel = false; op.showsProgressPanel = false
    }
    op.view?.frame = web.bounds
    op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
  }

  func alert(_ title: String, _ text: String) {
    let a = NSAlert(); a.messageText = title; a.informativeText = text; a.runModal()
  }

  // MARK: ordinary downloads (anything the page links to that it cannot show)
  func webView(_ w: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
  func webView(_ w: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
  func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
    completionHandler(uniqueDownload(suggestedFilename))
  }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
