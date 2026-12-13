import Foundation
import ObjectiveC
import UIKit
import UniformTypeIdentifiers
import WebKit

struct Copied {
  let data: Data
  let name: String?
}

enum Clipboard {
  static var offered: Bool {
    UIPasteboard.general.hasImages
  }

  static func taken() -> Copied? {
    let board = UIPasteboard.general
    guard !board.hasStrings, board.hasImages,
      let type = board.types.first(where: isImage),
      let data = board.data(forPasteboardType: type)
    else {
      return nil
    }
    return Copied(data: data, name: board.itemProviders.first?.suggestedName)
  }

  static func isImage(_ identifier: String) -> Bool {
    UTType(identifier)?.conforms(to: .image) ?? false
  }
}

enum PasteHook {
  typealias Asking = @convention(c) (AnyObject, Selector, Selector, AnyObject?) -> Bool
  typealias Pasting = @convention(c) (AnyObject, Selector, AnyObject?) -> Void

  static let observedPrefix = "NSKVONotifying_"
  static let canPerform = #selector(UIResponder.canPerformAction(_:withSender:))
  static let paste = #selector(UIResponderStandardEditActions.paste(_:))
  static var installed = false

  static func install(
    on webview: WKWebView, offered: @escaping () -> Bool, taken: @escaping () -> Bool
  ) {
    guard !installed, let own = ownClass(of: webview) else {
      return
    }
    installed = true
    hookAsking(in: own, offered: offered)
    hookPasting(in: own, taken: taken)
  }

  static func ownClass(of object: AnyObject) -> AnyClass? {
    var found: AnyClass? = object_getClass(object)
    while let current = found, NSStringFromClass(current).hasPrefix(observedPrefix) {
      found = class_getSuperclass(current)
    }
    return found
  }

  static func hookAsking(in own: AnyClass, offered: @escaping () -> Bool) {
    guard let previous = class_getMethodImplementation(own, canPerform) else {
      return
    }
    let asked = unsafeBitCast(previous, to: Asking.self)
    let block: @convention(block) (AnyObject, Selector, AnyObject?) -> Bool = { view, action, sender in
      asked(view, canPerform, action, sender) || (action == paste && offered())
    }
    replace(canPerform, in: own, with: imp_implementationWithBlock(block))
  }

  static func hookPasting(in own: AnyClass, taken: @escaping () -> Bool) {
    guard let previous = class_getMethodImplementation(own, paste) else {
      return
    }
    let pasted = unsafeBitCast(previous, to: Pasting.self)
    let block: @convention(block) (AnyObject, AnyObject?) -> Void = { view, sender in
      if !taken() {
        pasted(view, paste, sender)
      }
    }
    replace(paste, in: own, with: imp_implementationWithBlock(block))
  }

  static func replace(_ selector: Selector, in own: AnyClass, with hook: IMP) {
    guard let method = class_getInstanceMethod(own, selector) else {
      return
    }
    if !class_addMethod(own, selector, hook, method_getTypeEncoding(method)) {
      method_setImplementation(method, hook)
    }
  }
}
