package it.ironhorse.gym.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import androidx.core.content.edit
import it.ironhorse.gym.MainActivity
import it.ironhorse.gym.R
import it.ironhorse.gym.TAG
import it.ironhorse.gym.widget.DatiWidget.Riga
import java.time.LocalDate
import kotlin.math.ceil

/**
 * Il widget «Prossimo allenamento» della schermata Home. I dati li manda la pagina col messaggio «widget» e restano
 * su disco: Android lo ridisegna ogni mezz'ora anche ad app chiusa, e così dopo mezzanotte passa da «oggi» a
 * «poi» da solo. Un tocco apre l'app sull'allenamento di oggi.
 */
class WidgetProssimo : AppWidgetProvider() {

    override fun onUpdate(contesto: Context, gestore: AppWidgetManager, ids: IntArray) =
        ids.forEach { disegna(contesto, gestore, it) }

    /** Il widget è stato ridimensionato: in una cella bassa le righe piccole si tolgono, in una alta tornano. */
    override fun onAppWidgetOptionsChanged(contesto: Context, gestore: AppWidgetManager, id: Int, opzioni: Bundle?) =
        disegna(contesto, gestore, id)

    companion object {
        private const val MEMORIA = "widget"
        private const val DATI = "dati"
        private const val AZIONE_APRI = "it.ironhorse.gym.APRI_DA_WIDGET"

        // L'altezza che serve alle righe: un po' d'aria sopra e sotto, più i testi, che crescono con la dimensione
        // del carattere scelta nel telefono. (WidgetAnteprimaTest confronta questi numeri col layout vero.)
        private const val ARIA_DP = 20
        private const val TRE_RIGHE_DP = 60
        private const val DUE_RIGHE_DP = 40

        /** Dati nuovi dalla pagina: si tengono da parte e si ridisegnano i widget che ci sono. */
        fun ricevi(contesto: Context, dati: DatiWidget) {
            contesto.getSharedPreferences(MEMORIA, Context.MODE_PRIVATE).edit { putString(DATI, dati.comeTesto()) }
            // null sui telefoni senza widget
            val gestore: AppWidgetManager = AppWidgetManager.getInstance(contesto) ?: return
            gestore.getAppWidgetIds(ComponentName(contesto, WidgetProssimo::class.java))
                .forEach { disegna(contesto, gestore, it) }
        }

        /**
         * Quante righe stanno bene in un widget alto [altezzaDp]: 3 (tutto), 2 (riga piccola e titolo) o 1 (solo
         * il titolo). Un'altezza sconosciuta (0) vale come «tutto». Pura.
         */
        fun righe(altezzaDp: Int, scalaTesto: Float): Int = when {
            altezzaDp <= 0 || altezzaDp >= ARIA_DP + ceil(TRE_RIGHE_DP * scalaTesto).toInt() -> 3
            altezzaDp >= ARIA_DP + ceil(DUE_RIGHE_DP * scalaTesto).toInt() -> 2
            else -> 1
        }

        /**
         * Le viste del widget per [riga] (null = l'app non ha ancora mandato niente: «Apri IronHorse»), con le
         * [righe] che ci stanno.
         */
        fun viste(contesto: Context, riga: Riga?, stella: String?, righe: Int = 3): RemoteViews {
            val r = riga ?: Riga(
                contesto.getString(R.string.app_nome),
                contesto.getString(R.string.widget_vuoto_titolo),
                contesto.getString(R.string.widget_vuoto_riga),
            )
            // L'azione distingue questo PendingIntent da quello delle notifiche: per Android due intenti verso la
            // stessa Activity che cambiano solo negli extra sono lo stesso.
            val apri = PendingIntent.getActivity(
                contesto, 0,
                Intent(contesto, MainActivity::class.java).setAction(AZIONE_APRI)
                    .putExtra(MainActivity.EXTRA_AZIONE, "oggi").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            return RemoteViews(contesto.packageName, R.layout.widget_prossimo).apply {
                testo(R.id.widget_sopra, r.sopra, visibile = righe >= 2 && r.sopra.isNotEmpty())
                testo(R.id.widget_titolo, r.titolo, visibile = true)
                testo(R.id.widget_riga, r.riga, visibile = righe >= 3 && r.riga.isNotEmpty())
                testo(R.id.widget_conteggio, stella.orEmpty(), visibile = true)
                setViewVisibility(R.id.widget_stella, if (stella != null) View.VISIBLE else View.GONE)
                setOnClickPendingIntent(android.R.id.background, apri)
            }
        }

        private fun RemoteViews.testo(id: Int, testo: String, visibile: Boolean) {
            setTextViewText(id, testo)
            setViewVisibility(id, if (visibile) View.VISIBLE else View.GONE)
        }

        /** Un widget che non si disegna resta com'era: non deve mai far cadere il processo. */
        private fun disegna(contesto: Context, gestore: AppWidgetManager, id: Int) {
            try {
                val dati = DatiWidget.daTesto(
                    contesto.getSharedPreferences(MEMORIA, Context.MODE_PRIVATE).getString(DATI, null)
                )
                // Android dà due altezze: quella a telefono dritto è la massima, quella a telefono girato la minima
                val configurazione = contesto.resources.configuration
                val dritto = configurazione.orientation != Configuration.ORIENTATION_LANDSCAPE
                val altezza = gestore.getAppWidgetOptions(id).getInt(
                    if (dritto) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
                )
                gestore.updateAppWidget(
                    id,
                    viste(
                        contesto, dati?.per(LocalDate.now().toString()), dati?.stella,
                        righe(altezza, configurazione.fontScale),
                    ),
                )
            } catch (e: Exception) {
                Log.w(TAG, "widget: " + e.javaClass.simpleName)
            }
        }
    }
}
