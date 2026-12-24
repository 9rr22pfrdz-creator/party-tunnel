import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        UISceneConfiguration(name: "Default", sessionRole: session.role)
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let game = GameViewController()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = game
        window.makeKeyAndVisible()
        self.window = window
    }

    // Phone call, Control Centre, app switcher: the song must stop at once.
    func sceneWillResignActive(_ scene: UIScene) { game.leave() }
    func sceneDidBecomeActive(_ scene: UIScene) { game.comeBack() }
}
