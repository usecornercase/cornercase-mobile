package dev.usecornercase.voice

import android.annotation.TargetApi
import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.WindowManager

data class Heard(val text: String, val piece: Int, val ended: Boolean)

data class Ending(val answer: String = "listening", val reason: String? = null)

interface Listener {
    fun listening()
    fun refused(ending: Ending)
    fun heard(heard: Heard)
    fun over()
}

private const val LONGEST_WAIT_MS = 8_000L
private const val LONGEST_TALK_MS = 300_000L
private const val SHORTEST_SESSION_MS = 500L
private const val SILENCE_MS = 10_000
private val NOTHING_SAID = setOf(SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT)

private fun intent(language: String): Intent {
    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val silence = RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS
        intent.putExtra(RecognizerIntent.EXTRA_ENABLE_FORMATTING, RecognizerIntent.FORMATTING_OPTIMIZE_QUALITY)
            .putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, silence)
            .putExtra(silence, SILENCE_MS)
    }
    return intent
}

@TargetApi(Build.VERSION_CODES.S)
class Talk(private val activity: Activity, private val listener: Listener) : RecognitionListener {
    private val recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity)
    private val main = Handler(Looper.getMainLooper())
    private var language = Tongue.wanted()
    private var piece = 0
    private var since = 0L
    private var started = false
    private var held = true
    private var said = false
    private var saidNow = false
    private var ending: Ending? = null
    private var told: ((Ending) -> Unit)? = null

    fun start() {
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        recognizer.setRecognitionListener(this)
        main.postDelayed(::unanswered, LONGEST_WAIT_MS)
        main.postDelayed({ end(Ending()) }, LONGEST_TALK_MS)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            recognizer.checkRecognitionSupport(intent(language), activity.mainExecutor, Checked(::checked, ::listen))
        } else {
            listen()
        }
    }

    private fun checked(tongue: Tongue) {
        language = tongue.tag
        when {
            ending != null -> return
            tongue.model == Model.INSTALLED -> listen()
            tongue.model == Model.PENDING -> end(Ending("downloading"))
            tongue.model == Model.MISSING -> end(Ending(download()))
            else -> end(Ending("unsupported"))
        }
    }

    private fun listen() {
        if (ending == null) {
            piece += 1
            saidNow = false
            since = SystemClock.elapsedRealtime()
            recognizer.startListening(intent(language))
        }
    }

    private fun unanswered() {
        if (!started) {
            end(Ending(reason = "the phone took too long to listen"))
        }
    }

    fun stop(next: (Ending) -> Unit) {
        held = false
        val ended = ending
        if (ended != null) {
            next(ended)
            return
        }
        told = next
        recognizer.stopListening()
        main.postDelayed({ end(Ending()) }, LONGEST_WAIT_MS)
    }

    fun cancel() {
        held = false
        recognizer.cancel()
        end(Ending("cancelled"))
    }

    override fun onReadyForSpeech(params: Bundle?) {
        if (!started && ending == null) {
            started = true
            listener.listening()
        }
    }

    override fun onPartialResults(partial: Bundle?) = tell(partial, false)

    override fun onSegmentResults(segment: Bundle) = tell(segment, true)

    override fun onEndOfSegmentedSession() = next()

    override fun onResults(results: Bundle?) {
        tell(results, true)
        next()
    }

    override fun onError(error: Int) {
        val refusal = refusal(error)
        when {
            ending != null -> return
            refusal != null -> end(Ending(refusal))
            error in NOTHING_SAID || saidNow -> next()
            said -> end(Ending())
            started -> end(Ending(reason = "the phone stopped listening (error $error)"))
            else -> end(Ending(reason = "the phone cannot listen now (error $error)"))
        }
    }

    private fun tell(results: Bundle?, ended: Boolean) {
        val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
        if (ending != null) {
            return
        }
        if (!text.isNullOrBlank()) {
            said = true
            saidNow = true
            listener.heard(Heard(text, piece, ended))
        }
        if (ended) {
            piece += 1
        }
    }

    private fun next() {
        val lasted = saidNow || SystemClock.elapsedRealtime() - since > SHORTEST_SESSION_MS
        if (held && lasted) {
            listen()
        } else {
            end(Ending())
        }
    }

    private fun refusal(error: Int): String? = when (error) {
        SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> download()
        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> "unsupported"
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "denied"
        else -> null
    }

    private fun download(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return "unsupported"
        }
        recognizer.triggerModelDownload(intent(language))
        return "downloading"
    }

    private fun end(last: Ending) {
        if (ending != null) {
            return
        }
        ending = last
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        main.removeCallbacksAndMessages(null)
        main.post(recognizer::destroy)
        when {
            !started -> listener.refused(last)
            held -> listener.over()
        }
        told?.invoke(last)
        told = null
    }

    override fun onBeginningOfSpeech() = Unit

    override fun onRmsChanged(rms: Float) = Unit

    override fun onBufferReceived(buffer: ByteArray?) = Unit

    override fun onEndOfSpeech() = Unit

    override fun onEvent(type: Int, params: Bundle?) = Unit
}
