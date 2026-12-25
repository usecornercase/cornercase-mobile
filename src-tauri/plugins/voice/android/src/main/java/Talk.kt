package dev.usecornercase.voice

import android.annotation.TargetApi
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

data class Heard(val text: String, val piece: Int, val ended: Boolean)

interface Listener {
    fun listening()
    fun refused(answer: String)
    fun failed(reason: String)
    fun heard(heard: Heard)
}

private const val LONGEST_WAIT_MS = 8_000L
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
class Talk(private val context: Context, private val listener: Listener) : RecognitionListener {
    private val recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
    private val main = Handler(Looper.getMainLooper())
    private var language = Tongue.wanted()
    private var piece = 0
    private var started = false
    private var held = true
    private var said = false
    private var ending: String? = null
    private var over = false
    private var told: ((String?) -> Unit)? = null

    fun start() {
        recognizer.setRecognitionListener(this)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            recognizer.checkRecognitionSupport(intent(language), context.mainExecutor, Checked(::checked, ::listen))
        } else {
            listen()
        }
    }

    private fun checked(tongue: Tongue) {
        language = tongue.tag
        when {
            over -> return
            tongue.model == Model.INSTALLED -> listen()
            tongue.model == Model.PENDING -> refuse("downloading")
            tongue.model == Model.MISSING -> refuse(download())
            else -> refuse("unsupported")
        }
    }

    private fun listen() {
        if (!over) {
            recognizer.startListening(intent(language))
        }
    }

    fun stop(next: (String?) -> Unit) {
        held = false
        if (over) {
            next(ending)
            return
        }
        told = next
        recognizer.stopListening()
        main.postDelayed({ end(null) }, LONGEST_WAIT_MS)
    }

    fun cancel() {
        held = false
        recognizer.cancel()
        end(null)
    }

    override fun onReadyForSpeech(params: Bundle?) {
        if (!started) {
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
        when {
            over -> return
            error in NOTHING_SAID -> next()
            said -> end(null)
            started -> end("the phone stopped listening (error $error)")
            else -> refused(error)
        }
    }

    private fun tell(results: Bundle?, ended: Boolean) {
        val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
        if (over || text.isNullOrBlank()) {
            return
        }
        said = true
        listener.heard(Heard(text, piece, ended))
        if (ended) {
            piece += 1
        }
    }

    private fun next() {
        if (held) {
            listen()
        } else {
            end(null)
        }
    }

    private fun refused(error: Int) = when (error) {
        SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> refuse(download())
        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> refuse("unsupported")
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> refuse("denied")
        else -> end("the phone cannot listen now (error $error)")
    }

    private fun refuse(answer: String) {
        started = true
        listener.refused(answer)
        end(null)
    }

    private fun download(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return "unsupported"
        }
        recognizer.triggerModelDownload(intent(language))
        return "downloading"
    }

    private fun end(reason: String?) {
        if (over) {
            return
        }
        over = true
        ending = reason
        recognizer.destroy()
        if (!started) {
            listener.failed(reason ?: "the phone took too long to listen")
        }
        told?.invoke(reason)
        told = null
    }

    override fun onBeginningOfSpeech() = Unit

    override fun onRmsChanged(rms: Float) = Unit

    override fun onBufferReceived(buffer: ByteArray?) = Unit

    override fun onEndOfSpeech() = Unit

    override fun onEvent(type: Int, params: Bundle?) = Unit
}
