import Cocoa
import WebKit

// Kleine Hülle: zeigt den Reiterhof in einem eigenen Fenster, ganz ohne Internet.
final class Files: NSObject, WKURLSchemeHandler {
    let root: URL
    let mime = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8",
                "json": "application/json", "bin": "application/octet-stream", "jpg": "image/jpeg", "png": "image/png",
                "css": "text/css", "m4a": "audio/mp4", "svg": "image/svg+xml"]
    init(_ r: URL) { root = r.standardizedFileURL }
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!); task.didFinish(); return
        }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": mime[file.pathExtension] ?? "application/octet-stream", "Content-Length": String(data.count), "Cache-Control": "no-store"])!)
        task.didReceive(data); task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}

final class App: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate {
    var win: NSWindow!, web: WKWebView!, files: Files!
    func applicationDidFinishLaunching(_ n: Notification) {
        files = Files(Bundle.main.resourceURL!.appendingPathComponent("game"))
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(files, forURLScheme: "reiterhof")
        c.mediaTypesRequiringUserActionForPlayback = []
        c.preferences.isElementFullscreenEnabled = true
        web = WKWebView(frame: .zero, configuration: c)
        web.uiDelegate = self; web.navigationDelegate = self; web.underPageBackgroundColor = .black
        let f = NSScreen.main!.visibleFrame
        win = NSWindow(contentRect: f, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        win.title = "Linda & Lollo – Reiterhof"; win.contentView = web; win.backgroundColor = .black
        win.collectionBehavior = [.fullScreenPrimary]; win.setFrame(f, display: true); win.makeKeyAndOrderFront(nil); win.makeFirstResponder(web)
        NSApp.activate(ignoringOtherApps: true)
        let env = ProcessInfo.processInfo.environment
        let query = env["REITERHOF_QUERY"].map { "?" + $0 } ?? ""
        web.load(URLRequest(url: URL(string: "reiterhof://spiel/index.html" + query)!))
        if let t = env["REITERHOF_TEST"] { test(t) } else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { self.win.toggleFullScreen(nil) } }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }
    // Selbsttest: lädt das Spiel, startet es zu zweit, misst Bilder pro Sekunde, macht ein Bildschirmfoto und beendet sich.
    // REITERHOF_EVAL=<JavaScript>: eigenes Prüfprogramm (Rumpf einer async-Funktion) statt des Standardtests
    func test(_ out: String) {
        let custom = ProcessInfo.processInfo.environment["REITERHOF_EVAL"]
        let js = """
        (async()=>{ const s=(t)=>new Promise(r=>setTimeout(r,t));
          for(let i=0;i<600&&!(window.__game&&window.__ready);i++) await s(100);
          if(!window.__game) return 'nicht bereit: '+(document.getElementById('loadmsg')||{}).textContent;
          if(!window.__game.players.length) document.querySelector('[data-mode=both]').click();
          await s(5000); let k=0; let run=true; const f=()=>{k++; if(run) requestAnimationFrame(f)}; f(); await s(4000); run=false;
          const g=window.__game; const r=window.__renderer;
          return JSON.stringify({fps:Math.round(k/4), size:[innerWidth,innerHeight,devicePixelRatio], px:r?[r.domElement.width,r.domElement.height]:null,
            q:window.__quality, players:g.players.map(p=>p.name), store:!!localStorage, errs:window.__errs||null, gl:r?r.getContext().getParameter(r.getContext().VERSION):null});
        })()
        """
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
            self.web.callAsyncJavaScript(custom ?? ("return await " + js), arguments: [:], in: nil, in: .page) { r in
                print(r); self.web.takeSnapshot(with: nil) { img, _ in
                    if let d = img?.tiffRepresentation, let b = NSBitmapImageRep(data: d)?.representation(using: .jpeg, properties: [:]) {
                        try? b.write(to: URL(fileURLWithPath: out)) }
                    fflush(stdout); NSApp.terminate(nil) } } }
    }
}

let app = NSApplication.shared, d = App()
app.delegate = d; app.setActivationPolicy(.regular)
let bar = NSMenu(), m1 = NSMenuItem(), s1 = NSMenu(), m2 = NSMenuItem(), s2 = NSMenu(title: "Fenster")
s1.addItem(withTitle: "Reiterhof beenden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"); m1.submenu = s1
let full = s2.addItem(withTitle: "Vollbild", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f"); full.keyEquivalentModifierMask = [.command, .control]
s2.addItem(withTitle: "Im Dock ablegen", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"); m2.submenu = s2
bar.addItem(m1); bar.addItem(m2); app.mainMenu = bar; app.run()
