import Foundation
import UniformTypeIdentifiers
import WebKit

/// Gives the game its files. They travel inside the app (folder "game", see copy-game.sh): no network is ever used.
/// partytunnel://app/js/main.js → <app>/game/js/main.js
final class GameFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "partytunnel"
    static let home = "partytunnel://app/index.html"

    private let root = Bundle.main.bundleURL.appendingPathComponent("game", isDirectory: true).standardizedFileURL

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        let inside = file.path.hasPrefix(root.path + "/")
        let data = inside ? try? Data(contentsOf: file, options: .mappedIfSafe) : nil
        let headers = [
            "Content-Type": GameFiles.type(of: file),
            "Content-Length": String(data?.count ?? 0),
            "Cache-Control": "no-store",
        ]
        // A real HTTP answer: with anything else the page sees status 0 and refuses the songs.
        let answer = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: headers)!
        task.didReceive(answer)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    // Every answer is complete before start() returns: there is never anything to stop.
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private static func type(of file: URL) -> String {
        switch file.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "webmanifest": return "application/manifest+json"
        case "woff2": return "font/woff2"
        case let ext: return UTType(filenameExtension: ext)?.preferredMIMEType ?? "application/octet-stream"
        }
    }
}
