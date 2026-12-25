import Foundation
import Speech
import Tauri

struct StartArgs: Decodable {
  let channel: Channel
}

struct Offered: Encodable {
  let offered: Bool
}

enum Told: Encodable {
  case heard(Heard)
  case over

  private enum Name: CodingKey {
    case heard
    case over
  }

  func encode(to encoder: Encoder) throws {
    var told = encoder.container(keyedBy: Name.self)
    switch self {
    case .heard(let heard): try told.encode(heard, forKey: .heard)
    case .over: try told.encodeNil(forKey: .over)
    }
  }
}

struct Answered: Encodable {
  let answer: String

  static let listening = Answered(answer: "listening")
  static let asked = Answered(answer: "asked")
  static let denied = Answered(answer: "denied")
  static let noModel = Answered(answer: "no_model")
  static let unsupported = Answered(answer: "unsupported")
}

class VoicePlugin: Plugin {
  private let queue = DispatchQueue(label: "cornercase.voice")
  private var talk: Talk?

  @objc public func offered(_ invoke: Invoke) {
    queue.async {
      invoke.resolve(Offered(offered: Tongue.recognizer() != nil))
    }
  }

  @objc public func start(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(StartArgs.self)
    switch Permission.now {
    case .denied:
      invoke.resolve(Answered.denied)
    case .unasked:
      Permission.ask { invoke.resolve($0 ? Answered.asked : Answered.denied) }
    case .granted:
      queue.async {
        self.listen(invoke, to: args.channel)
      }
    }
  }

  @objc public func stop(_ invoke: Invoke) {
    queue.async {
      guard let talk = self.talk else {
        invoke.reject("nothing was being said")
        return
      }
      talk.stop { result in
        self.talk = nil
        switch result {
        case .success: invoke.resolve(Answered.listening)
        case .failure(let error): invoke.reject(Self.reason(error))
        }
      }
    }
  }

  @objc public func cancel(_ invoke: Invoke) {
    queue.async {
      self.talk?.cancel()
      self.talk = nil
      invoke.resolve()
    }
  }

  private func listen(_ invoke: Invoke, to channel: Channel) {
    talk?.cancel()
    talk = nil
    guard let recognizer = Tongue.recognizer() else {
      invoke.resolve(Answered.unsupported)
      return
    }
    guard recognizer.supportsOnDeviceRecognition else {
      invoke.resolve(Answered.noModel)
      return
    }
    let talk = Talk(recognizer, on: queue) { Self.send($0, to: channel) }
    do {
      try talk.start()
      self.talk = talk
      invoke.resolve(Answered.listening)
    } catch {
      invoke.reject(Self.reason(error))
    }
  }

  private static func send(_ told: Told, to channel: Channel) {
    do {
      try channel.send(told)
    } catch {
      Logger.error("cornercase-mobile: what was heard was not sent: \(error)")
    }
  }

  private static func reason(_ error: Error) -> String {
    (error as? Failure)?.message ?? error.localizedDescription
  }
}

@_cdecl("init_plugin_voice")
func initPlugin() -> Plugin {
  return VoicePlugin()
}
