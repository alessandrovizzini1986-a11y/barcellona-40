package it.ironhorse.gym

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.util.Log

/**
 * Dove arrivano le scorciatoie dell'icona («Oggi», «Storico»). Android apre le scorciatoie statiche svuotando il
 * task di destinazione: puntate dritte su MainActivity butterebbero via la pagina con la seduta in corso. Per questo
 * arrivano qui, in un task a parte (taskAffinity vuota nel manifest); da qui l'azione passa a MainActivity, che se è
 * già aperta la riceve in onNewIntent senza ricaricare niente. Non mostra nulla e si chiude subito.
 */
class Scorciatoia : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        try {
            startActivity(
                Intent(this, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    .putExtra(MainActivity.EXTRA_AZIONE, intent?.getStringExtra(MainActivity.EXTRA_AZIONE))
            )
        } catch (e: Exception) {
            Log.w(TAG, "scorciatoia: " + e.javaClass.simpleName)
        }
        finish()
    }
}
