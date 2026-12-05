// Four Fold for Mac — a native window around the Four Fold website.
// Your projects stay in sync with the phone and browser through your sign-in.
// Files the site saves (PDFs, backups) go to Downloads; printing uses the Mac print dialog.
// WhatsApp links open the WhatsApp app directly, and WhatsApp messages set for later arrive as notifications.
import AppKit
import WebKit
import UserNotifications

let homeURL = URL(string: UserDefaults.standard.string(forKey: "StartURL") ?? "https://creez-studio.github.io/studio-desk/")!

/* Pages of Four Fold itself open in the app; everything else (WhatsApp, Gmail, client sites) opens in the browser. */
func isApp(_ url: URL) -> Bool {
  guard ["http", "https"].contains(url.scheme?.lowercased() ?? ""), url.host == homeURL.host, url.port == homeURL.port else { return false }
  return url.path.hasPrefix(homeURL.path) || url.path + "/" == homeURL.path
}

#if TESTING   // test builds record what they would open instead of opening it
func testLog(_ s: String) {
  guard let p = ProcessInfo.processInfo.environment["SD_TEST_LOG"] else { return }
  let line = s + "\n"
  if let h = FileHandle(forWritingAtPath: p) { h.seekToEndOfFile(); h.write(line.data(using: .utf8)!); h.closeFile() } else { try? line.write(toFile: p, atomically: true, encoding: .utf8) }
}
#endif

