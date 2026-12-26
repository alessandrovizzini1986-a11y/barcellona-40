package it.ironhorse.gym

/** Stato che vale per tutto il processo: si legge anche senza Activity (lo userà la sveglia del timer). */
object Processo {
    /** true tra onResume e onPause dell'Activity: l'app è in primo piano e ai segnali di fine timer pensa il web. */
    @Volatile
    var inPrimoPiano = false
}
