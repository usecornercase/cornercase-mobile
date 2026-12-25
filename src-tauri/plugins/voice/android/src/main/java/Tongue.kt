package dev.usecornercase.voice

import android.annotation.TargetApi
import android.os.Build
import android.os.LocaleList
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import java.util.Locale

enum class Model { INSTALLED, PENDING, MISSING, UNSUPPORTED }

data class Tongue(val tag: String, val model: Model) {
    companion object {
        fun wanted(): String = LocaleList.getDefault()[0].stripExtensions().toLanguageTag()
    }
}

@TargetApi(Build.VERSION_CODES.TIRAMISU)
class Checked(private val told: (Tongue) -> Unit, private val untold: () -> Unit) : RecognitionSupportCallback {
    override fun onSupportResult(support: RecognitionSupport) {
        val wanted = Tongue.wanted()
        val found = listOf(
            Model.INSTALLED to support.installedOnDeviceLanguages,
            Model.PENDING to support.pendingOnDeviceLanguages,
            Model.MISSING to support.supportedOnDeviceLanguages,
        ).firstNotNullOfOrNull { (model, tags) -> near(wanted, tags)?.let { Tongue(it, model) } }
        told(found ?: Tongue(wanted, Model.UNSUPPORTED))
    }

    override fun onError(error: Int) = untold()
}

private fun near(wanted: String, tags: List<String>): String? {
    val language = Locale.forLanguageTag(wanted).language
    return tags.find { it.equals(wanted, ignoreCase = true) }
        ?: tags.filter { Locale.forLanguageTag(it).language == language }.minOrNull()
}
