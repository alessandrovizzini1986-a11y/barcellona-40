package it.ironhorse.gym.timer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.app.NotificationCompat
import it.ironhorse.gym.MainActivity
import it.ironhorse.gym.R
import it.ironhorse.gym.TAG

/**
 * Le due notifiche del timer: quella continua e silenziosa che conta alla rovescia mentre il recupero corre, e
 * l'avviso con suono e vibrazione quando finisce e l'app non è in primo piano. Un tocco su entrambe apre l'app.
 */
object Avvisi {
    const val ID_RECUPERO = 1
    const val ID_FINE = 2
    const val CANALE_RECUPERO = "recupero"
    const val CANALE_FINE = "fine-recupero"

    /** Se la sveglia non arrivasse, il conto alla rovescia non resta appeso: va via da solo poco dopo la fine. */
    const val MARGINE_MS = 60_000L

    private const val AZIONE_APRI = "it.ironhorse.gym.APRI_DA_NOTIFICA"
    private val VIBRAZIONE = longArrayOf(0, 300, 150, 300, 150, 500)

    /**
     * Ciò che una notifica mostra, prima di diventare una Notification. Con [contaFinoA] è quella continua col
     * cronometro alla rovescia; senza, è l'avviso di fine.
     */
    data class Dati(
        val canale: String, val titolo: String, val testo: String,
        val contaFinoA: Long? = null, val scadeTraMs: Long? = null,
    )

    /** La notifica che conta fino alla fine di [timer]. Pura. */
    fun continua(timer: DatiTimer, ora: Long) = Dati(
        CANALE_RECUPERO, timer.titolo, timer.testo,
        contaFinoA = timer.fine, scadeTraMs = (timer.fine - ora).coerceAtLeast(0) + MARGINE_MS,
    )

    /** L'avviso di fine di [timer]. Pura. */
    fun fine(timer: DatiTimer) = Dati(CANALE_FINE, timer.fineTitolo, timer.fineTesto)

    /**
     * Le notifiche del canale [canale] arrivano all'utente? No se sono spente per tutta l'app (permesso mancante o
     * tolto) o se l'utente ha bloccato quel canale. Un canale non ancora creato vale acceso.
     */
    fun accese(contesto: Context, canale: String): Boolean {
        val gestore = contesto.getSystemService(NotificationManager::class.java)
        return gestore.areNotificationsEnabled() &&
            gestore.getNotificationChannel(canale)?.importance != NotificationManager.IMPORTANCE_NONE
    }

    /** false se le notifiche sono spente (per l'app o per il canale): non è un errore. */
    fun mostraContinua(contesto: Context, timer: DatiTimer): Boolean =
        mostra(contesto, ID_RECUPERO, continua(timer, System.currentTimeMillis()))

    fun togliContinua(contesto: Context) = togli(contesto, ID_RECUPERO)

    /** false se le notifiche sono spente. */
    fun mostraFine(contesto: Context, timer: DatiTimer): Boolean = mostra(contesto, ID_FINE, fine(timer))

    fun togliFine(contesto: Context) = togli(contesto, ID_FINE)

    fun notifica(contesto: Context, dati: Dati): Notification {
        creaCanali(contesto)
        // L'azione serve solo a distinguerlo: due PendingIntent verso la stessa Activity che cambiano solo negli
        // extra per Android sono lo stesso, e questo non deve mai prendersi l'«azione» di una scorciatoia.
        val apri = PendingIntent.getActivity(
            contesto, 0,
            Intent(contesto, MainActivity::class.java).setAction(AZIONE_APRI).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val costruttore = NotificationCompat.Builder(contesto, dati.canale)
            .setSmallIcon(R.drawable.ic_notifica)
            .setColor(contesto.getColor(R.color.ambra))
            .setContentTitle(dati.titolo)
            .setContentText(dati.testo)
            .setStyle(NotificationCompat.BigTextStyle().bigText(dati.testo))
            .setContentIntent(apri)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
        if (dati.contaFinoA != null) {
            costruttore
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setOngoing(true)
                .setWhen(dati.contaFinoA)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
            dati.scadeTraMs?.let { costruttore.setTimeoutAfter(it) }
        } else {
            costruttore
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                // quando la notifica passa al servizio che dice la frase, Android non deve nasconderla per dieci secondi
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        }
        return costruttore.build()
    }

    /** I canali si creano a ogni notifica: se ci sono già Android non cambia niente (né le scelte dell'utente). */
    private fun creaCanali(contesto: Context) {
        val recupero = NotificationChannel(
            CANALE_RECUPERO, contesto.getString(R.string.canale_recupero), NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = contesto.getString(R.string.canale_recupero_descrizione)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setShowBadge(false)
        }
        // importanza alta: compare in cima allo schermo, col suono delle notifiche del telefono
        val fine = NotificationChannel(
            CANALE_FINE, contesto.getString(R.string.canale_fine), NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = contesto.getString(R.string.canale_fine_descrizione)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            enableVibration(true)
            vibrationPattern = VIBRAZIONE
            setShowBadge(false)
        }
        contesto.getSystemService(NotificationManager::class.java).createNotificationChannels(listOf(recupero, fine))
    }

    private fun mostra(contesto: Context, id: Int, dati: Dati): Boolean = try {
        val accese = accese(contesto, dati.canale)
        if (accese) contesto.getSystemService(NotificationManager::class.java).notify(id, notifica(contesto, dati))
        accese
    } catch (e: Exception) {
        Log.w(TAG, "notifica: " + e.javaClass.simpleName)
        false
    }

    private fun togli(contesto: Context, id: Int) {
        try {
            contesto.getSystemService(NotificationManager::class.java).cancel(id)
        } catch (e: Exception) {
            Log.w(TAG, "notifica: " + e.javaClass.simpleName)
        }
    }
}
