package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import org.json.JSONObject

/** chiedi-notifiche {}: chiede il permesso delle notifiche (Android 13+). L'esito arriva come evento «permessi». */
object ChiediNotifiche : Gestore {
    override val tipo = "chiedi-notifiche"
    override val capacita = "notifiche"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        guscio.suPrincipale { it.chiediNotifiche() }
        return Risposta.ok()
    }
}
