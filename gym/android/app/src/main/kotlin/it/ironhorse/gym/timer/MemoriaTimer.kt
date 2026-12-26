package it.ironhorse.gym.timer

import android.content.Context
import androidx.core.content.edit

/**
 * Ciò che del timer deve sopravvivere al processo (Android può chiuderlo mentre il recupero corre): il timer
 * programmato adesso, e l'ultimo avviso di fine dato mentre l'app non era in primo piano.
 */
class MemoriaTimer(contesto: Context) {
    private val memoria = contesto.getSharedPreferences("timer", Context.MODE_PRIVATE)

    /** Il timer che aspetta la sua sveglia, o null. */
    var corrente: DatiTimer?
        get() = DatiTimer.daTesto(memoria.getString(CORRENTE, null))
        set(timer) = memoria.edit { putString(CORRENTE, timer?.comeTesto()) }

    /** Il nativo ha avvisato la fine del timer [id], alle [alle] (epoch ms). */
    fun registraAvviso(id: String, alle: Long) = memoria.edit { putString(AVVISATO, id).putLong(ALLE, alle) }

    /** Quando il nativo ha avvisato la fine del timer [id]; null se non l'ha avvisata. */
    fun avvisoDi(id: String): Long? = memoria.getLong(ALLE, 0).takeIf { memoria.getString(AVVISATO, null) == id }

    private companion object {
        const val CORRENTE = "corrente"
        const val AVVISATO = "avvisato"
        const val ALLE = "alle"
    }
}
