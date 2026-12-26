package it.ironhorse.gym.ponte.gestori

import android.view.WindowManager
import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.vero
import org.json.JSONObject

/** schermo {acceso:boolean}: tiene acceso lo schermo finché il web non lo rilascia (o la pagina si ricarica). */
object Schermo : Gestore {
    override val tipo = "schermo"
    override val capacita = "schermo"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        val acceso = dati.vero("acceso") ?: return Risposta.errore("parametri")
        guscio.suPrincipale {
            if (acceso) it.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else it.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        return Risposta.ok()
    }
}
