package it.ironhorse.gym.ponte

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Le risposte del ponte: {"ok":true,…} oppure {"ok":false,"errore":"<codice>"}. */
object Risposta {
    fun ok(): JSONObject = JSONObject().put("ok", true)
    fun errore(codice: String): JSONObject = JSONObject().put("ok", false).put("errore", codice)
}

/** L'oggetto JSON di un messaggio, o null se il testo non è un oggetto JSON. */
fun leggi(json: String?): JSONObject? = try {
    if (json == null) null else JSONObject(json)
} catch (e: JSONException) {
    null
}

/** Il campo se è una stringa, altrimenti null (niente conversioni silenziose da numero o booleano). */
fun JSONObject.testo(nome: String): String? = opt(nome) as? String

/** Il campo se è un booleano, altrimenti null. */
fun JSONObject.vero(nome: String): Boolean? = opt(nome) as? Boolean

/** Il campo se è un numero finito, altrimenti null. */
fun JSONObject.numero(nome: String): Double? = (opt(nome) as? Number)?.toDouble()?.takeIf { it.isFinite() }

/** Il campo se è una lista di soli numeri finiti, altrimenti null. */
fun JSONObject.numeri(nome: String): List<Double>? {
    val lista = opt(nome) as? JSONArray ?: return null
    return List(lista.length()) { i ->
        (lista.opt(i) as? Number)?.toDouble()?.takeIf { it.isFinite() } ?: return null
    }
}
