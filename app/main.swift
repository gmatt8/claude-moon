import Cocoa
import WebKit
import UserNotifications
import CryptoKit
// Tutto il necessario sta dentro l'app; i dati stanno in Application Support, leggibili solo da te.
let SERVER = Bundle.main.resourcePath! + "/server", DATI = NSHomeDirectory() + "/Library/Application Support/Claude Moon"
let CHIAVE = SymmetricKey(size: .bits256).withUnsafeBytes { $0.map { String(format: "%02x", $0) }.joined() } // nuova a ogni avvio
let IT = Locale.preferredLanguages.first?.hasPrefix("it") ?? false
func T(_ it: String, _ en: String) -> String { IT ? it : en }
let PORTA = Int(ProcessInfo.processInfo.environment["PORTA"] ?? "") ?? 3160, BASE = "http://127.0.0.1:\(PORTA)"
let PROVA = ProcessInfo.processInfo.environment["MOON_PROVA"]

final class Vista: WKWebView {
  func file(_ p: NSPasteboard) -> [String] { ((p.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL]) ?? []).map(\.path) }
  func js(_ f: String, _ a: [Any]) {
    let d = try! JSONSerialization.data(withJSONObject: a)
    evaluateJavaScript("\(f)(...\(String(data: d, encoding: .utf8)!))", completionHandler: nil)
  }
  override func draggingEntered(_ s: NSDraggingInfo) -> NSDragOperation {
    if file(s.draggingPasteboard).isEmpty { return super.draggingEntered(s) }; js("posa", [true]); return .copy }
  override func draggingUpdated(_ s: NSDraggingInfo) -> NSDragOperation { file(s.draggingPasteboard).isEmpty ? super.draggingUpdated(s) : .copy }
  override func draggingExited(_ s: NSDraggingInfo?) { js("posa", [false]); super.draggingExited(s) }
  override func prepareForDragOperation(_ s: NSDraggingInfo) -> Bool { file(s.draggingPasteboard).isEmpty ? super.prepareForDragOperation(s) : true }
  override func performDragOperation(_ s: NSDraggingInfo) -> Bool {
    let f = file(s.draggingPasteboard); if f.isEmpty { return super.performDragOperation(s) }
    let p = convert(s.draggingLocation, from: nil); js("posa", [false]); js("percorsi", [f, p.x, isFlipped ? p.y : bounds.height - p.y]); return true }
  @objc func incolla(_ x: Any?) {
    let f = file(.general)
    if f.isEmpty { NSApp.sendAction(NSSelectorFromString("paste:"), to: nil, from: x) } else { js("percorsi", [f, -1, -1]) } }
}

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, UNUserNotificationCenterDelegate {
  var win: NSWindow!, web: Vista!, server: Process?, esco = false, riavvii: [Date] = [], oss: NSKeyValueObservation?
  func applicationDidFinishLaunching(_ n: Notification) {
    try? FileManager.default.createDirectory(atPath: DATI, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    menu()
    // Gli avvisi devono arrivare anche con la finestra nascosta.
    attivita = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "Segue le conversazioni")
    if PROVA == nil { let u = UNUserNotificationCenter.current(); u.delegate = self; u.requestAuthorization(options: [.alert, .sound]) { ok, e in NSLog("notifiche: %@ %@", ok ? "si" : "no", e?.localizedDescription ?? "") } }
    let c = WKWebViewConfiguration(); c.userContentController.add(self, name: "mac"); if #available(macOS 14.0, *) { c.preferences.inactiveSchedulingPolicy = .none }
    web = Vista(frame: .zero, configuration: c); web.navigationDelegate = self; web.uiDelegate = self
    web.underPageBackgroundColor = .black; web.setValue(false, forKey: "drawsBackground")
    oss = web.observe(\.title) { w, _ in // numero di terminali che aspettano, sull'icona nel Dock
      let t = w.title ?? ""; NSApp.dockTile.badgeLabel = t.hasPrefix("(") ? String(t.dropFirst().prefix { $0 != ")" }) : nil }
    let mac = NSScreen.screens.first { CGDisplayIsBuiltin(($0.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as! NSNumber).uint32Value) != 0 } ?? NSScreen.main!
    win = NSWindow(contentRect: mac.visibleFrame.insetBy(dx: 30, dy: 24), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    win.title = "Claude Moon"; win.titleVisibility = .hidden; win.titlebarAppearsTransparent = true; win.isReleasedWhenClosed = false
    win.backgroundColor = NSColor(red: 0.04, green: 0.04, blue: 0.043, alpha: 1); win.minSize = NSSize(width: 1000, height: 640); win.contentView = web
    if PROVA == nil { if !win.setFrameUsingName("principale") { win.setFrame(mac.visibleFrame.insetBy(dx: 30, dy: 24), display: true) }
      win.setFrameAutosaveName("principale"); win.makeKeyAndOrderFront(nil) } else { win.orderBack(nil) }
    win.makeFirstResponder(web); vivo { ok in if !ok { self.accendi() }; self.apri(60) }
  }
  // Vivo = risponde proprio il nostro server: deve saper firmare un numero a caso con la chiave, che cosi' non viaggia mai verso altri.
  func vivo(_ f: @escaping (Bool) -> Void) {
    let n = UUID().uuidString; var r = URLRequest(url: URL(string: BASE + "/ciao?n=" + n)!); r.timeoutInterval = 2; r.cachePolicy = .reloadIgnoringLocalCacheData
    let atteso = HMAC<SHA256>.authenticationCode(for: Data(n.utf8), using: SymmetricKey(data: Data(CHIAVE.utf8))).map { String(format: "%02x", $0) }.joined()
    URLSession.shared.dataTask(with: r) { d, _, _ in let ok = d.flatMap { String(data: $0, encoding: .utf8) } == atteso; DispatchQueue.main.async { f(ok) } }.resume() }
  func accendi() {
    if server?.isRunning == true { return }
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = ["-lic", "command -v node >/dev/null && exec node server.js; exec \"$MOON_NODE\" server.js"]
    var amb = ["MOON_APP": "1", "MOON_CHIAVE": CHIAVE, "MOON_DATI": DATI, "MOON_LINGUA": IT ? "it" : "en", "MOON_NODE": Bundle.main.object(forInfoDictionaryKey: "MoonNode") as? String ?? "node"]
    if let c = UserDefaults.standard.string(forKey: "cartella"), FileManager.default.fileExists(atPath: c) { amb["MOON_CASA"] = c }
    p.environment = ProcessInfo.processInfo.environment.merging(amb) { $1 }
    p.terminationHandler = { _ in DispatchQueue.main.async { // si riaccende da solo, ma non all'infinito
      self.riavvii = self.riavvii.filter { $0.timeIntervalSinceNow > -60 }; if self.esco || self.riavvii.count >= 3 { return }
      self.riavvii.append(Date()); DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if !self.esco { self.accendi() } } } }
    p.currentDirectoryURL = URL(fileURLWithPath: SERVER)
    let l = DATI + "/registro.txt"; FileManager.default.createFile(atPath: l, contents: nil, attributes: [.posixPermissions: 0o600])
    let h = FileHandle(forWritingAtPath: l); p.standardOutput = h; p.standardError = h; p.standardInput = FileHandle.nullDevice
    do { try p.run(); server = p } catch { errore(error.localizedDescription) } }
  func apri(_ n: Int) { vivo { ok in
    if ok { self.web.load(URLRequest(url: URL(string: BASE + "/entra?chiave=" + CHIAVE)!)) }
    else if n > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.apri(n - 1) } }
    else { self.errore((try? String(contentsOfFile: DATI + "/registro.txt", encoding: .utf8)) ?? "") } } }
  func errore(_ t: String) { let a = NSAlert(); a.messageText = T("Claude Moon non si avvia", "Claude Moon could not start"); a.informativeText = String(t.suffix(500)); a.runModal() }
  func applicationWillTerminate(_ n: Notification) { esco = true; server?.terminate() } // le sessioni di Claude continuano
  func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows v: Bool) -> Bool { win.makeKeyAndOrderFront(nil); vivo { if !$0 { self.accendi(); self.apri(60) } }; return true }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
    guard m.frameInfo.isMainFrame else { return }
    if let d = m.body as? [String: String], d["tipo"] == "notifica" { notifica(d); return }
    if m.body as? String == "riavvia" { riavvia(); return }
    if m.body as? String == "zoom" { win.zoom(nil) } else if m.body as? String == "sposta", let e = NSApp.currentEvent { win.performDrag(with: e) } }
  // Dopo un aggiornamento: chiude e riapre la versione nuova. Le conversazioni continuano intanto.
  func riavvia() { let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh"); p.arguments = ["-c", "while kill -0 \"$1\" 2>/dev/null; do sleep 0.2; done; sleep 0.5; open \"$2\"", "sh", String(ProcessInfo.processInfo.processIdentifier), Bundle.main.bundlePath]
    do { try p.run(); NSApp.terminate(nil) } catch { errore(error.localizedDescription) } }
  var attivita: NSObjectProtocol?
  func notifica(_ d: [String: String]) { if NSApp.isActive { return }
    let c = UNMutableNotificationContent(); c.title = d["titolo"] ?? ""; c.body = d["testo"] ?? ""; c.sound = .default; c.userInfo = ["id": d["id"] ?? ""]
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: d["id"] ?? "x", content: c, trigger: nil)) }
  func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler f: @escaping () -> Void) {
    if let id = r.notification.request.content.userInfo["id"] as? String { win.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); web.js("apriId", [id]) }; f() }
  func fuori(_ u: URL?) { if let u, ["http", "https"].contains(u.scheme) { NSWorkspace.shared.open(u) } }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { fuori(a.request.url); return nil }
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
    let u = a.request.url; if u?.host == "127.0.0.1" && u?.port == PORTA { d(.allow) } else { d(.cancel); fuori(u) } }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { if let PROVA { prova(PROVA) } }
  @objc func nuovo() { web.evaluateJavaScript("document.getElementById('piu').click()", completionHandler: nil) }
  @objc func prossima() { web.evaluateJavaScript("prossima()", completionHandler: nil) }
  @objc func cerca() { win.makeFirstResponder(web); web.evaluateJavaScript("cerca()", completionHandler: nil) }
  // La cartella in cui nascono i nuovi terminali e di cui si vedono le conversazioni. Di serie: la tua home.
  @objc func cartella() { let o = NSOpenPanel(); o.canChooseDirectories = true; o.canChooseFiles = false; o.message = T("In quale cartella vuoi lavorare?", "Which folder do you want to work in?")
    o.directoryURL = URL(fileURLWithPath: UserDefaults.standard.string(forKey: "cartella") ?? NSHomeDirectory())
    if o.runModal() == .OK, let u = o.url { UserDefaults.standard.set(u.path, forKey: "cartella"); riavvii = []; server?.terminate(); DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.apri(60) } } }
  @objc func ricarica() { vivo { ok in if !ok { self.accendi() }; self.apri(60) } }
  func menu() {
    let b = NSMenu()
    func m(_ t: String, _ v: [(String, Selector, String, AnyObject?)]) { let i = NSMenuItem(), s = NSMenu(title: t); i.submenu = s; b.addItem(i)
      for (n, a, k, o) in v { let x = s.addItem(withTitle: n, action: a, keyEquivalent: k); x.target = o } }
    m("Claude Moon", [(T("Nascondi Claude Moon", "Hide Claude Moon"), #selector(NSApplication.hide(_:)), "h", nil), (T("Esci da Claude Moon", "Quit Claude Moon"), #selector(NSApplication.terminate(_:)), "q", nil)])
    m(T("Terminale", "Terminal"), [(T("Nuovo terminale", "New Terminal"), #selector(nuovo), "t", self), (T("Vai alla prossima che aspetta", "Go to Next Waiting"), #selector(prossima), "j", self), (T("Cambia cartella…", "Change Folder…"), #selector(cartella), "o", self), (T("Ricarica", "Reload"), #selector(ricarica), "r", self), (T("Chiudi finestra", "Close Window"), #selector(NSWindow.performClose(_:)), "w", nil)])
    m(T("Modifica", "Edit"), [(T("Taglia", "Cut"), #selector(NSText.cut(_:)), "x", nil), (T("Copia", "Copy"), #selector(NSText.copy(_:)), "c", nil), (T("Incolla", "Paste"), #selector(Vista.incolla(_:)), "v", nil), (T("Seleziona tutto", "Select All"), #selector(NSText.selectAll(_:)), "a", nil), (T("Cerca conversazione", "Find Conversation"), #selector(cerca), "f", self)])
    m(T("Finestra", "Window"), [(T("Riduci a icona", "Minimize"), #selector(NSWindow.performMiniaturize(_:)), "m", nil), (T("Tutto schermo", "Full Screen"), #selector(NSWindow.toggleFullScreen(_:)), "", nil)])
    NSApp.mainMenu = b }
  // Prova automatica: solo con MOON_PROVA, su un terminale creato apposta.
  func prova(_ dove: String) { var es = ""; let leggi = "(()=>{const t=riquadri[0]?.term;if(!t)return '';const b=t.buffer.active;return Array.from({length:t.rows},(_,k)=>b.getLine(b.viewportY+k)?.translateToString(true)||'').join('\\n')})()"
    Task { @MainActor in
      func dopo(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1e9)) }
      func finche(_ t: String) async -> Bool { for _ in 0..<40 { if ((try? await web.evaluateJavaScript(leggi)) as? String ?? "").contains(t) { return true }; await dopo(0.25) }; return false }
      func batti(_ s: String, _ k: UInt16 = 0, _ m: NSEvent.ModifierFlags = []) { for c in s { for t in [NSEvent.EventType.keyDown, .keyUp] { win.sendEvent(NSEvent.keyEvent(with: t, location: .zero, modifierFlags: m, timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: win.windowNumber, context: nil, characters: String(c), charactersIgnoringModifiers: String(c), isARepeat: false, keyCode: k)!) } } }
      await dopo(1.5); nuovo(); es += "terminale nuovo: \(await finche("❯"))\n"; await dopo(1.5)
      es += "id: \((try? await web.evaluateJavaScript("riquadri[0].id")) as? String ?? "?")\n"
      batti("ciao da app"); es += "scrittura: \(await finche("ciao da app"))\n"
      batti("\r", 36, .shift); await dopo(0.3); batti("seconda"); es += "Maiusc+Invio: \(await finche("seconda"))\n"
      web.js("percorsi", [["/tmp/una foto è.png"], 600, 300]); es += "percorso vero: \(await finche("/tmp/una"))\n"
      let r = (try? await web.evaluateJavaScript("(()=>{const r=document.getElementById('piu').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")) as? [Double] ?? [0, 0]
      let q = win.contentView!.superview!.hitTest(NSPoint(x: r[0], y: win.frame.height - r[1])); es += "clic sul +: \(q is WKWebView || q?.isDescendant(of: web) == true)\n"
      if let i = try? await web.takeSnapshot(configuration: nil), let t = i.tiffRepresentation, let b = NSBitmapImageRep(data: t) { try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: dove + "/app.png")) }
      try? es.write(toFile: dove + "/esito.txt", atomically: true, encoding: .utf8); NSApp.terminate(nil) } }
}
let app = NSApplication.shared, delegato = App(); app.setActivationPolicy(.regular); app.delegate = delegato; app.run()
