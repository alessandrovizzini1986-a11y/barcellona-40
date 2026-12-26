package it.ironhorse.gym.widget

import it.ironhorse.gym.ponte.leggi
import it.ironhorse.gym.ponte.testo
import org.json.JSONObject

/**
 * Il messaggio «widget» del ponte: che cosa mostra il widget «Prossimo allenamento». [oggi] vale finché la data
 * locale del telefono è [data] (YYYY-MM-DD), da lì in poi vale [poi]; [stella], se c'è, è il conteggio accanto alla
 * stella.
 */
data class DatiWidget(val data: String, val oggi: Riga, val poi: Riga, val stella: String? = null) {

    /** Le tre scritte del widget: riga piccola in alto, titolo, riga sotto. */
    data class Riga(val sopra: String, val titolo: String, val riga: String)

    /**
     * Ciò che si mostra nel giorno [giorno] (YYYY-MM-DD). Un giorno che precede [data] (orologio spostato indietro,
     * cambio di fuso) vale ancora «oggi». Pura.
     */
    fun per(giorno: String): Riga = if (giorno <= data) oggi else poi

    /** Lo stesso oggetto del messaggio, per tenerlo da parte: il widget si ridisegna anche ad app chiusa. */
    fun comeTesto(): String = JSONObject()
        .put("data", data).put("oggi", oggi.comeJson()).put("poi", poi.comeJson()).putOpt("stella", stella)
        .toString()

    companion object {
        // il widget è largo quattro celle: oltre queste lunghezze il testo non si vedrebbe comunque
        private const val MAX_TESTO = 80
        private const val MAX_STELLA = 8
        private val DATA = Regex("""\d{4}-\d{2}-\d{2}""")

        /** null se manca un campo obbligatorio, uno ha il tipo sbagliato, o un titolo è vuoto. */
        fun da(dati: JSONObject): DatiWidget? = DatiWidget(
            data = dati.testo("data")?.takeIf { DATA.matches(it) } ?: return null,
            oggi = riga(dati.optJSONObject("oggi")) ?: return null,
            poi = riga(dati.optJSONObject("poi")) ?: return null,
            stella = if (dati.isNull("stella")) null
            else (dati.testo("stella") ?: return null).trim().take(MAX_STELLA).ifEmpty { null },
        )

        fun daTesto(json: String?): DatiWidget? = leggi(json)?.let { da(it) }

        private fun riga(dati: JSONObject?): Riga? {
            fun campo(nome: String): String? = dati?.testo(nome)?.trim()?.take(MAX_TESTO)
            return Riga(
                sopra = campo("sopra") ?: return null,
                titolo = campo("titolo")?.takeIf { it.isNotEmpty() } ?: return null,
                riga = campo("riga") ?: return null,
            )
        }

        private fun Riga.comeJson() = JSONObject().put("sopra", sopra).put("titolo", titolo).put("riga", riga)
    }
}
