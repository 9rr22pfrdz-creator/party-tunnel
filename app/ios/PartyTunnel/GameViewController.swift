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
    }

    /// The first moment in which the size, the direction and the borders of the screen are known: the game starts from them.
    override func viewIsAppearing(_ animated: Bool) {
        super.viewIsAppearing(animated)
        holdStill()
        if !started { started = true; load() }
    }

    // ---- turning the phone ----------------------------------------------------------------------
    // The web view stays still on the glass, always as big as the screen held upright, and the game turns its own picture in one
    // movement, on every screen, without building anything again (window.PT_VIEW, js/native.js). iOS turns the window in 0.3 s
    // and that cannot be switched off (tried: UIView.setAnimationsEnabled does not count here): the web view turns back
    // together with it, by the same amount (Apple's Technical Q&A QA1890), so that nothing moves for who looks.
    private var angle = 0           // where the player's up is on the glass, clockwise from the top of the phone
    private var told = ""
    private var started = false
    private var turns = 0           // turns of iOS under way

    override func viewWillTransition(to size: CGSize, with coordinator: any UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        let by = atan2(coordinator.targetTransform.b, coordinator.targetTransform.a)
        turns += 1
        coordinator.animate(alongsideTransition: { _ in
            let now = atan2(self.web.transform.b, self.web.transform.a)
            // A hair more than needed: from one landscape to the other it must go back the way iOS came, not round with it.
            self.holdStill(turned: now - by + 0.0001)
        }, completion: { _ in
            self.turns -= 1
            self.holdStill()
        })
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        holdStill()
    }

    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        holdStill()
    }

    /// turned: how the web view is to be drawn while iOS turns the window, instead of straight at its place.
    func holdStill(turned: CGFloat? = nil) {
        guard turned != nil || turns == 0, let window = view.window, let scene = window.windowScene else { return }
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
        web.transform = (whole ? turned : nil).map { CGAffineTransform(rotationAngle: $0) }
            ?? (angle == 0 ? .identity : CGAffineTransform(rotationAngle: -CGFloat(angle) * .pi / 180))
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
        #if HZ120
        allow120(config.preferences)
        #endif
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
        // iOS blurs what scrolls under the edges of the screen; on a page turned on the glass the blur covers half of it.
        if #available(iOS 26.0, *) {
            let v = web.scrollView
            for edge in [v.topEdgeEffect, v.leftEdgeEffect, v.bottomEdgeEffect, v.rightEdgeEffect] { edge.isHidden = true }
        }
        #if DEBUG || HZ120
        web.isInspectable = true
        #endif
        return web
    }

    #if HZ120
    /// The trial at 120 pictures a second (app/ios/prova-120.sh): an internal switch of Apple's web engine, the same as Safari's
    /// "Prefer Page Rendering Updates near 60fps". Not a public function: this code must never be in the version for the store.
    private func allow120(_ preferences: WKPreferences) {
        let list = NSSelectorFromString("_features"), set = NSSelectorFromString("_setEnabled:forFeature:")
        let kind: AnyObject = WKPreferences.self
        guard kind.responds(to: list), preferences.responds(to: set),
              let features = kind.perform(list)?.takeUnretainedValue() as? [NSObject],
              let near60 = features.first(where: { $0.value(forKey: "key") as? String == "PreferPageRenderingUpdatesNear60FPSEnabled" }),
              let method = preferences.method(for: set)
        else { log.error("120: switch not found, staying at 60"); return }
        typealias Setter = @convention(c) (NSObject, Selector, Bool, NSObject) -> Void
        unsafeBitCast(method, to: Setter.self)(preferences, set, false, near60)
        log.info("120: switch set")
    }
    #endif

    /// What the game finds before it starts: window.PT_NATIVE and window.PT_VIEW.
    private func hello() -> String {
        let info: [String: Any] = [
            "platform": "ios",
            "haptics": Haptics.available,
            "langs": Locale.preferredLanguages,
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
        #if DEBUG || HZ120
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
            #if DEBUG || HZ120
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
    #if DEBUG || HZ120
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
