package it.ironhorse.gym.ponte

import android.content.Context
import it.ironhorse.gym.MainActivity
import org.json.JSONObject

/** Quello che un gestore può chiedere al guscio. I gestori girano sul thread del ponte, mai su quello principale. */
interface Guscio {
    /** Contesto d'applicazione: vale anche quando l'Activity non c'è più. */
    val contesto: Context

    /** Esegue sul thread principale, solo se l'Activity è viva. Un errore lì dentro si registra e non esce. */
    fun suPrincipale(azione: (MainActivity) -> Unit)

    /** Evento nativo → JS: CustomEvent "ironhorse-nativo" col dettaglio dato. Da qualunque thread. */
    fun evento(dettaglio: JSONObject)
}
