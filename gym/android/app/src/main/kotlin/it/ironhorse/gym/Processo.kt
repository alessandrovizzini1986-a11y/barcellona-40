package it.ironhorse.gym

/** Stato che vale per tutto il processo: si legge anche senza Activity (lo legge la sveglia del timer). */
object Processo {
    /**
     * true quando l'Activity è fra onResume e onPause e la pagina dell'app è viva (ha detto «pronto» e si vede):
     * ai segnali di fine timer pensa il web. false in ogni altro caso, anche mentre la pagina carica e a processo
     * appena nato per una sveglia: avvisa il guscio.
     * Lo scrive solo MainActivity.allineaPrimoPiano(), insieme allo stato della WebView.
     */
    @Volatile
    var inPrimoPiano = false
}
