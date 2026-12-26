package it.ironhorse.gym.ponte

import it.ironhorse.gym.ponte.gestori.Apri
import it.ironhorse.gym.ponte.gestori.ChiediNotifiche
import it.ironhorse.gym.ponte.gestori.FileCondividi
import it.ironhorse.gym.ponte.gestori.FileSalva
import it.ironhorse.gym.ponte.gestori.Permessi
import it.ironhorse.gym.ponte.gestori.Pronto
import it.ironhorse.gym.ponte.gestori.Schermo
import it.ironhorse.gym.ponte.gestori.Stampa
import it.ironhorse.gym.ponte.gestori.Timer
import it.ironhorse.gym.ponte.gestori.TimerEsito
import it.ironhorse.gym.ponte.gestori.TimerFerma
import it.ironhorse.gym.ponte.gestori.Vibra
import it.ironhorse.gym.ponte.gestori.Voce
import it.ironhorse.gym.ponte.gestori.VoceStato
import it.ironhorse.gym.ponte.gestori.VoceZitta
import it.ironhorse.gym.ponte.gestori.Widget
import org.json.JSONObject

/** Un tipo di messaggio del ponte. Per aggiungerne uno: un file in ponte/gestori e una riga in [GESTORI]. */
interface Gestore {
    /** Il campo "tipo" del messaggio. */
    val tipo: String

    /** La voce di "capacita" che questo gestore accende in info(); null se non ne accende. */
    val capacita: String? get() = null

    /** Gira sul thread del ponte. Se lancia, il ponte risponde {"ok":false,"errore":"interno"}. */
    fun esegui(dati: JSONObject, guscio: Guscio): JSONObject
}

/** Tutti i gestori dell'app. */
val GESTORI: List<Gestore> = listOf(
    Pronto, Schermo, Apri, Vibra, Permessi, ChiediNotifiche,
    Voce, VoceZitta, VoceStato, Timer, TimerFerma, TimerEsito,
    FileSalva, FileCondividi, Stampa, Widget,
)

class Registro(gestori: List<Gestore> = GESTORI) {
    private val perTipo = gestori.associateBy { it.tipo }

    /** Le capacità annunciate in info(): quelle dei gestori presenti, senza doppioni. */
    val capacita: List<String> = gestori.mapNotNull { it.capacita }.distinct()

    fun trova(tipo: String): Gestore? = perTipo[tipo]
}
