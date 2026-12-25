import AVFoundation
import Speech

struct Heard: Encodable {
  let text: String
  let piece = 0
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

final class Talk {
  private static let longestWait: TimeInterval = 8
  private static let nothingSaid = 1110

  private let recognizer: SFSpeechRecognizer
  private let queue: DispatchQueue
  private let heard: (Heard) -> Void
  private let engine = AVAudioEngine()
  private let request = SFSpeechAudioBufferRecognitionRequest()
  private var task: SFSpeechRecognitionTask?
  private var recording = false
  private var said = false
  private var ending: Result<Void, Error>?
  private var told: ((Result<Void, Error>) -> Void)?

  init(_ recognizer: SFSpeechRecognizer, on queue: DispatchQueue, heard: @escaping (Heard) -> Void) {
    self.recognizer = recognizer
    self.queue = queue
    self.heard = heard
    request.requiresOnDeviceRecognition = true
    request.shouldReportPartialResults = true
    request.taskHint = .dictation
    if #available(iOS 16, *) {
      request.addsPunctuation = true
    }
  }

  func start() throws {
    recording = true
    do {
      try openSession()
      try record()
    } catch {
      cancel()
      throw error
    }
    task = recognizer.recognitionTask(with: request) { [weak self] result, error in
      self?.queue.async {
        self?.recognized(result, error)
      }
    }
  }

  func stop(_ told: @escaping (Result<Void, Error>) -> Void) {
    closeMicrophone()
    if let ending {
      told(ending)
      return
    }
    self.told = told
    request.endAudio()
    queue.asyncAfter(deadline: .now() + Self.longestWait) { [weak self] in
      self?.end(.success(()))
    }
  }

  func cancel() {
    closeMicrophone()
    task?.cancel()
    end(.success(()))
  }

  private func openSession() throws {
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.record, mode: .measurement, options: .duckOthers)
    try session.setAllowHapticsAndSystemSoundsDuringRecording(true)
    try session.setActive(true, options: .notifyOthersOnDeactivation)
  }

  private func record() throws {
    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0, format.channelCount > 0 else {
      throw Failure(message: "there is no microphone")
    }
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [request] buffer, _ in
      request.append(buffer)
    }
    engine.prepare()
    try engine.start()
  }

  private func closeMicrophone() {
    guard recording else {
      return
    }
    recording = false
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }

  private func recognized(_ result: SFSpeechRecognitionResult?, _ error: Error?) {
    guard ending == nil else {
      return
    }
    if let result {
      tell(result)
    }
    if let error {
      end(said || (error as NSError).code == Self.nothingSaid ? .success(()) : .failure(error))
    } else if result?.isFinal == true {
      end(.success(()))
    }
  }

  private func tell(_ result: SFSpeechRecognitionResult) {
    let text = result.bestTranscription.formattedString
    said = said || !text.isEmpty
    heard(Heard(text: text, ended: result.isFinal || result.speechRecognitionMetadata != nil))
  }

  private func end(_ result: Result<Void, Error>) {
    guard ending == nil else {
      return
    }
    ending = result
    task = nil
    told?(result)
    told = nil
  }
}
