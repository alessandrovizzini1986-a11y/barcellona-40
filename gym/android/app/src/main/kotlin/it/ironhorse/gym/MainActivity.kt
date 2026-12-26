package it.ironhorse.gym

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.GeolocationPermissions
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.isVisible
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import it.ironhorse.gym.Indirizzi.Destino
import it.ironhorse.gym.ponte.Guscio
import it.ironhorse.gym.ponte.Ponte
import it.ironhorse.gym.ponte.gestori.Permessi
import it.ironhorse.gym.timer.Avvisi
import it.ironhorse.gym.timer.MemoriaTimer
import it.ironhorse.gym.voce.MotoreVoce
import org.json.JSONObject

/**
 * L'unica Activity: una WebView che carica il sito, più il ponte window.IronHorseNativo.
 * Non si chiude mai da sola (Indietro la manda in background) e non si ricrea a una rotazione o a un cambio di
 * tema (configChanges nel manifest): la pagina resta viva con la seduta in corso.
 * Regola della casa: una funzione accessoria che si rompe non fa mai cadere l'app.
 */
class MainActivity : ComponentActivity(), Guscio {

    /** La WebView viva. null se Android non riesce a crearla, o per un attimo mentre la si ricrea. */
    var web: WebView? = null
        private set

    private lateinit var contenitore: FrameLayout
    private lateinit var errore: View
    private val principale = Handler(Looper.getMainLooper())

    /** La pagina principale è dentro l'app? Scritta sul thread principale, letta dal thread del ponte. */
    @Volatile
    private var paginaNostra = false
    private var splashVia = false
    private var pronta = false
    private var azioneInAttesa: String? = null
    private var fallito = false

    /** L'indirizzo della pagina principale a cui il server ha appena risposto con un errore HTTP (vedi onPageStarted). */
    private var erroreHttp: String? = null
    private var ultimoCrollo = 0L

    /** L'Activity è fra onResume e onPause. Cambia solo lì, e subito dopo si chiama [allineaPrimoPiano]. */
    private var ripresa = false
    private var sceltaFile: ValueCallback<Array<Uri>>? = null
    private var posizioneInAttesa: Pair<String, GeolocationPermissions.Callback>? = null

    private val apriSelettore = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { esito ->
        val richiamo = sceltaFile
        sceltaFile = null
        sicuro("file scelto") {
            val dati = esito.data.takeIf { esito.resultCode == RESULT_OK }
            val ritagli = dati?.clipData
            val uno = dati?.data
            richiamo?.onReceiveValue(
                when {
                    ritagli != null && ritagli.itemCount > 0 -> Array(ritagli.itemCount) { ritagli.getItemAt(it).uri }
                    uno != null -> arrayOf(uno)
                    else -> null   // annullato: la pagina deve saperlo, o l'input resta bloccato
                }
            )
        }
    }

