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

    companion object {
        private const val CORRENTE = "corrente"
        private const val AVVISATO = "avvisato"
        private const val ALLE = "alle"

        /**
         * Il lucchetto del timer, uno per tutto il processo. I messaggi del ponte arrivano sul loro thread, la sveglia
         * su quello principale: chi legge il timer corrente, decide e lo riscrive (con la sveglia e il conto alla
         * rovescia che gli vanno dietro) lo fa qui dentro, in un passo solo. Senza, una sveglia che ha già letto il
         * timer vecchio può cancellare quello nuovo scritto nel frattempo.
         */
        fun <T> unoAllaVolta(azione: () -> T): T = synchronized(this) { azione() }
    }
}
