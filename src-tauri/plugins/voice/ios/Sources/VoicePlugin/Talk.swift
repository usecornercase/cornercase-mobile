import AVFoundation
import Speech
import UIKit

struct Heard: Encodable {
  let text: String
  let piece: Int
  let ended: Bool
}

struct Failure: Error {
  let message: String
}

enum Tongue {
  static func recognizer() -> SFSpeechRecognizer? {
    guard let tag = Locale.preferredLanguages.first else {
      return SFSpeechRecognizer()
    }
    let wanted = Locale(identifier: tag)
    return SFSpeechRecognizer(locale: wanted) ?? near(wanted).flatMap { SFSpeechRecognizer(locale: $0) }
  }

  private static func near(_ wanted: Locale) -> Locale? {
    SFSpeechRecognizer.supportedLocales()
      .filter { $0.languageCode == wanted.languageCode }
      .min { $0.identifier < $1.identifier }
  }
}

private final class Ear {
  private let lock = NSLock()
  private var request: SFSpeechAudioBufferRecognitionRequest?

  func turn(to request: SFSpeechAudioBufferRecognitionRequest) {
    lock.lock()
    defer { lock.unlock() }
    self.request = request
  }

  func hear(_ buffer: AVAudioPCMBuffer) {
    lock.lock()
    defer { lock.unlock() }
    request?.append(buffer)
  }

  func close() {
    lock.lock()
    defer { lock.unlock() }
    request?.endAudio()
    request = nil
  }
}

final class Talk {
  private static let longestWait: TimeInterval = 8
  private static let longestTalk: TimeInterval = 300
  private static let shortestSession: TimeInterval = 0.5
  private static let lastSyllable: TimeInterval = 0.25
  private static let nothingSaid = 1110

  private let recognizer: SFSpeechRecognizer
  private let queue: DispatchQueue
  private let tell: (Told) -> Void
  private let engine = AVAudioEngine()
  private let ear = Ear()
  private var watching: [NSObjectProtocol] = []
  private var task: SFSpeechRecognitionTask?
  private var piece = 0
  private var since = Date()
  private var recording = false
  private var said = false
  private var saidNow = false
  private var ending: Result<Void, Error>?
  private var told: ((Result<Void, Error>) -> Void)?

  init(_ recognizer: SFSpeechRecognizer, on queue: DispatchQueue, tell: @escaping (Told) -> Void) {
    self.recognizer = recognizer
    self.queue = queue
    self.tell = tell
  }

  func start() throws {
    recording = true
    Self.keepScreenOn(true)
    do {
      try openSession()
      watch()
      listen()
      try record()
    } catch {
      cancel()
      throw error
    }
    queue.asyncAfter(deadline: .now() + Self.longestTalk) { [weak self] in
      self?.end(.success(()))
    }
  }

  func stop(_ told: @escaping (Result<Void, Error>) -> Void) {
    if let ending {
      told(ending)
      return
    }
    self.told = told
    queue.asyncAfter(deadline: .now() + Self.lastSyllable) { [weak self] in
      self?.closeMicrophone()
    }
    queue.asyncAfter(deadline: .now() + Self.longestWait) { [weak self] in
      self?.end(.success(()))
    }
  }

  func cancel() {
    told = told ?? { _ in }
    end(.success(()))
  }

  private static func keepScreenOn(_ on: Bool) {
    DispatchQueue.main.async {
      UIApplication.shared.isIdleTimerDisabled = on
    }
  }

  private func openSession() throws {
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.record, mode: .measurement, options: .duckOthers)
    try session.setAllowHapticsAndSystemSoundsDuringRecording(true)
    try session.setActive(true, options: .notifyOthersOnDeactivation)
  }

  private func watch() {
    watching = [
      watch(AVAudioSession.interruptionNotification, of: AVAudioSession.sharedInstance()) { talk in
        talk.end(.success(()))
      },
      watch(.AVAudioEngineConfigurationChange, of: engine) { talk in
        talk.reopen()
      },
    ]
  }

  private func watch(_ name: Notification.Name, of object: Any, _ act: @escaping (Talk) -> Void) -> NSObjectProtocol {
    NotificationCenter.default.addObserver(forName: name, object: object, queue: nil) { [weak self] _ in
      self?.queue.async {
        if let self {
          act(self)
        }
      }
    }
  }

  private func listen() {
    piece += 1
    saidNow = false
    since = Date()
    let request = Self.request()
    ear.turn(to: request)
    task = recognizer.recognitionTask(with: request) { [weak self, piece] result, error in
      self?.queue.async {
        self?.recognized(result, error, in: piece)
      }
    }
  }

  private static func request() -> SFSpeechAudioBufferRecognitionRequest {
    let request = SFSpeechAudioBufferRecognitionRequest()
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = true
    request.taskHint = .dictation
    if #available(iOS 16, *) {
      request.addsPunctuation = true
    }
    return request
  }

  private func record() throws {
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else {
      throw Failure(message: "there is no microphone")
    }
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [ear] buffer, _ in
      ear.hear(buffer)
    }
    engine.prepare()
    try engine.start()
  }

  private func reopen() {
    guard recording, !engine.isRunning else {
      return
    }
    task?.cancel()
    engine.inputNode.removeTap(onBus: 0)
    listen()
    do {
      try record()
    } catch {
      end(said ? .success(()) : .failure(error))
    }
  }

  private func closeMicrophone() {
    guard recording else {
      return
    }
    recording = false
    Self.keepScreenOn(false)
    watching.forEach(NotificationCenter.default.removeObserver)
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    ear.close()
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func recognized(_ result: SFSpeechRecognitionResult?, _ error: Error?, in piece: Int) {
    guard ending == nil, piece == self.piece else {
      return
    }
    if let result {
      hear(result)
    }
    if let error {
      finished(quietly: (error as NSError).code == Self.nothingSaid, error)
    } else if result?.isFinal == true {
      finished(quietly: true, nil)
    }
  }

  private func hear(_ result: SFSpeechRecognitionResult) {
    let text = result.bestTranscription.formattedString
    if !text.isEmpty {
      said = true
      saidNow = true
    }
    tell(.heard(Heard(text: text, piece: piece, ended: result.isFinal || result.speechRecognitionMetadata != nil)))
  }

  private func finished(quietly: Bool, _ error: Error?) {
    let lasted = saidNow || (quietly && Date().timeIntervalSince(since) > Self.shortestSession)
    if told == nil, lasted {
      listen()
    } else if let error, !quietly, !said {
      end(.failure(error))
    } else {
      end(.success(()))
    }
  }

  private func end(_ result: Result<Void, Error>) {
    guard ending == nil else {
      return
    }
    ending = result
    closeMicrophone()
    task?.cancel()
    task = nil
    if let told {
      told(result)
    } else {
      tell(.over)
    }
    told = nil
  }
}
