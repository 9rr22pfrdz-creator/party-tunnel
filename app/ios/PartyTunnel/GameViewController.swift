import OSLog
import UIKit
import WebKit

/// The whole app: the game, full screen, in a web view that reads only files inside the app.
/// The messages it exchanges with the game are listed in js/native.js.
final class GameViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    private static let saveKey = "partytunnel.save"
    private static let night = UIColor(red: 5 / 255, green: 1 / 255, blue: 13 / 255, alpha: 1)

    private let log = Logger(subsystem: "partytunnel", category: "app")
    private let files = GameFiles()
    private let haptics = Haptics()
    private lazy var web = makeWebView()
    private var songOn = false

    // ---- screen -------------------------------------------------------------------------------
    // The thumbs work at the edges: a first swipe there belongs to the game, not to iOS. (The home bar must stay
    // visible for this: hiding it by itself switches the protection off.)
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var prefersStatusBarHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        traitCollection.userInterfaceIdiom == .pad ? .all : .allButUpsideDown
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.night
        web.frame = view.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(web)
        load()
    }

    // ---- the game -----------------------------------------------------------------------------
    private func makeWebView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(files, forURLScheme: GameFiles.scheme)
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsInlineMediaPlayback = true
        config.userContentController.add(self, name: "pt")
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = Self.night
        web.allowsLinkPreview = false
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        web.isInspectable = true
        #endif
        return web
    }

    /// What the game finds before it starts: window.PT_NATIVE.
    private func hello() -> String {
        let info: [String: Any] = [
            "platform": "ios",
            "haptics": Haptics.available,
            "save": UserDefaults.standard.object(forKey: Self.saveKey) ?? NSNull(),
        ]
        let json = (try? JSONSerialization.data(withJSONObject: info)).flatMap { String(data: $0, encoding: .utf8) }
        return "window.PT_NATIVE = \(json ?? "{}");"
    }

    private func load() {
        // Written anew each time: a page started again later must find the saves of now, not those of the launch.
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        scripts.addUserScript(WKUserScript(source: hello(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        var address = GameFiles.home
        #if DEBUG
        // Automatic trials: launch with  -pt "song=synthwave&diff=hard&autostart=1&autoplay=1"
        if let query = UserDefaults.standard.string(forKey: "pt") { address += "?" + query; report() }
        #endif
        web.load(URLRequest(url: URL(string: address)!))
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let kind = body["k"] as? String else { return }
        switch kind {
        case "taps":
            haptics.play(body["e"] as? [[Double]] ?? [])
            #if DEBUG
            taps += 1
            #endif
        case "play":
            setSong(on: body["on"] as? Bool ?? false)
        case "save":
            UserDefaults.standard.set(body["v"] as? String, forKey: Self.saveKey)
        default:
            log.error("unknown message \(kind, privacy: .public)")
        }
    }

    /// A song is on: the screen stays awake and the vibration motor ready.
    private func setSong(on: Bool) {
        songOn = on
        UIApplication.shared.isIdleTimerDisabled = on
        haptics.setPlaying(on)
    }

    // ---- leaving and coming back ---------------------------------------------------------------
    func leave() {
        web.evaluateJavaScript("window.PT_AWAY = true; window.dispatchEvent(new Event('blur'))")     // the game pauses on it
        haptics.setPlaying(false)
    }

    func comeBack() {
        web.evaluateJavaScript("window.PT_AWAY = false")
        haptics.setPlaying(songOn)
    }

    /// iOS may close the game's process when memory is short: start it again instead of a black screen.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        log.error("web process closed by iOS, starting again")
        setSong(on: false)
        load()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        log.error("page not loaded: \(error.localizedDescription, privacy: .public)")
    }

    // ---- automatic trials (never in the store version) --------------------------------------------
    #if DEBUG
    private var taps = 0

    /// Writes how the game is doing in Documents/trial.txt, once a second.
    private func report() {
        let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("trial.txt")
        try? "".write(to: file, atomically: true, encoding: .utf8)
        Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            guard let self else { return }
            let ask = "JSON.stringify({ native: window.PT_NATIVE && window.PT_NATIVE.platform, state: window.__pt ? window.__pt.state() : null, boot: (document.getElementById('boot-msg') || {}).textContent || '' })"
            self.web.evaluateJavaScript(ask) { answer, error in
                let line = "taps \(self.taps) awake \(UIApplication.shared.isIdleTimerDisabled) \(answer as? String ?? String(describing: error))\n"
                guard let out = try? FileHandle(forWritingTo: file) else { return }
                out.seekToEndOfFile(); out.write(Data(line.utf8)); try? out.close()
            }
        }
    }
    #endif
}
