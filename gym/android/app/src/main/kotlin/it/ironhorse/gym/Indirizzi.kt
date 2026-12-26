package it.ironhorse.gym

/**
 * Dove va un indirizzo: resta nella WebView, si apre fuori, o non si apre affatto. Funzioni pure.
 * Gli indirizzi arrivano dalla WebView già normalizzati (schema e host minuscoli, niente «..»), e la base finisce
 * con «/»: per questo basta il confronto sul prefisso.
 */
object Indirizzi {
    enum class Destino { APP, FUORI, VIETATO }

    private val LOCALHOST = Regex("""^http://(localhost|127\.0\.0\.1)(:\d+)?([/?#].*)?$""", RegexOption.IGNORE_CASE)

    /** true se l'indirizzo sta dentro l'app: comincia con la base. */
    fun dentro(url: String?, base: String): Boolean = url != null && url.startsWith(base)

    /** true se le due stringhe hanno la stessa origine (schema, host e porta). Serve per la posizione. */
    fun stessaOrigine(a: String?, b: String): Boolean {
        val oa = origine(a) ?: return false
        return oa.equals(origine(b), ignoreCase = true)
    }

    /**
     * true se l'indirizzo è un pacchetto Android (finisce in .apk, prima di «?» e «#»): è l'aggiornamento
     * dell'app, che sta sul sito accanto alle pagine. La WebView non saprebbe che farne; il browser lo scarica.
     */
    fun pacchetto(url: String): Boolean =
        url.substringBefore('#').substringBefore('?').endsWith(".apk", ignoreCase = true)

    /**
     * Nella WebView resta ciò che sta dentro l'app, tranne i pacchetti .apk, che vanno sempre fuori.
     * Fuori dall'app passano solo https, mailto e tel; in debug anche http verso localhost (il server di prova).
     * Tutto il resto (intent:, file:, javascript:, http…) non si apre.
     */
    fun destino(url: String?, base: String, debug: Boolean): Destino {
        if (url.isNullOrBlank()) return Destino.VIETATO
        if (dentro(url, base) && !pacchetto(url)) return Destino.APP
        return when (url.substringBefore(':', "").lowercase()) {
            "https", "mailto", "tel" -> Destino.FUORI
            "http" -> if (debug && LOCALHOST.matches(url)) Destino.FUORI else Destino.VIETATO
            else -> Destino.VIETATO
        }
    }

    /** «https://host:porta» di un indirizzo http(s), senza barra finale; null se non lo è. */
    private fun origine(url: String?): String? =
        Regex("""^(https?://[^/?#@\\]+)([/?#].*)?$""", RegexOption.IGNORE_CASE).find(url ?: "")?.groupValues?.get(1)
}
