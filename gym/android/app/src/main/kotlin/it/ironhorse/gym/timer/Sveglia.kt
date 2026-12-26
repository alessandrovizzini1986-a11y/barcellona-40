package it.ironhorse.gym.timer

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build

/** La sveglia di fine timer. Ce n'è una sola: programmarla di nuovo sostituisce la precedente. */
object Sveglia {
    enum class Modo { ESATTA, ELASTICA }

    const val EXTRA_ID = "id"
    const val EXTRA_FINE = "fine"

    /**
     * Android sposta ad almeno cinque secondi da adesso ogni sveglia programmata per prima (nel suo sorgente:
     * AlarmManagerService, MIN_FUTURITY; la pagina di riferimento di AlarmManager non lo dice). Una sveglia
     * programmata più vicino di così alla fine del timer suona quindi in ritardo, fino a cinque secondi.
     */
    const val ANTICIPO_MINIMO_MS = 5_000L

    /**
     * Esatta dove Android la concede: sempre fino ad Android 11, col permesso da Android 12 (dal 13 lo dà
     * USE_EXACT_ALARM senza chiedere; sul 12 l'utente può toglierlo). Altrimenti elastica: suona lo stesso, ma
     * quando decide il sistema, anche con qualche minuto di ritardo a telefono fermo. Pura.
     */
    fun modo(sdk: Int, permessa: Boolean): Modo = if (sdk < 31 || permessa) Modo.ESATTA else Modo.ELASTICA

    /** Programma la sveglia di [timer] e dice com'è andata. */
    fun programma(contesto: Context, timer: DatiTimer): Modo {
        val allarmi = contesto.getSystemService(AlarmManager::class.java)
        val intento = PendingIntent.getBroadcast(
            contesto, 0,
            intent(contesto).putExtra(EXTRA_ID, timer.id).putExtra(EXTRA_FINE, timer.fine),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        if (modo(Build.VERSION.SDK_INT, Build.VERSION.SDK_INT >= 31 && allarmi.canScheduleExactAlarms()) == Modo.ESATTA) {
            try {
                allarmi.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timer.fine, intento)
                return Modo.ESATTA
            } catch (e: SecurityException) {
                // il permesso può sparire fra il controllo e la chiamata: resta la sveglia elastica
            }
        }
        allarmi.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timer.fine, intento)
        return Modo.ELASTICA
    }

    /**
     * C'è una sveglia programmata? Dopo un arresto forzato o un riavvio non c'è più, anche se la memoria del timer
     * su disco dice di sì.
     */
    fun programmata(contesto: Context): Boolean = PendingIntent.getBroadcast(
        contesto, 0, intent(contesto), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
    ) != null

    fun annulla(contesto: Context) {
        val intento = PendingIntent.getBroadcast(
            contesto, 0, intent(contesto), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
        ) ?: return
        contesto.getSystemService(AlarmManager::class.java).cancel(intento)
        intento.cancel()
    }

    private fun intent(contesto: Context) = Intent(contesto, RicevitoreSveglia::class.java)
}
