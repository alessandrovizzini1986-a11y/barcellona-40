package it.ironhorse.gym

/** I tipi da chiedere al selettore di file di Android per un `<input type="file" accept="…">`. Funzione pura. */
object SceltaFile {
    const val TUTTO = "*/*"

    /**
     * Dai valori di `accept` ai tipi MIME del selettore. Torna [TUTTO] da solo quando non si può restringere:
     * accept vuoto, un'estensione (il selettore filtra solo per tipo), oppure JSON, perché molti gestori di file
     * marcano i .json come application/octet-stream e un filtro li renderebbe non selezionabili.
     */
    fun tipi(accetta: Array<String>?): List<String> {
        val chiesti = (accetta ?: emptyArray())
            .flatMap { it.split(',') }.map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        val soloTipi = chiesti.all { Regex("""[a-z0-9.+*-]+/[a-z0-9.+*-]+""").matches(it) }
        if (chiesti.isEmpty() || !soloTipi || chiesti.any { "json" in it }) return listOf(TUTTO)
        return chiesti.distinct()
    }
}
