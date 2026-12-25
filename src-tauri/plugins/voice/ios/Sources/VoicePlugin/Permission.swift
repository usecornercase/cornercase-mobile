import AVFoundation
import Speech

enum Permission {
  case granted
  case denied
  case unasked

  static var now: Permission {
    let microphone = AVAudioSession.sharedInstance().recordPermission
    let speech = SFSpeechRecognizer.authorizationStatus()
    if microphone == .denied || speech == .denied || speech == .restricted {
      return .denied
    }
    return microphone == .granted && speech == .authorized ? .granted : .unasked
  }

  static func ask(_ answered: @escaping (Bool) -> Void) {
    AVAudioSession.sharedInstance().requestRecordPermission { heard in
      guard heard else {
        answered(false)
        return
      }
      SFSpeechRecognizer.requestAuthorization { status in
        answered(status == .authorized)
      }
    }
  }
}
