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
        view.addSubview(web)
        // iOS must turn its own things at once: the only movement the player sees is the game's. (The app has no other.)
        UIView.setAnimationsEnabled(false)
    }

    /// The first moment in which the size, the direction and the borders of the screen are known: the game starts from them.
    override func viewIsAppearing(_ animated: Bool) {
        super.viewIsAppearing(animated)
        holdStill()
        if !started { started = true; load() }
    }

    // ---- turning the phone ----------------------------------------------------------------------
    // iOS turns its own things (home bar, edges) at once and without animation. The web view does not turn with them: it stays
    // still on the glass, always as big as the screen held upright, and the game turns its own picture in one movement, on
    // every screen, without building anything again (window.PT_VIEW, js/native.js).
    private var angle = 0           // where the player's up is on the glass, clockwise from the top of the phone
    private var told = ""
    private var started = false

    override func viewWillTransition(to size: CGSize, with coordinator: any UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: { _ in self.holdStill() }, completion: { _ in self.holdStill() })
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        holdStill()
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        holdStill()
    }

    func holdStill() {
        guard let window = view.window, let scene = window.windowScene else { return }
        // In a window smaller than the screen (iPad) there is no glass to stay still on: the page takes the window's shape.
        // The glass never turns, so its size does not depend on the order in which iOS changes the rest.
        let glass = scene.screen.fixedCoordinateSpace.bounds.size, size = view.bounds.size
        let whole = min(size.width, size.height) == min(glass.width, glass.height)
            && max(size.width, size.height) == max(glass.width, glass.height)
        switch whole ? scene.effectiveGeometry.interfaceOrientation : .portrait {
        case .landscapeRight: angle = 90            // top of the phone on the player's left
        case .portraitUpsideDown: angle = 180
        case .landscapeLeft: angle = 270
        default: angle = 0
        }
        web.bounds.size = whole ? glass : size
        web.center = CGPoint(x: view.bounds.midX, y: view.bounds.midY)
        web.transform = angle == 0 ? .identity : CGAffineTransform(rotationAngle: -CGFloat(angle) * .pi / 180)
        // Direction and borders change one after the other in the same turn of the run loop: the game hears of them once.
        DispatchQueue.main.async { self.tellView() }
    }

    private func viewNow() -> String {
        let i = view.safeAreaInsets
        let glass = web.bounds.size
        return "window.PT_VIEW = { glass: [\(glass.width), \(glass.height)], angle: \(angle), insets: [\(i.top), \(i.right), \(i.bottom), \(i.left)] };"
    }

    private func tellView(again: Bool = false) {
        let now = viewNow()
        guard started, again || now != told else { return }
        told = now
        web.evaluateJavaScript(now + " window.dispatchEvent(new Event('ptview'));")
    }

    /// Turned while the page was loading: the news may have gone to the page of before.
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) { tellView(again: true) }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { tellView(again: true) }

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

    /// What the game finds before it starts: window.PT_NATIVE and window.PT_VIEW.
    private func hello() -> String {
        let info: [String: Any] = [
            "platform": "ios",
            "haptics": Haptics.available,
            "save": UserDefaults.standard.object(forKey: Self.saveKey) ?? NSNull(),
        ]
        let json = (try? JSONSerialization.data(withJSONObject: info)).flatMap { String(data: $0, encoding: .utf8) }
        return "window.PT_NATIVE = \(json ?? "{}"); " + viewNow()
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
        turnByItself()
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

    /// Launch with  -turn 3  and the phone is turned every 3 seconds, as if by hand (a simulated phone has no hands).
    private func turnByItself() {
        let every = UserDefaults.standard.double(forKey: "turn")
        guard every > 0 else { return }
        var next = 0
        Timer.scheduledTimer(withTimeInterval: every, repeats: true) { [weak self] _ in
            let ways: [UIInterfaceOrientationMask] = [.landscapeRight, .portrait, .landscapeLeft, .landscapeRight, .landscapeLeft, .portrait]
            self?.view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: ways[next % ways.count]))
            next += 1
        }
    }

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
