package it.ironhorse.gym.timer

import it.ironhorse.gym.ponte.leggi
import it.ironhorse.gym.ponte.numero
import it.ironhorse.gym.ponte.testo
import org.json.JSONObject

/**
 * Il messaggio «timer» del ponte: un conto alla rovescia che finisce a [fine] (epoch ms) e dura in tutto [tot]
 * secondi. [titolo] e [testo] vanno nella notifica che conta, [fineTitolo] e [fineTesto] in quella di fine;
 * [frase], se c'è, si dice a voce alla fine.
 */
data class DatiTimer(
    val id: String,
    val fine: Long,
    val tot: Int,
    val titolo: String,
    val testo: String,
    val fineTitolo: String,
    val fineTesto: String,
    val frase: String? = null,
    val volume: Float = 1f,
    val velocita: Float = 1f,
) {
    /** Lo stesso oggetto del messaggio, per tenerlo da parte finché suona la sveglia. */
    fun comeTesto(): String = JSONObject()
        .put("id", id).put("fine", fine).put("tot", tot)
        .put("titolo", titolo).put("testo", testo).put("fineTitolo", fineTitolo).put("fineTesto", fineTesto)
        .putOpt("frase", frase).put("volume", volume.toDouble()).put("velocita", velocita.toDouble())
        .toString()

    companion object {
        /** null se manca un campo obbligatorio o uno ha il tipo sbagliato. Una frase vuota vale «nessuna frase». */
        fun da(dati: JSONObject): DatiTimer? {
            fun facoltativo(nome: String, predefinito: Float): Float? =
                if (dati.isNull(nome)) predefinito else dati.numero(nome)?.toFloat()
            return DatiTimer(
                id = dati.testo("id")?.takeIf { it.isNotEmpty() } ?: return null,
                fine = dati.numero("fine")?.toLong()?.takeIf { it > 0 } ?: return null,
                tot = dati.numero("tot")?.toInt()?.takeIf { it >= 0 } ?: return null,
                titolo = dati.testo("titolo") ?: return null,
                testo = dati.testo("testo") ?: return null,
                fineTitolo = dati.testo("fineTitolo") ?: return null,
                fineTesto = dati.testo("fineTesto") ?: return null,
                frase = if (dati.isNull("frase")) null else (dati.testo("frase") ?: return null).ifBlank { null },
                volume = facoltativo("volume", 1f) ?: return null,
                velocita = facoltativo("velocita", 1f) ?: return null,
            )
        }

        fun daTesto(json: String?): DatiTimer? = leggi(json)?.let { da(it) }
    }
}
