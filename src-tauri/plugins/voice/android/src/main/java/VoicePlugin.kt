package dev.usecornercase.voice

import android.Manifest
import android.app.Activity
import android.os.Build
import android.speech.SpeechRecognizer
import app.tauri.Logger
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject

private const val MICROPHONE = "microphone"

@InvokeArg
class StartArgs {
    lateinit var channel: Channel
}

private fun answer(answer: String): JSObject = JSObject().put("answer", answer)

private fun Invoke.tell(ending: Ending) =
    if (ending.reason == null) resolve(answer(ending.answer)) else reject(ending.reason)

private class Starting(private val invoke: Invoke, private val channel: Channel) : Listener {
    override fun listening() = invoke.resolve(answer("listening"))

    override fun refused(ending: Ending) = invoke.tell(ending)

    override fun heard(heard: Heard) =
        send("heard", JSObject().put("text", heard.text).put("piece", heard.piece).put("ended", heard.ended))

    override fun over() = send("over", JSONObject.NULL)

    private fun send(name: String, told: Any) {
        try {
            channel.send(JSObject().put(name, told))
        } catch (failed: Exception) {
            Logger.error("cornercase-mobile: what was heard was not sent", failed)
        }
    }
}

@TauriPlugin(permissions = [Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = MICROPHONE)])
class VoicePlugin(private val activity: Activity) : Plugin(activity) {
    private var talk: Talk? = null

    private val transcribes: Boolean
        get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            SpeechRecognizer.isOnDeviceRecognitionAvailable(activity)

    @Command
    fun offered(invoke: Invoke) {
        invoke.resolve(JSObject().put("offered", transcribes))
    }

    @Command
    fun start(invoke: Invoke) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) {
            activity.runOnUiThread { listen(invoke) }
        } else {
            requestPermissionForAlias(MICROPHONE, invoke, "answered")
        }
    }

    @PermissionCallback
    fun answered(invoke: Invoke) {
        val granted = getPermissionState(MICROPHONE) == PermissionState.GRANTED
        invoke.resolve(answer(if (granted) "asked" else "denied"))
    }

    @Command
    fun stop(invoke: Invoke) {
        activity.runOnUiThread {
            val stopped = talk
            if (stopped == null) {
                invoke.reject("nothing was being said")
            } else {
                stopped.stop { ending ->
                    talk = null
                    invoke.tell(ending)
                }
            }
        }
    }

    @Command
    fun cancel(invoke: Invoke) {
        activity.runOnUiThread {
            talk?.cancel()
            talk = null
            invoke.resolve()
        }
    }

    private fun listen(invoke: Invoke) {
        talk?.cancel()
        talk = null
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !transcribes) {
            invoke.resolve(answer("unsupported"))
            return
        }
        val channel = invoke.parseArgs(StartArgs::class.java).channel
        talk = Talk(activity, Starting(invoke, channel)).also { it.start() }
    }
}
