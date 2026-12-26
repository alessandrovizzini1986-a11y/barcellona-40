package it.ironhorse.gym

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.GeolocationPermissions
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import it.ironhorse.gym.ponte.Ponte
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlertDialog
import java.lang.reflect.Proxy
import java.time.Duration

/** Prova di fumo dell'Activity vera sotto Robolectric: nessuna pagina si carica davvero. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class MainActivityTest {
    private fun avvia(intent: Intent? = null): MainActivity =
        Robolectric.buildActivity(MainActivity::class.java, intent).setup().get()

    private fun MainActivity.ponte() = shadowOf(web).getJavascriptInterface("IronHorseNativo") as Ponte
    private fun MainActivity.cliente() = shadowOf(web).webViewClient
    private fun MainActivity.errore(): View = findViewById(R.id.errore)
    private fun attesa() = shadowOf(Looper.getMainLooper()).idle()

    private fun richiesta(url: String, principale: Boolean = true) = object : WebResourceRequest {
        override fun getUrl(): Uri = Uri.parse(url)
        override fun isForMainFrame() = principale
        override fun isRedirect() = false
        override fun hasGesture() = true
        override fun getMethod() = "GET"
        override fun getRequestHeaders() = emptyMap<String, String>()
    }

    @Test
    fun `si crea senza eccezioni e carica il sito`() {
        val a = avvia()
        val web: WebView = a.web!!
        assertEquals(BuildConfig.URL_APP, shadowOf(web).lastLoadedUrl)
        assertTrue(web.settings.userAgentString.endsWith(" IronHorseApp/" + BuildConfig.VERSION_NAME))
        assertTrue(web.settings.javaScriptEnabled)
        assertTrue(web.settings.domStorageEnabled)
        assertFalse(web.settings.mediaPlaybackRequiresUserGesture)
        assertFalse(web.settings.allowFileAccess)
        assertEquals(100, web.settings.textZoom)
        assertEquals(View.GONE, a.errore().visibility)
        assertTrue(Processo.inPrimoPiano)
    }

    @Test
    fun `primo piano e pausa della WebView cambiano insieme`() {
        // creata e non ancora davanti: la pagina nasce in pausa (nascosta), e a fine timer avviserebbe il guscio
        val controllo = Robolectric.buildActivity(MainActivity::class.java).create()
        val a = controllo.get()
        assertFalse(Processo.inPrimoPiano)
        assertTrue(shadowOf(a.web).wasOnPauseCalled())
        assertFalse(shadowOf(a.web).wasOnResumeCalled())

        controllo.start().resume()
        assertTrue(Processo.inPrimoPiano)
        assertTrue(shadowOf(a.web).wasOnResumeCalled())

        controllo.pause()
        assertFalse(Processo.inPrimoPiano)
        controllo.resume()
        assertTrue(Processo.inPrimoPiano)
    }

    @Test
    fun `la WebView rifatta dopo un crollo parte nello stato dell'Activity`() {
        val controllo = Robolectric.buildActivity(MainActivity::class.java).setup()
        val a = controllo.get()
        // crollo con l'app davanti: quella nuova non è mai stata in pausa, e la pagina torna a pensare lei ai segnali
        val prima = a.web!!
        shadowOf(prima).webViewClient.onRenderProcessGone(prima, morto)
        val seconda = a.web!!
        assertFalse(shadowOf(seconda).wasOnPauseCalled())
        assertTrue(Processo.inPrimoPiano)

        // secondo crollo di fila: resta la schermata con «Riprova». Senza pagina avvisa il guscio, anche con l'app davanti
        shadowOf(seconda).webViewClient.onRenderProcessGone(seconda, morto)
        assertNull(a.web)
        assertFalse(Processo.inPrimoPiano)
        a.findViewById<View>(R.id.riprova).performClick()
        assertTrue(Processo.inPrimoPiano)

        // crollo in background: la pagina torna col rientro, e solo allora l'app è di nuovo in primo piano
        controllo.pause()
        shadowOf(a.web).webViewClient.onRenderProcessGone(a.web!!, morto)
        assertNull(a.web)
        assertFalse(Processo.inPrimoPiano)
        controllo.resume()
        assertFalse(shadowOf(a.web).wasOnPauseCalled())
        assertTrue(Processo.inPrimoPiano)
    }

    @Suppress("DEPRECATION")
    private val morto = object : RenderProcessGoneDetail() {
        override fun didCrash() = true
        override fun rendererPriorityAtExit() = 0
    }

    @Test
    fun `invia con tipo sconosciuto risponde ok false`() {
        val a = avvia()
        // prima che la pagina dell'app parta il ponte non risponde
        assertEquals("origine", JSONObject(a.ponte().invia("""{"tipo":"boh"}""")).getString("errore"))
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        val risposta = JSONObject(a.ponte().invia("""{"tipo":"boh"}"""))
        assertFalse(risposta.getBoolean("ok"))
        assertEquals("tipo-sconosciuto", risposta.getString("errore"))
        assertEquals(1, JSONObject(a.ponte().info()).getInt("v"))
        // una pagina estranea nella WebView spegne il ponte
        a.cliente().doUpdateVisitedHistory(a.web, "https://example.com/", false)
        assertEquals("origine", JSONObject(a.ponte().info()).getString("errore"))
    }

    @Test
    fun `i link fuori dall'app si aprono fuori`() {
        val a = avvia()
        assertFalse(a.cliente().shouldOverrideUrlLoading(a.web, richiesta(BuildConfig.URL_APP + "trainer.html")))
        assertNull(shadowOf(a).nextStartedActivity)

        assertTrue(a.cliente().shouldOverrideUrlLoading(a.web, richiesta("https://github.com/settings/tokens")))
        val fuori = shadowOf(a).nextStartedActivity
        assertEquals(Intent.ACTION_VIEW, fuori.action)
        assertEquals("https://github.com/settings/tokens", fuori.dataString)

        // schemi vietati e riquadri interni: bloccati, senza aprire niente
        assertTrue(a.cliente().shouldOverrideUrlLoading(a.web, richiesta("intent://x#Intent;end")))
        assertTrue(a.cliente().shouldOverrideUrlLoading(a.web, richiesta("https://example.com/", principale = false)))
        assertNull(shadowOf(a).nextStartedActivity)
    }

    @Test
    fun `l'apk dell'aggiornamento non si carica nella WebView - lo scarica il browser`() {
        val a = avvia()
        val apk = BuildConfig.URL_APP + "app/ironhorse.apk"
        // un link della pagina
        assertTrue(a.cliente().shouldOverrideUrlLoading(a.web, richiesta(apk)))
        assertEquals(apk, shadowOf(a).nextStartedActivity.dataString)
        // un download partito lo stesso
        shadowOf(a.web).downloadListener.onDownloadStart(apk, "", "", "application/vnd.android.package-archive", 10)
        assertEquals(apk, shadowOf(a).nextStartedActivity.dataString)
        // il messaggio «apri» dell'avviso di aggiornamento
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        assertEquals("""{"ok":true}""", a.ponte().invia(JSONObject().put("tipo", "apri").put("url", apk).toString()))
        val fuori = shadowOf(a.application).nextStartedActivity
        assertEquals(Intent.ACTION_VIEW, fuori.action)
        assertEquals(apk, fuori.dataString)
        assertEquals("nella WebView resta l'app", BuildConfig.URL_APP, shadowOf(a.web).lastLoadedUrl)
    }

    @Test
    fun `apri manda al browser solo https`() {
        val a = avvia()
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        assertEquals("""{"ok":true}""", a.ponte().invia("""{"tipo":"apri","url":"https://example.com/x"}"""))
        assertEquals("https://example.com/x", shadowOf(a.application).nextStartedActivity.dataString)
    }

    @Test
    fun `schermo acceso e spento`() {
        val a = avvia()
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        val acceso = { a.window.attributes.flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0 }
        assertEquals("""{"ok":true}""", a.ponte().invia("""{"tipo":"schermo","acceso":true}"""))
        attesa()
        assertTrue(acceso())
        a.ponte().invia("""{"tipo":"schermo","acceso":false}""")
        attesa()
        assertFalse(acceso())
        // una pagina che si ricarica non lascia lo schermo acceso per sempre
        a.ponte().invia("""{"tipo":"schermo","acceso":true}""")
        attesa()
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        assertFalse(acceso())
    }

    @Test
    fun `l'azione arriva al web solo dopo pronto`() {
        val controllo = Robolectric
            .buildActivity(MainActivity::class.java, Intent(Intent.ACTION_VIEW).putExtra(MainActivity.EXTRA_AZIONE, "storico"))
            .setup()
        val a = controllo.get()
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        attesa()
        assertNull(shadowOf(a.web).lastEvaluatedJavascript)
        assertEquals("""{"ok":true}""", a.ponte().invia("""{"tipo":"pronto"}"""))
        attesa()
        assertEquals(
            """window.dispatchEvent(new CustomEvent("ironhorse-nativo",{detail:{"tipo":"azione","azione":"storico"}}))""",
            shadowOf(a.web).lastEvaluatedJavascript,
        )
        // a web pronto una scorciatoia nuova arriva subito; un'azione inventata non arriva mai
        controllo.newIntent(Intent().putExtra(MainActivity.EXTRA_AZIONE, "cancella-tutto"))
        attesa()
        assertTrue(shadowOf(a.web).lastEvaluatedJavascript.contains("storico"))
        controllo.newIntent(Intent().putExtra(MainActivity.EXTRA_AZIONE, "oggi"))
        attesa()
        assertTrue(shadowOf(a.web).lastEvaluatedJavascript.contains(""""azione":"oggi""""))
    }

    @Test
    fun `chiedi-notifiche manda l'evento permessi`() {
        val a = avvia()
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        shadowOf(a.application).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        assertEquals("""{"ok":true}""", a.ponte().invia("""{"tipo":"chiedi-notifiche"}"""))
        attesa()
        val js = shadowOf(a.web).lastEvaluatedJavascript
        assertTrue(js, js.contains(""""tipo":"permessi"""") && js.contains(""""notifiche":""") && js.contains(""""svegliaEsatta":"""))
    }

    @Test
    fun `senza rete compare la schermata e sparisce quando la pagina carica`() {
        val a = avvia()
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        // un errore su una risorsa secondaria non conta
        a.cliente().onReceivedHttpError(a.web, richiesta(BuildConfig.URL_APP + "x.png", principale = false), WebResourceResponse("", "", null))
        assertEquals(View.GONE, a.errore().visibility)

        a.cliente().onReceivedHttpError(a.web, richiesta(BuildConfig.URL_APP), WebResourceResponse("", "", null))
        a.cliente().onPageFinished(a.web, BuildConfig.URL_APP)
        assertEquals(View.VISIBLE, a.errore().visibility)
        assertEquals(View.INVISIBLE, a.web!!.visibility)

        a.findViewById<View>(R.id.riprova).performClick()
        assertEquals(BuildConfig.URL_APP, shadowOf(a.web).lastLoadedUrl)
        a.cliente().onPageStarted(a.web, BuildConfig.URL_APP, null)
        a.cliente().onPageFinished(a.web, BuildConfig.URL_APP)
        assertEquals(View.GONE, a.errore().visibility)
        assertEquals(View.VISIBLE, a.web!!.visibility)
    }

    @Test
    fun `il tasto Indietro segue il contratto e non chiude mai l'app`() {
        val a = avvia()
        val web = shadowOf(a.web)
        web.pushEntryToHistory(BuildConfig.URL_APP)                    // due pagine nella cronologia:
        web.pushEntryToHistory(BuildConfig.URL_APP + "trainer.html")   // si può tornare indietro
        fun indietro(risposta: String?) {
            a.onBackPressedDispatcher.onBackPressed()
            assertTrue(web.lastEvaluatedJavascript.contains("__ihIndietro"))
            if (risposta != null) web.lastEvaluatedJavascriptCallback.onReceiveValue(risposta)
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(2))
        }
        indietro("true")            // il web ha chiuso qualcosa: il nativo non fa altro
        indietro("false")           // niente da chiudere: l'app va in background
        indietro(null)              // pagina bloccata che non risponde: in background lo stesso, a tempo scaduto
        assertEquals(0, web.goBackInvocations)
        indietro("null")            // pagina senza gestore (trainer.html): si torna all'app
        assertEquals(1, web.goBackInvocations)
        assertFalse(a.isFinishing)
    }

    @Test
    fun `confirm e alert sono finestre native col nome dell'app`() {
        val a = avvia()
        val cromo = shadowOf(a.web).webChromeClient
        val (si, esitoSi) = esitoJs()
        assertTrue(cromo.onJsConfirm(a.web, BuildConfig.URL_APP, "Chiudere la seduta?", si))
        var finestra = ShadowAlertDialog.getLatestAlertDialog()
        assertEquals("IronHorse", shadowOf(finestra).title)
        assertEquals("Chiudere la seduta?", shadowOf(finestra).message)
        assertEquals("OK", finestra.getButton(AlertDialog.BUTTON_POSITIVE).text)
        assertEquals("Annulla", finestra.getButton(AlertDialog.BUTTON_NEGATIVE).text)
        finestra.getButton(AlertDialog.BUTTON_POSITIVE).performClick()
        attesa()
        assertEquals(true, esitoSi())

        val (no, esitoNo) = esitoJs()
        cromo.onJsConfirm(a.web, BuildConfig.URL_APP, "Chiudere la seduta?", no)
        finestra = ShadowAlertDialog.getLatestAlertDialog()
        finestra.getButton(AlertDialog.BUTTON_NEGATIVE).performClick()
        attesa()
        assertEquals(false, esitoNo())

        // Indietro o un tocco fuori: la pagina riparte comunque
        val (via, esitoVia) = esitoJs()
        cromo.onJsAlert(a.web, BuildConfig.URL_APP, "Fatto", via)
        ShadowAlertDialog.getLatestAlertDialog().cancel()
        attesa()
        assertEquals(false, esitoVia())
    }

    @Test
    fun `il backup json si sceglie tra tutti i file e arriva alla pagina`() {
        val a = avvia()
        val cromo = shadowOf(a.web).webChromeClient
        val parametri = object : WebChromeClient.FileChooserParams() {
            override fun getMode() = MODE_OPEN
            override fun getAcceptTypes() = arrayOf("application/json", ".json")
            override fun isCaptureEnabled() = false
            override fun getTitle(): CharSequence? = null
            override fun getFilenameHint(): String? = null
            override fun createIntent() = Intent()
        }
        var scelti: Array<Uri>? = arrayOf(Uri.EMPTY)
        assertTrue(cromo.onShowFileChooser(a.web, { scelti = it }, parametri))
        val richiesta = shadowOf(a).nextStartedActivityForResult
        assertEquals(Intent.ACTION_GET_CONTENT, richiesta.intent.action)
        assertEquals("*/*", richiesta.intent.type)
        assertTrue(richiesta.intent.hasCategory(Intent.CATEGORY_OPENABLE))
        val file = Uri.parse("content://prova/ironhorse-backup.json")
        shadowOf(a).receiveResult(richiesta.intent, Activity.RESULT_OK, Intent().setData(file))
        assertEquals(listOf(file), scelti?.toList())

        // scelta annullata: la pagina riceve null, altrimenti l'input resterebbe bloccato
        cromo.onShowFileChooser(a.web, { scelti = it }, parametri)
        shadowOf(a).receiveResult(shadowOf(a).nextStartedActivityForResult.intent, Activity.RESULT_CANCELED, null)
        assertNull(scelti)
    }

    @Test
    fun `posizione solo alla nostra origine, microfono e camera mai`() {
        val a = avvia()
        val cromo = shadowOf(a.web).webChromeClient
        val nostra = Uri.parse(BuildConfig.URL_APP).let { it.scheme + "://" + it.authority }
        val esiti = mutableListOf<Pair<String, Boolean>>()
        val richiamo = GeolocationPermissions.Callback { origine, concessa, _ -> esiti += origine to concessa }

        cromo.onGeolocationPermissionsShowPrompt("https://evil.example", richiamo)
        assertEquals(listOf("https://evil.example" to false), esiti)

        // senza il permesso di Android si chiede al momento, e la risposta aspetta l'utente
        cromo.onGeolocationPermissionsShowPrompt(nostra, richiamo)
        assertEquals(1, esiti.size)
        assertTrue(shadowOf(a).lastRequestedPermission.requestedPermissions.contains(Manifest.permission.ACCESS_COARSE_LOCATION))

        shadowOf(a.application).grantPermissions(Manifest.permission.ACCESS_COARSE_LOCATION)
        cromo.onGeolocationPermissionsShowPrompt(nostra, richiamo)
        assertEquals(nostra to true, esiti.last())

        var negata = false
        cromo.onPermissionRequest(object : PermissionRequest() {
            override fun getOrigin(): Uri = Uri.parse(nostra)
            override fun getResources() = arrayOf(RESOURCE_AUDIO_CAPTURE, RESOURCE_VIDEO_CAPTURE)
            override fun grant(resources: Array<String>?) = throw AssertionError("mai concesso")
            override fun deny() { negata = true }
        })
        assertTrue(negata)
    }

    @Test
    fun `un download http si apre fuori, un blob no`() {
        val a = avvia()
        val scarica = shadowOf(a.web).downloadListener
        scarica.onDownloadStart("blob:" + BuildConfig.URL_APP + "1234", "", "", "application/json", 10)
        assertNull(shadowOf(a).nextStartedActivity)
        scarica.onDownloadStart("https://example.com/scheda.pdf", "", "", "application/pdf", 10)
        assertEquals("https://example.com/scheda.pdf", shadowOf(a).nextStartedActivity.dataString)
    }

    @Test
    fun `se il processo della pagina muore la WebView si rifa senza crash`() {
        val controllo = Robolectric.buildActivity(MainActivity::class.java).setup()
        val a = controllo.get()
        val prima = a.web!!
        assertTrue(shadowOf(prima).webViewClient.onRenderProcessGone(prima, morto))
        val seconda = a.web!!
        assertTrue(seconda !== prima)
        assertTrue(shadowOf(prima).wasDestroyCalled())
        assertEquals(BuildConfig.URL_APP, shadowOf(seconda).lastLoadedUrl)

        // due volte di fila: niente giro infinito, schermata con «Riprova»
        assertTrue(shadowOf(seconda).webViewClient.onRenderProcessGone(seconda, morto))
        assertNull(a.web)
        assertEquals(View.VISIBLE, a.errore().visibility)
        a.findViewById<View>(R.id.riprova).performClick()
        val terza = a.web!!
        assertEquals(BuildConfig.URL_APP, shadowOf(terza).lastLoadedUrl)

        // in background non si ricarica: ci pensa il ritorno in primo piano
        controllo.pause()
        assertTrue(shadowOf(terza).webViewClient.onRenderProcessGone(terza, morto))
        assertNull(a.web)
        controllo.resume()
        assertEquals(BuildConfig.URL_APP, shadowOf(a.web).lastLoadedUrl)
    }

    /**
     * Un JsResult vero (il costruttore non è pubblico) e la funzione che dice com'è finito: true confermato,
     * false annullato, null se è rimasto aperto. Robolectric registra cancel() per conto suo.
     */
    private fun esitoJs(): Pair<JsResult, () -> Boolean?> {
        var confermato = false
        val ricevitore = Class.forName("android.webkit.JsResult\$ResultReceiver")
        val ascolto = Proxy.newProxyInstance(ricevitore.classLoader, arrayOf(ricevitore)) { _, _, _ ->
            confermato = true
            null
        }
        val esito = JsResult::class.java.getDeclaredConstructor(ricevitore).newInstance(ascolto)
        return esito to { if (shadowOf(esito).wasCancelled()) false else if (confermato) true else null }
    }
}
