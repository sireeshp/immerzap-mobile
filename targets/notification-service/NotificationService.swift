import UserNotifications

/// Adds the picture to a push before it shows. The server puts an https address in the push
/// (Expo's `richContent.image`, or `image` / `fcm_options.image`). If anything goes wrong the push shows as plain text.
class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var best: UNMutableNotificationContent?
  private var task: URLSessionDownloadTask?

  override func didReceive(_ request: UNNotificationRequest, withContentHandler handler: @escaping (UNNotificationContent) -> Void) {
    contentHandler = handler
    best = (request.content.mutableCopy() as? UNMutableNotificationContent)
    guard let content = best, let url = NotificationService.imageURL(in: request.content.userInfo) else {
      handler(request.content)
      return
    }
    task = URLSession.shared.downloadTask(with: url) { [weak self] file, response, _ in
      defer { self?.finish() }
      guard let file = file, let self = self else { return }
      let type = (response as? HTTPURLResponse)?.mimeType ?? ""
      let ext = NotificationService.fileExtension(mime: type, url: url)
      let target = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + "." + ext)
      do {
        try FileManager.default.moveItem(at: file, to: target)
        let attachment = try UNNotificationAttachment(identifier: "image", url: target, options: nil)
        content.attachments = [attachment]
      } catch {
        // No picture: the push still shows its words.
      }
    }
    task?.resume()
  }

  /// About 30 seconds are allowed; when time is nearly up, show what there is.
  override func serviceExtensionTimeWillExpire() {
    task?.cancel()
    finish()
  }

  private func finish() {
    guard let handler = contentHandler, let content = best else { return }
    contentHandler = nil
    handler(content)
  }

  /// Only https pictures are fetched.
  static func imageURL(in info: [AnyHashable: Any]) -> URL? {
    var found: String?
    if let rich = info["richContent"] as? [String: Any] { found = rich["image"] as? String }
    if found == nil, let fcm = info["fcm_options"] as? [String: Any] { found = fcm["image"] as? String }
    if found == nil { found = info["image"] as? String }
    if found == nil, let data = info["data"] as? [String: Any] { found = data["image"] as? String }
    guard let text = found, let url = URL(string: text), url.scheme?.lowercased() == "https" else { return nil }
    return url
  }

  static func fileExtension(mime: String, url: URL) -> String {
    switch mime.lowercased() {
    case "image/png": return "png"
    case "image/gif": return "gif"
    case "image/webp": return "webp"
    case "image/jpeg", "image/jpg": return "jpg"
    default:
      let ext = url.pathExtension.lowercased()
      return ["png", "gif", "jpg", "jpeg", "webp"].contains(ext) ? ext : "jpg"
    }
  }
}
