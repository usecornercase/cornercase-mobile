package dev.usecornercase.voice

import android.annotation.TargetApi
import android.icu.util.ULocale
import android.os.Build
import android.os.LocaleList
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback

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

private val CHINESE = setOf("cmn", "yue")

private fun near(wanted: String, tags: List<String>): String? {
    val whole = whole(wanted)
    return tags.sorted().filter { language(whole(it)) == language(whole) }.maxByOrNull { likeness(whole(it), whole) }
}

private fun whole(tag: String): ULocale = ULocale.addLikelySubtags(ULocale.forLanguageTag(tag))

private fun language(locale: ULocale): String = if (locale.language in CHINESE) "zh" else locale.language

private fun likeness(one: ULocale, other: ULocale): Int =
    (if (one.script == other.script) 2 else 0) + (if (one.country == other.country) 1 else 0)
