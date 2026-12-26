package it.ironhorse.gym.ponte.gestori

import android.app.AlarmManager
import android.content.Context
import android.os.Build
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.timer.Avvisi
import org.json.JSONObject

/** permessi {} → {"ok":true,"notifiche":boolean,"svegliaEsatta":boolean}. */
object Permessi : Gestore {
    override val tipo = "permessi"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject = stato(guscio.contesto, Risposta.ok())

    /**
     * Aggiunge a [su] i due permessi di adesso. Serve anche all'evento «permessi». «notifiche» dice se l'avviso di
     * fine recupero può arrivare: false anche quando l'utente ha bloccato solo quel canale.
     */
    fun stato(contesto: Context, su: JSONObject): JSONObject = su
        .put("notifiche", Avvisi.accese(contesto, Avvisi.CANALE_FINE))
        .put(
            "svegliaEsatta",
            Build.VERSION.SDK_INT < 31 ||
                (contesto.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
        )
}
