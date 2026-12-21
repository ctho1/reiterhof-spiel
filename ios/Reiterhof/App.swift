import UIKit
import WebKit
import AVFoundation

// iPhone- und iPad-Hülle für „Linda & Lollo – Der Reiterhof“: zeigt das Spiel bildschirmfüllend, ganz ohne Internet.
// Die Spieldateien liegen im Ordner „game“ in der App (siehe ios/bauen.sh) und werden über reiterhof:// geladen.

final class Files: NSObject, WKURLSchemeHandler {
    let root: URL
    let mime = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8", "json": "application/json", "bin": "application/octet-stream", "jpg": "image/jpeg", "png": "image/png", "css": "text/css", "m4a": "audio/mp4", "svg": "image/svg+xml", "wasm": "application/wasm"]
    init(_ r: URL) { root = r.standardizedFileURL }
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!); task.didFinish(); return
        }
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": mime[file.pathExtension] ?? "application/octet-stream", "Content-Length": String(data.count), "Cache-Control": "no-store"])!)
        task.didReceive(data); task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}

final class GameController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    var web: WKWebView!
    var files: Files!

    override func loadView() {
        files = Files(Bundle.main.resourceURL!.appendingPathComponent("game"))
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(files, forURLScheme: "reiterhof")
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.ignoresViewportScaleLimits = false
        web = WKWebView(frame: .zero, configuration: c)
        web.navigationDelegate = self; web.uiDelegate = self
        web.isOpaque = false; web.backgroundColor = UIColor(red: 0.99, green: 0.91, blue: 0.94, alpha: 1); web.scrollView.backgroundColor = web.backgroundColor
        let s = web.scrollView
        s.isScrollEnabled = false; s.bounces = false; s.contentInsetAdjustmentBehavior = .never; s.pinchGestureRecognizer?.isEnabled = false; s.delaysContentTouches = false
        web.allowsLinkPreview = false
        if #available(iOS 16.4, *) { web.isInspectable = true } // Fehlersuche mit Safari auf dem Mac
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        let env = ProcessInfo.processInfo.environment
        let query = env["REITERHOF_QUERY"].map { "?" + $0 } ?? ""
        web.load(URLRequest(url: URL(string: "reiterhof://spiel/index.html" + query)!))
        testMode = env["REITERHOF_TEST"]
    }
    var testMode: String?

    // Selbsttest erst starten, wenn die Seite geladen ist (sonst verwirft WebKit den Aufruf)
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        if let t = testMode { testMode = nil; test(t) }
    }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all } // Wischen am Rand nicht gleich als Systemgeste werten
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }

    // Falls iOS den Spielprozess wegen Speichermangel beendet: einfach neu laden (Sterne und Hufeisen bleiben gespeichert)
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    // Rückfragen des Spiels („Fortschritt wirklich löschen?“) als echte iOS-Dialoge
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: m, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Abbrechen", style: .cancel) { _ in done(false) })
        a.addAction(UIAlertAction(title: "Ja", style: .destructive) { _ in done(true) })
        present(a, animated: true)
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: m, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in done() })
        present(a, animated: true)
    }

    // Selbsttest (Simulator oder iPhone): lädt, startet, misst und schreibt das Ergebnis in die Konsole.
    // REITERHOF_TEST=linda|lollo|both wählt die Spielart.
    func test(_ mode: String) {
        let m = ["linda", "lollo", "both"].contains(mode) ? mode : "linda"
        // REITERHOF_EVAL=<JavaScript>: eigenes Messprogramm statt des Standardtests
        let custom = ProcessInfo.processInfo.environment["REITERHOF_EVAL"]
        let js = custom ?? """
        const s=(t)=>new Promise(r=>setTimeout(r,t));
        for(let i=0;i<900&&!(window.__game&&window.__ready);i++) await s(100);
        if(!window.__ready) return 'nicht bereit: '+JSON.stringify(window.__errs||[]);
        document.querySelector('[data-mode=\(m)]').click(); await s(1500);
        window.__skipIntro?.(); await s(4000);
        let k=0, run=true; const f=()=>{k++; if(run) requestAnimationFrame(f)}; f(); await s(5000); run=false;
        const r=window.__renderer, g=window.__game;
        return JSON.stringify({fps:Math.round(k/5), q:window.__quality, pr:r.getPixelRatio(), size:[innerWidth,innerHeight,devicePixelRatio], px:[r.domElement.width,r.domElement.height], touch:document.body.classList.contains('touch'), pads:window.__touch?.pads.length, players:g.players.map(p=>p.name), build:window.__buildMs, errs:window.__errs});
        """
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            self.web.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
                switch r { case .success(let v): print("REITERHOF_TEST", v); case .failure(let e): print("REITERHOF_TEST FEHLER", e) }
                fflush(stdout)
            }
        }
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let ws = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws)
        w.rootViewController = GameController()
        w.backgroundColor = .black
        w.makeKeyAndVisible()
        window = w
    }
    func sceneDidBecomeActive(_ scene: UIScene) { try? AVAudioSession.sharedInstance().setActive(true) }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Musik und Pferdegeräusche auch bei stummgeschaltetem iPhone
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [])
        try? AVAudioSession.sharedInstance().setActive(true)
        UIApplication.shared.isIdleTimerDisabled = true // Bildschirm geht beim Spielen nicht aus
        return true
    }
    func application(_ application: UIApplication, configurationForConnecting s: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Default", sessionRole: s.role); c.delegateClass = SceneDelegate.self; return c
    }
}