func enc(_ s: String) -> String { s.addingPercentEncoding(withAllowedCharacters: CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")) ?? "" }

/* wa.me / api.whatsapp.com links → the WhatsApp app itself (no browser page, no "Allow" prompt) */
func whatsappDirect(_ u: URL) -> URL? {
  guard let host = u.host?.lowercased(), ["wa.me", "api.whatsapp.com", "web.whatsapp.com", "whatsapp.com", "www.whatsapp.com"].contains(host),
        let probe = URL(string: "whatsapp://send"), NSWorkspace.shared.urlForApplication(toOpen: probe) != nil else { return nil }
  var phone = host == "wa.me" ? u.path.trimmingCharacters(in: CharacterSet(charactersIn: "/")) : "", text = ""
  for q in URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems ?? [] {
    if q.name == "phone" { phone = q.value ?? "" }
    if q.name == "text" { text = q.value ?? "" }
  }
  phone = phone.filter { $0.isNumber }
  return URL(string: "whatsapp://send?" + (phone.isEmpty ? "" : "phone=\(phone)&") + "text=" + enc(text))
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate, UNUserNotificationCenterDelegate {
  var window: NSWindow!
  var web: WKWebView!
  var pendingRemind: String?
  var pageReady = false
  var notifyAllowed = false
  var askedNotify = false

  func applicationWillFinishLaunching(_ note: Notification) { UNUserNotificationCenter.current().delegate = self }

  func applicationDidFinishLaunching(_ note: Notification) {
    buildMenu()
    let cfg = WKWebViewConfiguration()
    cfg.applicationNameForUserAgent = "Version/18.0 Safari/605.1.15 StudioDesk/3"   // tells the site this app can share, remind and make project folders
    cfg.websiteDataStore = .default()
    cfg.userContentController.add(self, name: "sd")
    cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
    web = WKWebView(frame: .zero, configuration: cfg)
    web.navigationDelegate = self
    web.uiDelegate = self
    web.allowsBackForwardNavigationGestures = true
    if #available(macOS 13.3, *) { web.isInspectable = true }

    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    window.title = "Four Fold"
    window.minSize = NSSize(width: 420, height: 480)
    window.contentView = web
    window.delegate = self
    window.isReleasedWhenClosed = false
    if !window.setFrameUsingName("StudioDeskMain") { window.center() }
    window.setFrameAutosaveName("StudioDeskMain")
    window.makeKeyAndOrderFront(nil)
    web.load(URLRequest(url: homeURL))
    NSApp.activate(ignoringOtherApps: true)
    UNUserNotificationCenter.current().getNotificationSettings { s in DispatchQueue.main.async { self.notifyAllowed = s.authorizationStatus == .authorized } }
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
    menu("Four Fold", [
      item("About Four Fold", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(),
      item("Hide Four Fold", #selector(NSApplication.hide(_:)), "h"),
      item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
      item("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
      item("Quit Four Fold", #selector(NSApplication.terminate(_:)), "q")])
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
               .separator(), item("Four Fold", #selector(showWindow), "0", [.command, .option], target: self)]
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
    openOutside(url)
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
      <div><h2>No internet connection</h2><p style="color:#85837e">Four Fold needs the internet to load and sync your projects.</p>
      <p><a href="\(homeURL.absoluteString)" style="background:#1c1c1c;color:#fff;padding:10px 18px;border-radius:9px;text-decoration:none">Try again</a></p></div></body>
      """, baseURL: nil)
  }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

  func webView(_ w: WKWebView, didFinish nav: WKNavigation!) {
    pageReady = w.url?.scheme != "about"
    if pageReady, let id = pendingRemind { pendingRemind = nil; openReminder(id) }
    #if TESTING   // test builds only: run a script from SD_TEST_JS after the page loads and write the result to SD_TEST_OUT
    let env = ProcessInfo.processInfo.environment
    guard let path = env["SD_TEST_JS"], let js = try? String(contentsOfFile: path, encoding: .utf8), let out = env["SD_TEST_OUT"], w.url?.scheme != "about" else { return }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
      w.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
        let text: String
        switch r { case .success(let v): text = "\(v ?? "nil")"; case .failure(let e): text = "ERROR \(e)" }
        try? text.write(toFile: out, atomically: true, encoding: .utf8)
      }
    }
    #endif
  }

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
      let url = uniqueDownload(b["name"] as? String ?? "Four Fold file")
      do {
        try data.write(to: url)
        if url.pathExtension.lowercased() == "pdf" { NSWorkspace.shared.open(url) }   // PDFs open in Preview; backups just save
      } catch { alert("Could not save \(url.lastPathComponent)", error.localizedDescription) }
    case "print": printPage()
    case "open": if let s = b["url"] as? String, let u = URL(string: s) { openURL(u) }
    case "share": share(b)
    case "fs": fileOp(b)
    case "reminders": setReminders(b["items"] as? [[String: Any]] ?? [])
    case "due":
      #if TESTING
      testLog("due " + (b["id"] as? String ?? "")); return
      #endif
      NSApp.requestUserAttention(.criticalRequest)                  // the Dock icon bounces until you look
      if !notifyAllowed && !window.isVisible { window.orderFrontRegardless() }   // no notifications allowed: show the reminder bar
    default: break
    }
  }

  // MARK: project folders (js/folders.js) — everything stays inside the chosen projects folder
  var projectsRoot: URL {
    if let s = UserDefaults.standard.string(forKey: "ProjectsRoot") { return URL(fileURLWithPath: s, isDirectory: true) }
    return FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Documents/Four Fold Projects", isDirectory: true)
  }
  func safeRel(_ s: String) -> String? {
    let parts = s.split(separator: "/").map(String.init)
    if parts.isEmpty || parts.contains(where: { $0 == ".." || $0 == "." || $0.hasPrefix("~") }) { return nil }
    return parts.joined(separator: "/")
  }
  func fsError(_ s: String) -> NSError { NSError(domain: "FourFold", code: 1, userInfo: [NSLocalizedDescriptionKey: s]) }
  func fsReply(_ id: Int, _ ok: Bool, _ r: String?) {
    let json = (try? JSONSerialization.data(withJSONObject: [r.map { $0 as Any } ?? NSNull()])).flatMap { String(data: $0, encoding: .utf8) } ?? "[null]"
    web.evaluateJavaScript("window.sdFsDone && window.sdFsDone(\(id), \(ok), \(json)[0])")
  }
  func fileOp(_ b: [String: Any]) {
    let id = b["id"] as? Int ?? 0, fm = FileManager.default
    do {
      switch b["op"] as? String ?? "" {
      case "pick":
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true; panel.canChooseFiles = false; panel.canCreateDirectories = true
        panel.prompt = "Use this folder"; panel.message = "Where should Four Fold make project folders?"
        panel.directoryURL = projectsRoot.deletingLastPathComponent()
        panel.beginSheetModal(for: window) { r in
          if r == .OK, let u = panel.url { UserDefaults.standard.set(u.path, forKey: "ProjectsRoot"); self.fsReply(id, true, u.path) } else { self.fsReply(id, true, nil) }
        }
      case "mkdirs":
        guard let rel = safeRel(b["rel"] as? String ?? "") else { throw fsError("Bad folder name") }
        let base = projectsRoot.appendingPathComponent(rel, isDirectory: true)
        try fm.createDirectory(at: base, withIntermediateDirectories: true)
        for d in b["dirs"] as? [String] ?? [] { if let r = safeRel(d) { try fm.createDirectory(at: base.appendingPathComponent(r, isDirectory: true), withIntermediateDirectories: true) } }
        for f in b["files"] as? [[String: Any]] ?? [] {
          guard let r = safeRel(f["path"] as? String ?? "") else { continue }
          let u = base.appendingPathComponent(r)
          if !fm.fileExists(atPath: u.path) { try (f["text"] as? String ?? "").write(to: u, atomically: true, encoding: .utf8) }
        }
        fsReply(id, true, base.path)
      case "write":
        guard let rel = safeRel(b["path"] as? String ?? ""), let data = Data(base64Encoded: b["data"] as? String ?? "") else { throw fsError("Bad file") }
        let u = projectsRoot.appendingPathComponent(rel)
        try fm.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: u, options: .atomic)
        fsReply(id, true, u.path)
      case "open":
        guard let rel = safeRel(b["path"] as? String ?? "") else { throw fsError("Bad folder") }
        NSWorkspace.shared.open(projectsRoot.appendingPathComponent(rel, isDirectory: true))
        fsReply(id, true, nil)
      default: fsReply(id, false, "Unknown request")
      }
    } catch { fsReply(id, false, error.localizedDescription) }
  }

  func openURL(_ u: URL) { if isApp(u) { web.load(URLRequest(url: u)) } else { openOutside(u) } }
  func openOutside(_ u: URL) {
    #if TESTING
    testLog("open " + (whatsappDirect(u) ?? u).absoluteString); return
    #else
    NSWorkspace.shared.open(whatsappDirect(u) ?? u)
    #endif
  }

  /* Share PDF + text. With a WhatsApp number: open that chat with the text and put the PDF on the clipboard (⌘V attaches it).
     Otherwise the Mac share menu (Mail, Messages, AirDrop, WhatsApp…). */
  func share(_ b: [String: Any]) {
    let text = b["text"] as? String ?? "", phone = (b["phone"] as? String ?? "").filter { $0.isNumber }
    var file: URL?
    if let data = Data(base64Encoded: b["data"] as? String ?? ""), !data.isEmpty {
      let dir = FileManager.default.temporaryDirectory.appendingPathComponent("Four Fold", isDirectory: true)
      try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      var name = (b["name"] as? String ?? "document.pdf").replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
      if name.isEmpty || name.hasPrefix(".") { name = "document.pdf" }
      let u = dir.appendingPathComponent(name)
      if (try? data.write(to: u)) != nil { file = u }
    }
    if !phone.isEmpty, let chat = whatsappDirect(URL(string: "https://wa.me/\(phone)?text=" + enc(text))!) {
      #if TESTING
      testLog("share-wa " + chat.absoluteString.prefix(60) + " file=" + (file?.lastPathComponent ?? "") + " bytes=\((try? Data(contentsOf: file!).count) ?? 0)"); return
      #endif
      if let f = file { NSPasteboard.general.clearContents(); NSPasteboard.general.writeObjects([f as NSURL]) }
      NSWorkspace.shared.open(chat)
      return
    }
    var items: [Any] = []
    if let f = file { items.append(f) }
    if !text.isEmpty { items.append(text) }
    if file != nil && !text.isEmpty { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(text, forType: .string) }  // some apps take only the file
    #if TESTING
    testLog("share-picker items=\(items.count)"); return
    #endif
    let picker = NSSharingServicePicker(items: items)
    showWindow()
    picker.show(relativeTo: NSRect(x: web.bounds.midX - 1, y: web.bounds.midY, width: 2, height: 2), of: web, preferredEdge: .minY)
  }

  // MARK: reminders for WhatsApp messages set to go later
  func setReminders(_ items: [[String: Any]]) {
    let center = UNUserNotificationCenter.current()
    center.getPendingNotificationRequests { old in
      center.removePendingNotificationRequests(withIdentifiers: old.map { $0.identifier }.filter { $0.hasPrefix("sd-") })
      let now = Date()
      for it in items {
        guard let id = it["id"] as? String, let ms = it["at"] as? Double else { continue }
        let date = Date(timeIntervalSince1970: ms / 1000)
        guard date > now else { continue }
        let c = UNMutableNotificationContent()
        c.title = it["title"] as? String ?? "Four Fold"
        c.body = it["body"] as? String ?? ""
        c.sound = .default
        c.userInfo = ["id": id]
        let when = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
        center.add(UNNotificationRequest(identifier: "sd-" + id, content: c, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)))
      }
      #if TESTING
      testLog("reminders \(items.count) first=" + ((items.first?["title"] as? String) ?? ""))
      #endif
    }
    #if TESTING
    return
    #endif
    if !items.isEmpty && !askedNotify {
      askedNotify = true
      center.requestAuthorization(options: [.alert, .sound, .badge]) { ok, _ in DispatchQueue.main.async { self.notifyAllowed = ok } }
    }
  }
  func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    done([.banner, .sound])
  }
  func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
    if let id = r.notification.request.content.userInfo["id"] as? String {
      DispatchQueue.main.async { self.showWindow(); NSApp.activate(ignoringOtherApps: true); if self.pageReady { self.openReminder(id) } else { self.pendingRemind = id } }
    }
    done()
  }
  func openReminder(_ id: String) {
    let safe = id.filter { $0.isLetter || $0.isNumber || $0 == "-" }
    web.evaluateJavaScript("location.hash = '#/remind/\(safe)'")
  }

  func uniqueDownload(_ raw: String) -> URL {
    let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
    var name = raw.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
    if name.isEmpty || name.hasPrefix(".") { name = "Four Fold file" + name }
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
