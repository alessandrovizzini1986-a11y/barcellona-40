package it.ironhorse.gym.ponte

import android.os.Build
import android.util.Log
import android.webkit.JavascriptInterface
import it.ironhorse.gym.BuildConfig
import it.ironhorse.gym.TAG
import org.json.JSONArray
import org.json.JSONObject

/**
 * L'oggetto che la pagina vede come window.IronHorseNativo (contratto del ponte, versione 1).
 * Stringa JSON in, stringa JSON fuori, mai un'eccezione verso JS. Risponde solo se la pagina principale è dentro
 * l'app. I metodi arrivano su un thread che non è quello principale: ciò che tocca l'interfaccia passa da
 * [Guscio.suPrincipale]. Nei log finiscono solo il tipo del messaggio e il nome dell'errore, mai i dati.
 */
class Ponte(
    private val guscio: Guscio,
    private val versioneWebView: String,
    private val paginaNostra: () -> Boolean,
    private val registro: Registro = Registro(),
) {
    @JavascriptInterface
    fun info(): String = rispondi {
        JSONObject()
            .put("v", 1)
            .put("app", JSONObject().put("codice", BuildConfig.VERSION_CODE).put("nome", BuildConfig.VERSION_NAME))
            .put("android", Build.VERSION.SDK_INT)
            .put("webview", versioneWebView)
            .put("capacita", JSONArray(registro.capacita))
    }

    @JavascriptInterface
    fun invia(json: String?): String = rispondi {
        val dati = leggi(json) ?: return@rispondi Risposta.errore("json")
        val gestore = registro.trova(dati.optString("tipo")) ?: return@rispondi Risposta.errore("tipo-sconosciuto")
        try {
            gestore.esegui(dati, guscio)
        } catch (e: Exception) {
            Log.w(TAG, "gestore " + gestore.tipo + ": " + e.javaClass.simpleName)
            Risposta.errore("interno")
        }
    }

    /** L'ultima rete: qualunque cosa succeda, alla pagina torna una stringa JSON. */
    private inline fun rispondi(azione: () -> JSONObject): String = try {
        (if (paginaNostra()) azione() else Risposta.errore("origine")).toString()
    } catch (e: Throwable) {
        Log.w(TAG, "ponte: " + e.javaClass.simpleName)
        """{"ok":false,"errore":"interno"}"""
    }
}
