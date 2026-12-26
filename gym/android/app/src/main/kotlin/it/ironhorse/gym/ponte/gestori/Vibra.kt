package it.ironhorse.gym.ponte.gestori

import android.content.Context
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.numeri
import org.json.JSONObject

/**
 * vibra {schema:number[]}: millisecondi acceso/spento alternati, come navigator.vibrate. Schema vuoto o tutto a
 * zero ferma la vibrazione in corso. Si dichiara «sveglia»: così vibra anche col risparmio energetico acceso e
 * con le vibrazioni del tocco spente nelle impostazioni del telefono.
 */
object Vibra : Gestore {
    override val tipo = "vibra"
    override val capacita = "aptica"

    private const val MAX_PASSI = 99          // gli stessi tetti di navigator.vibrate in Chrome
    private const val MAX_PASSO_MS = 10_000L

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val schema = dati.numeri("schema") ?: return Risposta.errore("parametri")
        val vibratore = vibratore(guscio.contesto)
        if (!vibratore.hasVibrator()) return Risposta.errore("senza-vibrazione")
        val tempi = tempi(schema)
        if (tempi == null) {
            vibratore.cancel()
            return Risposta.ok()
        }
        val effetto = VibrationEffect.createWaveform(tempi, -1)
        if (Build.VERSION.SDK_INT >= 33) {
            vibratore.vibrate(effetto, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        } else {
            @Suppress("DEPRECATION")
            vibratore.vibrate(effetto, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
        }
        return Risposta.ok()
    }

    /**
     * Dallo schema del web [acceso, spento, acceso…] ai tempi di VibrationEffect, che cominciano da «spento»:
     * si mette uno zero davanti. null se non c'è niente da far vibrare. Pura.
     */
    fun tempi(schema: List<Double>): LongArray? {
        val passi = schema.take(MAX_PASSI).map { it.toLong().coerceIn(0, MAX_PASSO_MS) }
        if (passi.withIndex().none { it.index % 2 == 0 && it.value > 0 }) return null   // nessun tratto «acceso»
        return longArrayOf(0) + passi
    }

    private fun vibratore(contesto: Context): Vibrator =
        if (Build.VERSION.SDK_INT >= 31) {
            (contesto.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            contesto.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
}
