package android.webkit

/**
 * Un errore di rete per i test. Sta in questo pacchetto perché il costruttore di WebResourceError, nell'SDK, si vede
 * solo da qui; sul telefono gli errori li costruisce la WebView.
 */
class ErroreDiRete : WebResourceError() {
    override fun getErrorCode() = WebViewClient.ERROR_HOST_LOOKUP
    override fun getDescription(): CharSequence = "net::ERR_NAME_NOT_RESOLVED"
}
