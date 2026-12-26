package it.ironhorse.gym.ponte.gestori

import it.ironhorse.gym.ponte.Gestore
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.widget.DatiWidget
import it.ironhorse.gym.widget.WidgetProssimo
import org.json.JSONObject

/**
 * widget {data:"YYYY-MM-DD", oggi:{sopra,titolo,riga}, poi:{sopra,titolo,riga}, stella?}: i dati del widget
 * «Prossimo allenamento». Mostra oggi finché la data locale è data, poi mostra poi (per intero il giorno dopo data,
 * da quello dopo ancora senza la riga sotto: vedi [DatiWidget.per]).
 */
object Widget : Gestore {
    override val tipo = "widget"
    override val capacita = "widget"

    override fun esegui(dati: JSONObject, guscio: Guscio): JSONObject {
        WidgetProssimo.ricevi(guscio.contesto, DatiWidget.da(dati) ?: return Risposta.errore("parametri"))
        return Risposta.ok()
    }
}
