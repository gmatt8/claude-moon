import Cocoa
import WebKit
import UserNotifications
import CryptoKit
// Everything needed is inside the app; data lives in Application Support, readable only by you.
let SERVER = Bundle.main.resourcePath! + "/server", DATA = NSHomeDirectory() + "/Library/Application Support/Claude Moon"
let KEY = SymmetricKey(size: .bits256).withUnsafeBytes { $0.map { String(format: "%02x", $0) }.joined() } // new at every start
let PORT = Int(ProcessInfo.processInfo.environment["MOON_PORT"] ?? "") ?? 3160, BASE = "http://127.0.0.1:\(PORT)"
let TEST = ProcessInfo.processInfo.environment["MOON_TEST"]

final class MoonWebView: WKWebView {
  func file(_ p: NSPasteboard) -> [String] { ((p.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL]) ?? []).map(\.path) }
  func js(_ f: String, _ a: [Any]) {
    let d = try! JSONSerialization.data(withJSONObject: a)
    evaluateJavaScript("\(f)(...\(String(data: d, encoding: .utf8)!))", completionHandler: nil)
  }
  override func draggingEntered(_ s: NSDraggingInfo) -> NSDragOperation {
    if file(s.draggingPasteboard).isEmpty { return super.draggingEntered(s) }; js("dropHint", [true]); return .copy }
  override func draggingUpdated(_ s: NSDraggingInfo) -> NSDragOperation { file(s.draggingPasteboard).isEmpty ? super.draggingUpdated(s) : .copy }
  override func draggingExited(_ s: NSDraggingInfo?) { js("dropHint", [false]); super.draggingExited(s) }
  override func prepareForDragOperation(_ s: NSDraggingInfo) -> Bool { file(s.draggingPasteboard).isEmpty ? super.prepareForDragOperation(s) : true }
  override func performDragOperation(_ s: NSDraggingInfo) -> Bool {
    let f = file(s.draggingPasteboard); if f.isEmpty { return super.performDragOperation(s) }
    let p = convert(s.draggingLocation, from: nil); js("dropHint", [false]); js("paths", [f, p.x, isFlipped ? p.y : bounds.height - p.y]); return true }
  @objc func pasteAny(_ x: Any?) {
    let f = file(.general)
    if f.isEmpty { NSApp.sendAction(NSSelectorFromString("paste:"), to: nil, from: x) } else { js("paths", [f, -1, -1]) } }
}

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, UNUserNotificationCenterDelegate {
  var win: NSWindow!, web: MoonWebView!, server: Process?, quitting = false, restarts: [Date] = [], observer: NSKeyValueObservation?
  func applicationDidFinishLaunching(_ n: Notification) {
    try? FileManager.default.createDirectory(atPath: DATA, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    menu()
    // Notifications must arrive even when the window is hidden.
    activity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "Following your conversations")
    if TEST == nil { let u = UNUserNotificationCenter.current(); u.delegate = self; u.requestAuthorization(options: [.alert, .sound]) { ok, e in NSLog("notifications: %@ %@", ok ? "yes" : "no", e?.localizedDescription ?? "") } }
    let c = WKWebViewConfiguration(); c.userContentController.add(self, name: "builtIn"); if #available(macOS 14.0, *) { c.preferences.inactiveSchedulingPolicy = .none }
    web = MoonWebView(frame: .zero, configuration: c); web.navigationDelegate = self; web.uiDelegate = self
    web.underPageBackgroundColor = .black; web.setValue(false, forKey: "drawsBackground")
    observer = web.observe(\.title) { w, _ in // number of waiting terminals, on the Dock icon
      let t = w.title ?? ""; NSApp.dockTile.badgeLabel = t.hasPrefix("(") ? String(t.dropFirst().prefix { $0 != ")" }) : nil }
    let builtIn = NSScreen.screens.first { CGDisplayIsBuiltin(($0.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as! NSNumber).uint32Value) != 0 } ?? NSScreen.main!
    win = NSWindow(contentRect: builtIn.visibleFrame.insetBy(dx: 30, dy: 24), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    win.title = "Claude Moon"; win.titleVisibility = .hidden; win.titlebarAppearsTransparent = true; win.isReleasedWhenClosed = false
    win.backgroundColor = NSColor(red: 0.04, green: 0.04, blue: 0.043, alpha: 1); win.minSize = NSSize(width: 1000, height: 640); win.contentView = web
    if TEST == nil { if !win.setFrameUsingName("main") { win.setFrame(builtIn.visibleFrame.insetBy(dx: 30, dy: 24), display: true) }
      win.setFrameAutosaveName("main"); win.makeKeyAndOrderFront(nil) } else { win.orderBack(nil) }
    win.makeFirstResponder(web); isAlive { ok in if !ok { self.startServer() }; self.load(60) }
  }
  // Alive = our own server answers: it must sign a random number with the key, so the key never travels to anyone else.
  func isAlive(_ f: @escaping (Bool) -> Void) {
    let n = UUID().uuidString; var r = URLRequest(url: URL(string: BASE + "/hello?n=" + n)!); r.timeoutInterval = 2; r.cachePolicy = .reloadIgnoringLocalCacheData
    let expected = HMAC<SHA256>.authenticationCode(for: Data(n.utf8), using: SymmetricKey(data: Data(KEY.utf8))).map { String(format: "%02x", $0) }.joined()
    URLSession.shared.dataTask(with: r) { d, _, _ in let ok = d.flatMap { String(data: $0, encoding: .utf8) } == expected; DispatchQueue.main.async { f(ok) } }.resume() }
  func startServer() {
    if server?.isRunning == true { return }
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = ["-lic", "command -v node >/dev/null && exec node server.js; exec \"$MOON_NODE\" server.js"]
    var extra = ["MOON_APP": "1", "MOON_KEY": KEY, "MOON_DATA": DATA, "MOON_NODE": Bundle.main.object(forInfoDictionaryKey: "MoonNode") as? String ?? "node"]
    if let c = UserDefaults.standard.string(forKey: "folder"), FileManager.default.fileExists(atPath: c) { extra["MOON_FOLDER"] = c }
    p.environment = ProcessInfo.processInfo.environment.merging(extra) { $1 }
    p.terminationHandler = { _ in DispatchQueue.main.async { // restarts by itself, but not forever
      self.restarts = self.restarts.filter { $0.timeIntervalSinceNow > -60 }; if self.quitting || self.restarts.count >= 3 { return }
      self.restarts.append(Date()); DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if !self.quitting { self.startServer() } } } }
    p.currentDirectoryURL = URL(fileURLWithPath: SERVER)
    let l = DATA + "/log.txt"; FileManager.default.createFile(atPath: l, contents: nil, attributes: [.posixPermissions: 0o600])
    let h = FileHandle(forWritingAtPath: l); p.standardOutput = h; p.standardError = h; p.standardInput = FileHandle.nullDevice
    do { try p.run(); server = p } catch { showError(error.localizedDescription) } }
  func load(_ n: Int) { isAlive { ok in
    if ok { self.web.load(URLRequest(url: URL(string: BASE + "/enter?key=" + KEY)!)) }
    else if n > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.load(n - 1) } }
    else { self.showError((try? String(contentsOfFile: DATA + "/log.txt", encoding: .utf8)) ?? "") } } }
  func showError(_ t: String) { let a = NSAlert(); a.messageText = "Claude Moon could not start"; a.informativeText = String(t.suffix(500)); a.runModal() }
  func applicationWillTerminate(_ n: Notification) { quitting = true; server?.terminate() } // Claude sessions go on
  func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows v: Bool) -> Bool { win.makeKeyAndOrderFront(nil); isAlive { if !$0 { self.startServer(); self.load(60) } }; return true }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    guard m.frameInfo.isMainFrame else { return }
    if let d = m.body as? [String: String], d["type"] == "notification" { notification(d); return }
    if m.body as? String == "relaunch" { relaunch(); return }
    if m.body as? String == "zoom" { win.zoom(nil) } else if m.body as? String == "move", let e = NSApp.currentEvent { win.performDrag(with: e) } }
  // After an update: quits and reopens the new version. Conversations keep running meanwhile.
  func relaunch() { let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh"); p.arguments = ["-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; sleep 0.5; open \"$2\"", "sh", String(ProcessInfo.processInfo.processIdentifier), Bundle.main.bundlePath]
    do { try p.run(); NSApp.terminate(nil) } catch { showError(error.localizedDescription) } }
  var activity: NSObjectProtocol?
  func notification(_ d: [String: String]) { if NSApp.isActive { return }
    let c = UNMutableNotificationContent(); c.title = d["title"] ?? ""; c.body = d["text"] ?? ""; c.sound = .default; c.userInfo = ["id": d["id"] ?? ""]
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: d["id"] ?? "x", content: c, trigger: nil)) }
  func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler f: @escaping () -> Void) {
    if let id = r.notification.request.content.userInfo["id"] as? String { win.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); web.js("openById", [id]) }; f() }
  func openOutside(_ u: URL?) { if let u, ["http", "https"].contains(u.scheme) { NSWorkspace.shared.open(u) } }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { openOutside(a.request.url); return nil }
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
    let u = a.request.url; if u?.host == "127.0.0.1" && u?.port == PORT { d(.allow) } else { d(.cancel); openOutside(u) } }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { if let TEST { runTest(TEST) } }
  @objc func newTerminal() { web.evaluateJavaScript("document.getElementById('new').click()", completionHandler: nil) }
  @objc func nextWaiting() { web.evaluateJavaScript("nextWaiting()", completionHandler: nil) }
  @objc func search() { win.makeFirstResponder(web); web.evaluateJavaScript("search()", completionHandler: nil) }
  // The folder where new terminals start and whose conversations are listed. Default: your home folder.
  @objc func folder() { let o = NSOpenPanel(); o.canChooseDirectories = true; o.canChooseFiles = false; o.message = "Which folder do you want to work in?"
    o.directoryURL = URL(fileURLWithPath: UserDefaults.standard.string(forKey: "folder") ?? NSHomeDirectory())
    if o.runModal() == .OK, let u = o.url { UserDefaults.standard.set(u.path, forKey: "folder"); restarts = []; server?.terminate(); DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.load(60) } } }
  @objc func reload() { isAlive { ok in if !ok { self.startServer() }; self.load(60) } }
  func menu() {
    let b = NSMenu()
    func m(_ t: String, _ v: [(String, Selector, String, AnyObject?)]) { let i = NSMenuItem(), s = NSMenu(title: t); i.submenu = s; b.addItem(i)
      for (n, a, k, o) in v { let x = s.addItem(withTitle: n, action: a, keyEquivalent: k); x.target = o } }
    m("Claude Moon", [("Hide Claude Moon", #selector(NSApplication.hide(_:)), "h", nil), ("Quit Claude Moon", #selector(NSApplication.terminate(_:)), "q", nil)])
    m("Terminal", [("New Terminal", #selector(newTerminal), "t", self), ("Go to Next Waiting", #selector(nextWaiting), "j", self), ("Change Folder…", #selector(folder), "o", self), ("Reload", #selector(reload), "r", self), ("Close Window", #selector(NSWindow.performClose(_:)), "w", nil)])
    m("Edit", [("Cut", #selector(NSText.cut(_:)), "x", nil), ("Copy", #selector(NSText.copy(_:)), "c", nil), ("Paste", #selector(MoonWebView.pasteAny(_:)), "v", nil), ("Select All", #selector(NSText.selectAll(_:)), "a", nil), ("Find Conversation", #selector(search), "f", self)])
    m("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m", nil), ("Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "", nil)])
    NSApp.mainMenu = b }
  // Automatic test: only with MOON_TEST, on a terminal created for it.
  func runTest(_ target: String) { var report = ""; let readScreen = "(()=>{const t=panes[0]?.term;if(!t)return '';const b=t.buffer.active;return Array.from({length:t.rows},(_,k)=>b.getLine(b.viewportY+k)?.translateToString(true)||'').join('\\n')})()"
    Task { @MainActor in
      func wait(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }
      func until(_ t: String) async -> Bool { for _ in 0..<40 { if ((try? await web.evaluateJavaScript(readScreen)) as? String ?? "").contains(t) { return true }; await wait(0.25) }; return false }
      func typeText(_ s: String, _ k: UInt16 = 0, _ m: NSEvent.ModifierFlags = []) { for c in s { for t in [NSEvent.EventType.keyDown, .keyUp] { win.sendEvent(NSEvent.keyEvent(with: t, location: .zero, modifierFlags: m, timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: win.windowNumber, context: nil, characters: String(c), charactersIgnoringModifiers: String(c), isARepeat: false, keyCode: k)!) } } }
      await wait(1.5); newTerminal(); report += "new terminal: \(await until("❯"))\n"; await wait(1.5)
      report += "id: \((try? await web.evaluateJavaScript("panes[0].id")) as? String ?? "?")\n"
      typeText("hello from app"); report += "typing: \(await until("hello from app"))\n"
      typeText("\r", 36, .shift); await wait(0.3); typeText("second"); report += "Shift+Enter: \(await until("second"))\n"
      web.js("paths", [["/tmp/a photo è.png"], 600, 300]); report += "real path: \(await until("/tmp/a"))\n"
      let r = (try? await web.evaluateJavaScript("(()=>{const r=document.getElementById('new').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")) as? [Double] ?? [0, 0]
      let q = win.contentView!.superview!.hitTest(NSPoint(x: r[0], y: win.frame.height - r[1])); report += "click on +: \(q is WKWebView || q?.isDescendant(of: web) == true)\n"
      if let i = try? await web.takeSnapshot(configuration: nil), let t = i.tiffRepresentation, let b = NSBitmapImageRep(data: t) { try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: target + "/app.png")) }
      try? report.write(toFile: target + "/result.txt", atomically: true, encoding: .utf8); NSApp.terminate(nil) } }
}
let app = NSApplication.shared, delegate = App(); app.setActivationPolicy(.regular); app.delegate = delegate; app.run()
