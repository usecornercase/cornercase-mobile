use rstest::rstest;

use super::*;
use crate::voice::VoiceError;

mod display {
    use super::*;

    #[rstest]
    #[case::not_paired(
        Error::NotPaired,
        "this machine no longer recognizes this phone; scan its code again in Machines"
    )]
    #[case::dropped(Error::Dropped, "the connection to the machine dropped before the command finished")]
    #[case::output_closed(Error::OutputClosed, "nothing listens to the command's output any more")]
    #[case::rejected(Error::Rejected { status: 404 }, "the machine answered with HTTP 404")]
    #[case::timeout(Error::Timeout, "the machine did not answer in time")]
    #[case::connect(Error::Connect("connection refused".to_owned()), "cannot reach the machine: connection refused")]
    #[case::protocol(
        Error::Protocol("a binary frame".to_owned()),
        "the machine sent an unexpected message: a binary frame"
    )]
    #[case::malformed_secret(
        Error::MalformedSecret,
        "the machine sent a pairing secret that is not in the expected form"
    )]
    #[case::pairing_refused(
        Error::PairingRefused,
        "the code no longer works (it lasts 10 minutes and works once): show another in cornercase's Settings › Remote"
    )]
    #[case::pairing_failed(
        Error::PairingFailed,
        "the machine could not save the pairing; show another code in cornercase's Settings › Remote and scan it"
    )]
    #[case::failed(
        Error::Failed { code: 3, stderr: "no such project".to_owned() },
        "cornercase exited with code 3: no such project"
    )]
    #[case::stale_boot(
        Error::StaleBoot("error: the server restarted".to_owned()),
        "the cornercase server restarted since the command was prepared: error: the server restarted"
    )]
    #[case::stream_ended(Error::StreamEnded, "cornercase ended a stream the app was following")]
    #[case::outdated(
        Error::Outdated,
        "cornercase on the machine is too old for this app; update cornercase on the machine and restart its server"
    )]
    #[case::contract_too_new(
        Error::ContractTooNew { server: 2, app: 1 },
        "cornercase speaks contract 2 but this app knows up to 1; update the app"
    )]
    #[case::unanswered(Error::Unanswered, "the command may have run but its answer was lost")]
    #[case::settle_timeout(
        Error::SettleTimeout,
        "the terminal input got no answer in time, so the next command did not wait for it"
    )]
    #[case::input_rejected(
        Error::InputRejected("no pane 14".to_owned()),
        "cornercase input: no pane 14"
    )]
    #[case::unknown_key(Error::UnknownKey("--force".to_owned()), "the app sends no key named \"--force\"")]
    #[case::no_keys(Error::NoKeys, "no key to send")]
    #[case::image_empty(Error::ImageEmpty, "the image is empty: there is nothing to paste")]
    #[case::image_too_large(Error::ImageTooLarge, "the image is over 32 MiB, the most cornercase pastes")]
    #[case::picker(
        Error::Picker("only the iOS app has a photo picker".to_owned()),
        "cannot pick a photo: only the iOS app has a photo picker"
    )]
    #[case::clipboard(
        Error::Clipboard("the image cannot be decoded".to_owned()),
        "cannot paste the image: the image cannot be decoded"
    )]
    #[case::voice(VoiceError::Phone("there is no microphone".to_owned()).into(), "cannot listen: there is no microphone")]
    #[case::voice_denied(
        VoiceError::Denied.into(),
        "Cornercase may not listen: allow it the microphone, and on an iPhone speech recognition, in the phone's settings"
    )]
    #[case::voice_no_model(
        VoiceError::NoModel.into(),
        "this iPhone cannot transcribe its language offline yet: turn on Dictation in Settings › General › Keyboard, with that language, and try again in a while"
    )]
    #[case::voice_downloading(
        VoiceError::Downloading.into(),
        "the phone is getting its offline speech model: try again in a while"
    )]
    #[case::voice_unsupported(
        VoiceError::Unsupported.into(),
        "this phone cannot transcribe its language offline: use the keyboard's microphone"
    )]
    #[case::json(
        Error::Json("expected value at line 1 column 1".to_owned()),
        "cornercase's output is not the expected JSON: expected value at line 1 column 1"
    )]
    #[case::store(
        Error::Store("permission denied".to_owned()),
        "cannot read or write the saved machines: permission denied"
    )]
    #[case::secrets(Error::Secrets("item not found".to_owned()), "the secret store failed: item not found")]
    #[case::no_token(Error::NoToken, "the route has no saved secret; scan its code again in Machines")]
    #[case::certificate_changed(
        Error::CertificateChanged,
        "the machine's certificate is not the one its code named; scan a new code from cornercase's Settings › Remote"
    )]
    #[case::unencrypted(
        Error::Unencrypted,
        "this machine was paired without encryption; scan a new code from cornercase's Settings › Remote to pair it again"
    )]
    #[case::unknown_machine(Error::UnknownMachine, "no saved machine has that id")]
    #[case::unknown_route(Error::UnknownRoute, "the machine has no route at that address")]
    #[case::last_route(Error::LastRoute, "a machine keeps at least one route; remove the machine instead")]
    #[case::identity(Error::Identity, "the saved identity is not a 32-byte Ed25519 seed")]
    #[case::random(Error::Random, "the system gave no random bytes for the identity")]
    fn says_what_failed(#[case] error: Error, #[case] message: &str) {
        assert_eq!(error.to_string(), message);
    }
}
