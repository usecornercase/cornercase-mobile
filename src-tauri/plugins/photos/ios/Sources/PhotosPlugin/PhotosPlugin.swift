import Foundation
import ImageIO
import PhotosUI
import Tauri
import UIKit
import UniformTypeIdentifiers
import WebKit

struct Picked: Encodable {
  let path: String
  let name: String?
  let kind: String
  let thumbnailPath: String?
}

struct Cancelled: Encodable {
  let cancelled = true
}

struct Failure: Error {
  let message: String
}

struct AcceptArgs: Decodable {
  let on: Bool
}

enum Shrinking {
  static let maxSide = 2048
  static let jpegQuality = 0.85
  static let thumbnailSide = 192
  static let thumbnailQuality = 0.7

  static func source(at url: URL) throws -> CGImageSource {
    try readable(CGImageSourceCreateWithURL(url as CFURL, nil))
  }

  static func source(of data: Data) throws -> CGImageSource {
    try readable(CGImageSourceCreateWithData(data as CFData, nil))
  }

  static func readable(_ source: CGImageSource?) throws -> CGImageSource {
    guard let source else {
      throw Failure(message: "the image cannot be read")
    }
    return source
  }

  static func shrink(_ source: CGImageSource, named name: String?) throws -> Picked {
    let png = CGImageSourceGetType(source).map { $0 as String == UTType.png.identifier } ?? false
    let image = try thumbnail(of: source, side: maxSide)
    let target = temporary(png ? "png" : "jpg")
    try write(image, to: target, as: png ? UTType.png : UTType.jpeg, quality: jpegQuality)
    return Picked(
      path: target.path, name: name, kind: png ? "png" : "jpeg", thumbnailPath: small(of: source))
  }

  static func small(of source: CGImageSource) -> String? {
    let target = temporary("jpg")
    do {
      let image = try thumbnail(of: source, side: thumbnailSide)
      try write(image, to: target, as: UTType.jpeg, quality: thumbnailQuality)
      return target.path
    } catch {
      return nil
    }
  }

  static func temporary(_ suffix: String) -> URL {
    URL(fileURLWithPath: NSTemporaryDirectory())
      .appendingPathComponent("\(UUID().uuidString).\(suffix)")
  }

  static func thumbnail(of source: CGImageSource, side: Int) throws -> CGImage {
    let options: [CFString: Any] = [
      kCGImageSourceThumbnailMaxPixelSize: min(side, longestSide(of: source)),
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceCreateThumbnailFromImageAlways: true,
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw Failure(message: "the image cannot be decoded")
    }
    return image
  }

  static func longestSide(of source: CGImageSource) -> Int {
    let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] ?? [:]
    let width = properties[kCGImagePropertyPixelWidth] as? Int ?? maxSide
    let height = properties[kCGImagePropertyPixelHeight] as? Int ?? maxSide
    return max(width, height)
  }

  static func write(_ image: CGImage, to target: URL, as type: UTType, quality: Double) throws {
    guard
      let destination = CGImageDestinationCreateWithURL(
        target as CFURL, type.identifier as CFString, 1, nil)
    else {
      throw Failure(message: "the image cannot be written")
    }
    let properties: [CFString: Any] =
      type == .png ? [:] : [kCGImageDestinationLossyCompressionQuality: quality]
    CGImageDestinationAddImage(destination, image, properties as CFDictionary)
    guard CGImageDestinationFinalize(destination) else {
      try? FileManager.default.removeItem(at: target)
      throw Failure(message: "the image cannot be written")
    }
  }
}

class PhotosPlugin: Plugin, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  static let pastedEvent = "imagepaste"

  private var pending: Invoke?
  private weak var webview: WKWebView?
  private var accepts = false
  private var held: Copied?

  override func load(webview: WKWebView) {
    self.webview = webview
    PasteHook.install(
      on: webview,
      offered: { [weak self] in self?.offersPaste ?? false },
      taken: { [weak self] in self?.tookPaste() ?? false })
  }

  @objc public func accept(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AcceptArgs.self)
    DispatchQueue.main.async {
      self.accepts = args.on
      if !args.on {
        self.held = nil
      }
      invoke.resolve()
    }
  }

  @objc public func pasted(_ invoke: Invoke) {
    DispatchQueue.main.async {
      guard let copied = self.held else {
        invoke.resolve(Cancelled())
        return
      }
      self.held = nil
      DispatchQueue.global(qos: .userInitiated).async {
        Self.answer(invoke) {
          try Shrinking.shrink(Shrinking.source(of: copied.data), named: copied.name)
        }
      }
    }
  }

  private var offersPaste: Bool {
    accepts && Clipboard.offered
  }

  private func tookPaste() -> Bool {
    guard accepts, let copied = Clipboard.taken() else {
      return false
    }
    held = copied
    webview?.evaluateJavaScript("dispatchEvent(new CustomEvent('\(Self.pastedEvent)'))")
    return true
  }

  @objc public func pick(_ invoke: Invoke) {
    DispatchQueue.main.async {
      self.present(for: invoke)
    }
  }

  private func present(for invoke: Invoke) {
    guard let root = manager.viewController else {
      invoke.reject("there is no screen to show the photo picker on")
      return
    }
    if pending != nil {
      invoke.reject("the photo picker is already open")
      return
    }
    var configuration = PHPickerConfiguration()
    configuration.filter = .images
    configuration.selectionLimit = 1
    let picker = PHPickerViewController(configuration: configuration)
    picker.delegate = self
    picker.presentationController?.delegate = self
    pending = invoke
    root.present(picker, animated: true)
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    guard let invoke = taken() else {
      return
    }
    guard let provider = results.first?.itemProvider else {
      invoke.resolve(Cancelled())
      return
    }
    load(provider, for: invoke)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    taken()?.resolve(Cancelled())
  }

  private func taken() -> Invoke? {
    let invoke = pending
    pending = nil
    return invoke
  }

  private func load(_ provider: NSItemProvider, for invoke: Invoke) {
    let name = provider.suggestedName
    provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
      guard let url = url else {
        invoke.reject("the photo cannot be loaded: \(error?.localizedDescription ?? "no file")")
        return
      }
      Self.answer(invoke) { try Shrinking.shrink(Shrinking.source(at: url), named: name) }
    }
  }

  private static func answer(_ invoke: Invoke, with shrinking: () throws -> Picked) {
    do {
      invoke.resolve(try shrinking())
    } catch let failure as Failure {
      invoke.reject(failure.message)
    } catch {
      invoke.reject("\(error)")
    }
  }
}

@_cdecl("init_plugin_photos")
func initPlugin() -> Plugin {
  return PhotosPlugin()
}