    private val chiediPosizione =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
            val attesa = posizioneInAttesa
            posizioneInAttesa = null
            sicuro("posizione") { attesa?.let { (origine, richiamo) -> richiamo.invoke(origine, haPosizione(), false) } }
        }

    private val chiediNotifica =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { concesso ->
            if (concesso) riproponiContinua()
            eventoPermessi()
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        // Barre di sistema trasparenti con le icone chiare: sotto si vede il fondo del contenitore.
        enableEdgeToEdge(SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT))
        super.onCreate(savedInstanceState)
        splash.setKeepOnScreenCondition { !splashVia }
        principale.postDelayed({ viaSplash() }, TETTO_SPLASH_MS)

        setContentView(R.layout.guscio)
        contenitore = findViewById(R.id.contenitore)
        errore = findViewById(R.id.errore)
        findViewById<View>(R.id.riprova).setOnClickListener { carica() }

        // La pagina non finisce mai sotto le barre, la tacca o la tastiera: il contenitore si stringe e la WebView
        // non riceve inset (env(safe-area-inset-*) resta a zero).
        ViewCompat.setOnApplyWindowInsetsListener(contenitore) { vista, inset ->
            val bordi = inset.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            )
            vista.setPadding(bordi.left, bordi.top, bordi.right, bordi.bottom)
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = indietro()
        })

        carica()
        MotoreVoce.prepara(this)   // il motore della voce parte adesso: quando la pagina chiede com'è messo, lo sa già
        if (savedInstanceState == null && intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) {
            leggiAzione(intent)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        leggiAzione(intent)
    }

    override fun onResume() {
        super.onResume()
        ripresa = true
        allineaPrimoPiano()
        Avvisi.togliFine(this)   // l'avviso di fine recupero ha fatto il suo: l'utente è tornato
        riproponiContinua()      // le notifiche possono essere state riaccese dalle impostazioni, a recupero avviato
        sicuro("onResume") {
            // si torna con la rete accesa, o dopo che Android ha tolto la pagina mentre l'app era in background
            if (web == null || errore.isVisible) carica()
        }
    }

    override fun onPause() {
        ripresa = false
        allineaPrimoPiano()
        super.onPause()
    }

    /**
     * L'UNICO punto in cui cambia «in primo piano». A fine timer deve avvisare uno solo: la pagina quando è
     * visibile, il guscio (RicevitoreSveglia) quando [Processo.inPrimoPiano] è false. Perciò le due cose si
     * decidono qui, insieme, e da nessun'altra parte: in primo piano vuol dire Activity ripresa e pagina viva, e la
     * WebView è in pausa esattamente quando l'Activity lo è. È WebView.onPause() a rendere la pagina «hidden»
     * (document.visibilityState, evento visibilitychange) anche quando l'Activity è in pausa ma si vede ancora:
     * la finestra di un permesso, il foglio di condivisione, un dialogo di sistema. Lo fa il motore della WebView;
     * la sua documentazione non lo promette (vedi README, «Primo piano»).
     * Pagina viva vuol dire: è quella dell'app, ha detto «pronto» e si vede. Mentre carica (avvio a freddo,
     * ricarica, WebView rifatta) e sotto la schermata «Riprova» di là non c'è nessuno che avvisi: avvisa il guscio.
     * Si chiama a ogni cambio di [ripresa], ogni volta che [web] nasce o muore, a «pronto», a ogni pagina nuova e
     * quando la schermata d'errore compare o sparisce: così anche la WebView rifatta dopo un crollo parte nello
     * stato giusto. Mai pauseTimers(): fermerebbe i timer di tutte le WebView.
     */
    private fun allineaPrimoPiano() {
        val w = web
        Processo.inPrimoPiano = ripresa && w != null && pronta && paginaNostra && !errore.isVisible
        if (w != null) sicuro("primo piano") { if (ripresa) w.onResume() else w.onPause() }
    }

    override fun onDestroy() {
        principale.removeCallbacksAndMessages(null)
        sicuro("onDestroy") {
            web?.let {
                contenitore.removeView(it)
                it.destroy()
            }
            // qui niente allineaPrimoPiano(): onPause è già passato, e un'Activity nuova può essere già davanti
            web = null
        }
        super.onDestroy()
    }

    // ---------------------------------------------------------------- per i gestori del ponte (Guscio)

    override val contesto: Context get() = applicationContext

    override fun suPrincipale(azione: (MainActivity) -> Unit) {
        principale.post { if (!isDestroyed) sicuro("suPrincipale") { azione(this) } }
    }

    override fun evento(dettaglio: JSONObject) {
        // U+2028 e U+2029 valgono in JSON ma in JavaScript vanno scritti con la sequenza di escape
        val json = dettaglio.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
        val js = "window.dispatchEvent(new CustomEvent(\"ironhorse-nativo\",{detail:$json}))"
        suPrincipale { if (paginaNostra) web?.evaluateJavascript(js, null) }
    }

    /** Messaggio «pronto»: via lo splash, e parte l'azione che aspettava il web. Sul thread principale. */
    fun webPronta() {
        pronta = true
        viaSplash()
        azioneInAttesa?.let { eventoAzione(it) }
        azioneInAttesa = null
        allineaPrimoPiano()
        // un recupero finito mentre la pagina caricava l'ha avvisato il guscio: adesso l'avviso ha fatto il suo
        if (ripresa) Avvisi.togliFine(this)
    }

    /** Chiede il permesso delle notifiche dove serve (Android 13+). In ogni caso al web arriva l'evento «permessi». */
    fun chiediNotifiche() {
        val daChiedere = Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        try {
            if (daChiedere) chiediNotifica.launch(Manifest.permission.POST_NOTIFICATIONS) else eventoPermessi()
        } catch (e: Exception) {
            eventoPermessi()
        }
    }

    private fun eventoPermessi() = sicuro("eventoPermessi") {
        evento(Permessi.stato(this, JSONObject().put("tipo", "permessi")))
    }

    /**
     * Rimette in notifica il conto alla rovescia del recupero in corso. Serve quando le notifiche si accendono a
     * recupero avviato: la pagina non rimanda un «timer» uguale all'ultimo, e senza questo il conto alla rovescia
     * comparirebbe solo dal recupero dopo. La notifica è silenziosa: riproporla non disturba.
     */
    private fun riproponiContinua() = sicuro("riproponiContinua") {
        MemoriaTimer.unoAllaVolta {
            MemoriaTimer(contesto).corrente?.takeIf { it.fine > System.currentTimeMillis() }
                ?.let { Avvisi.mostraContinua(contesto, it) }
        }
    }

    // ---------------------------------------------------------------- azioni (scorciatoie dell'icona, widget)

    /** Chi apre l'Activity con l'extra «azione» (oggi | storico) fa arrivare al web l'evento, dopo «pronto». */
    private fun leggiAzione(intent: Intent?) {
        sicuro("leggiAzione") {
            val azione = intent?.getStringExtra(EXTRA_AZIONE)?.takeIf { it in AZIONI } ?: return
            if (pronta) eventoAzione(azione) else azioneInAttesa = azione
        }
    }

    private fun eventoAzione(azione: String) = evento(JSONObject().put("tipo", "azione").put("azione", azione))

    // ---------------------------------------------------------------- splash, errore, tasto Indietro

    private fun viaSplash() {
        splashVia = true
    }

    private fun mostraErrore(titolo: Int, testo: Int) {
        findViewById<TextView>(R.id.errore_titolo).setText(titolo)
        findViewById<TextView>(R.id.errore_testo).setText(testo)
        errore.visibility = View.VISIBLE
        web?.visibility = View.INVISIBLE
        viaSplash()
        allineaPrimoPiano()
    }

    private fun nascondiErrore() {
        web?.visibility = View.VISIBLE
        errore.visibility = View.GONE
        allineaPrimoPiano()
    }

    /**
     * Contratto: il web risponde true se ha chiuso qualcosa, altrimenti l'app va in background (mai finish()).
     * In più: una pagina dell'app senza gestore (per esempio trainer.html aperta da un link) torna indietro
     * nella cronologia invece di lasciare l'utente chiuso lì.
     */
    private fun indietro() {
        val w = web
        if (w == null || errore.isVisible) {
            moveTaskToBack(true)
            return
        }
        var deciso = false
        val tempoScaduto = Runnable {
            if (!deciso) {
                deciso = true
                moveTaskToBack(true)
            }
        }
        principale.postDelayed(tempoScaduto, ATTESA_INDIETRO_MS)   // pagina bloccata: Indietro funziona lo stesso
        sicuro("indietro") {
            w.evaluateJavascript(JS_INDIETRO) { risposta ->
                if (!deciso) {
                    deciso = true
                    principale.removeCallbacks(tempoScaduto)
                    when {
                        risposta == "true" -> Unit
                        risposta == "null" && w.canGoBack() -> w.goBack()
                        else -> moveTaskToBack(true)
                    }
                }
            }
        }
    }

    // ---------------------------------------------------------------- WebView

    /** Carica (o ricarica) il sito. Se la WebView non c'è, la crea. */
    private fun carica() {
        val w = web ?: creaWeb() ?: return
        erroreHttp = null
        // Già da qui, non da onPageStarted: quello arriva in coda su questo thread, e la pagina può chiamare il
        // ponte (da un altro thread) prima. Se poi nella WebView finisce una pagina estranea, lo spengono
        // onPageStarted e doUpdateVisitedHistory.
        paginaNostra = true
        w.loadUrl(BuildConfig.URL_APP)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun creaWeb(): WebView? = try {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        val w = WebView(this)
        w.setBackgroundColor(getColor(R.color.fondo))
        w.overScrollMode = View.OVER_SCROLL_NEVER
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false   // i suoni del timer partono senza un tocco
            setSupportMultipleWindows(false)           // target=_blank e window.open passano dalla regola degli indirizzi
            allowFileAccess = false                    // niente file://; i file scelti dall'utente arrivano come content://
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            textZoom = 100
            userAgentString = "$userAgentString IronHorseApp/${BuildConfig.VERSION_NAME}"
        }
        sicuro("scurimento") {   // la pagina è già scura di suo: niente scurimento automatico
            if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
                WebSettingsCompat.setAlgorithmicDarkeningAllowed(w.settings, false)
            }
        }
        w.webViewClient = Cliente()
        w.webChromeClient = Cromo()
        w.setDownloadListener { url, _, _, _, _ ->
            // un PDF o un altro file su http(s) si apre fuori; i blob: della pagina passano dal ponte (file-salva)
            if (url != null && url.startsWith("http") &&
                Indirizzi.destino(url, BuildConfig.URL_APP, BuildConfig.DEBUG) != Destino.VIETATO
            ) {
                apriFuori(this, url)
            }
        }
        w.addJavascriptInterface(Ponte(this, versioneWebView(), { paginaNostra }), NOME_PONTE)
        contenitore.addView(w, 0, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        web = w
        allineaPrimoPiano()
        w
    } catch (e: Exception) {
        // Android System WebView assente o in aggiornamento: schermata d'errore invece di un crash
        Log.w(TAG, "creaWeb: " + e.javaClass.simpleName)
        mostraErrore(R.string.guasto_titolo, R.string.guasto_testo)
        null
    }

    private fun versioneWebView(): String = try {
        WebViewCompat.getCurrentWebViewPackage(this)?.versionName ?: ""
    } catch (e: Exception) {
        ""
    }

    private inner class Cliente : WebViewClient() {

        /** Nella WebView resta solo l'app; il resto si apre fuori (https, mailto, tel) o non si apre. */
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url.toString()
            return when (Indirizzi.destino(url, BuildConfig.URL_APP, BuildConfig.DEBUG)) {
                Destino.APP -> false
                Destino.FUORI -> {
                    if (request.isForMainFrame) apriFuori(this@MainActivity, url)
                    true
                }
                Destino.VIETATO -> true
            }
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            paginaNostra = Indirizzi.dentro(url, BuildConfig.URL_APP)
            // Un errore HTTP sulla pagina principale arriva PRIMA di onPageStarted della stessa pagina (un errore di
            // rete dopo): quella che parte adesso è la pagina d'errore del server, e la schermata «Riprova» resta.
            fallito = url != null && url == erroreHttp
            erroreHttp = null
            pronta = false
            allineaPrimoPiano()
            // pagina nuova: lo schermo acceso lo richiede lei, se le serve ancora
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }

        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
            paginaNostra = Indirizzi.dentro(url, BuildConfig.URL_APP)
        }

        override fun onPageFinished(view: WebView, url: String?) {
            if (!fallito) nascondiErrore()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) caricoFallito()
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            if (request.isForMainFrame) {
                erroreHttp = request.url.toString()
                caricoFallito()
            }
        }

        override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
            handler.cancel()
            if (Indirizzi.dentro(error.url, BuildConfig.URL_APP)) caricoFallito()
        }

        /** Il processo che disegna la pagina è morto (memoria, crollo): la WebView si butta e si rifà. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            sicuro("onRenderProcessGone") {
                if (view !== web) return@sicuro
                web = null
                allineaPrimoPiano()   // senza pagina avvisa il guscio, anche con l'app davanti
                paginaNostra = false
                pronta = false
                sceltaFile = null
                posizioneInAttesa = null
                contenitore.removeView(view)
                view.destroy()
                // in background non si ricarica (la memoria manca già): ci pensa onResume
                if (isFinishing || isDestroyed || !ripresa) return@sicuro
                val ora = SystemClock.elapsedRealtime()
                val diNuovo = ultimoCrollo != 0L && ora - ultimoCrollo < CROLLI_VICINI_MS
                ultimoCrollo = ora
                // due volte di fila: niente giro infinito, decide l'utente con «Riprova»
                if (diNuovo) mostraErrore(R.string.guasto_titolo, R.string.guasto_testo) else carica()
            }
            return true   // false farebbe chiudere l'app
        }

        private fun caricoFallito() {
            fallito = true
            mostraErrore(R.string.senza_rete_titolo, R.string.senza_rete_testo)
        }
    }

    private inner class Cromo : WebChromeClient() {

        override fun onShowFileChooser(
            view: WebView, richiamo: ValueCallback<Array<Uri>>, parametri: FileChooserParams,
        ): Boolean {
            sceltaFile?.onReceiveValue(null)
            sceltaFile = richiamo
            try {
                val tipi = SceltaFile.tipi(parametri.acceptTypes)
                val intent = Intent(Intent.ACTION_GET_CONTENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(tipi.singleOrNull() ?: SceltaFile.TUTTO)
                if (tipi.size > 1) intent.putExtra(Intent.EXTRA_MIME_TYPES, tipi.toTypedArray())
                if (parametri.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                apriSelettore.launch(intent)
            } catch (e: Exception) {
                // nessun selettore di file sul telefono: la pagina deve saperlo, o l'input resta bloccato
                Log.w(TAG, "scelta file: " + e.javaClass.simpleName)
                sceltaFile = null
                richiamo.onReceiveValue(null)
            }
            return true
        }

        override fun onJsAlert(view: WebView, url: String?, message: String?, result: JsResult): Boolean =
            dialogo(message, result, conAnnulla = false)

        override fun onJsConfirm(view: WebView, url: String?, message: String?, result: JsResult): Boolean =
            dialogo(message, result, conAnnulla = true)

        override fun onJsPrompt(
            view: WebView, url: String?, message: String?, defaultValue: String?, result: JsPromptResult,
        ): Boolean = dialogo(message, result, conAnnulla = true, predefinito = defaultValue ?: "")

        /** La posizione solo alla nostra origine, chiedendo il permesso di Android al momento. */
        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            val nostra = Indirizzi.stessaOrigine(origin, BuildConfig.URL_APP)
            if (!nostra || haPosizione()) {
                callback.invoke(origin, nostra, false)
                return
            }
            posizioneInAttesa?.let { (o, r) -> r.invoke(o, false, false) }
            posizioneInAttesa = origin to callback
            try {
                chiediPosizione.launch(
                    arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
                )
            } catch (e: Exception) {
                posizioneInAttesa = null
                callback.invoke(origin, false, false)
            }
        }

        override fun onGeolocationPermissionsHidePrompt() {
            posizioneInAttesa = null
        }

        /** Microfono e camera: sempre no. */
        override fun onPermissionRequest(request: PermissionRequest) = request.deny()

        /** La console della pagina non finisce nel log di sistema (potrebbe contenere dati), tranne in debug. */
        override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean = !BuildConfig.DEBUG
    }

    private fun haPosizione(): Boolean =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /**
     * alert, confirm e prompt come finestre native col nome dell'app. Ogni strada chiude l'esito: altrimenti la
     * pagina resterebbe ferma ad aspettare.
     */
    private fun dialogo(testo: String?, esito: JsResult, conAnnulla: Boolean, predefinito: String? = null): Boolean {
        try {
            val campo = predefinito?.let {
                EditText(this).apply {
                    setText(it)
                    setSingleLine()
                    selectAll()
                }
            }
            val finestra = AlertDialog.Builder(this)
                .setTitle(R.string.app_nome)
                .setMessage(testo)
                .setPositiveButton(R.string.ok) { _, _ ->
                    if (campo != null && esito is JsPromptResult) esito.confirm(campo.text.toString()) else esito.confirm()
                }
                .setOnCancelListener { esito.cancel() }
            if (conAnnulla) finestra.setNegativeButton(R.string.annulla) { _, _ -> esito.cancel() }
            if (campo != null) {
                val margine = (20 * resources.displayMetrics.density).toInt()
                finestra.setView(FrameLayout(this).apply {
                    setPadding(margine, 0, margine, 0)
                    addView(campo)
                })
            }
            finestra.show()
        } catch (e: Exception) {
            // la finestra non si può più aprire (Activity in chiusura)
            Log.w(TAG, "dialogo: " + e.javaClass.simpleName)
            esito.cancel()
        }
        return true
    }

    private inline fun sicuro(cosa: String, azione: () -> Unit) {
        try {
            azione()
        } catch (e: Exception) {
            Log.w(TAG, cosa + ": " + e.javaClass.simpleName)
        }
    }

    companion object {
        /** Extra dell'Intent con cui scorciatoie e widget chiedono un'azione al web. */
        const val EXTRA_AZIONE = "azione"
        private val AZIONI = setOf("oggi", "storico")
        private const val NOME_PONTE = "IronHorseNativo"
        private const val TETTO_SPLASH_MS = 4_000L
        private const val ATTESA_INDIETRO_MS = 700L
        private const val CROLLI_VICINI_MS = 10_000L

        /** null = la pagina non ha un gestore (non è l'app, o non è ancora partita). */
        private const val JS_INDIETRO =
            "(function(){try{return typeof window.__ihIndietro==='function'?!!window.__ihIndietro():null}" +
                "catch(e){return false}})()"
    }
}
