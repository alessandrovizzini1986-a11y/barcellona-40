package it.ironhorse.gym.file

import it.ironhorse.gym.ponte.Risposta
import it.ironhorse.gym.ponte.testo
import org.json.JSONObject
import java.util.Base64

/** Un file che la pagina consegna al telefono: nome e tipo già ripuliti, contenuto già decodificato. */
class FileUtente(val nome: String, val mime: String, val byte: ByteArray) {
    companion object {
        const val SENZA_NOME = "ironhorse"
        const val TIPO_QUALSIASI = "application/octet-stream"
        private const val MAX_NOME = 100
        private const val MAX_ESTENSIONE = 10

        // ciò che un nome di file non può contenere sulla memoria condivisa di Android, più i caratteri invisibili
        // (fra cui quelli che rovesciano il verso del testo e fanno sembrare un'estensione un'altra)
        private val VIETATI = Regex("""["*/:<>?\\|\p{Cc}\p{Cf}]""")
        private val SPAZI = Regex("""\s+""")
        private val TIPO = Regex("""[a-z0-9][a-z0-9!#$&^_.+-]*/[a-z0-9][a-z0-9!#$&^_.+-]*""")

        /**
         * Il nome con cui il file finisce sul telefono: solo il nome (mai una cartella), senza caratteri vietati,
         * senza punti o spazi in testa e in coda, lungo al massimo [MAX_NOME] caratteri con l'estensione salva.
         * Un nome che resta vuoto diventa [SENZA_NOME]. Pura.
         */
        fun nomePulito(nome: String): String {
            val pulito = nome.substringAfterLast('/').substringAfterLast('\\')
                .replace(VIETATI, "_").replace(SPAZI, " ").trim(' ', '.', '_')
            if (pulito.length <= MAX_NOME) return pulito.ifEmpty { SENZA_NOME }
            val estensione = pulito.substringAfterLast('.', "").takeIf { it.length in 1..MAX_ESTENSIONE }
            return if (estensione == null) pulito.take(MAX_NOME)
            else pulito.take(MAX_NOME - estensione.length - 1).trimEnd(' ', '.') + "." + estensione
        }

        /** Il tipo MIME senza parametri e in minuscolo; ciò che non ha la forma di un tipo diventa [TIPO_QUALSIASI]. Pura. */
        fun tipoPulito(mime: String): String =
            mime.substringBefore(';').trim().lowercase().takeIf { TIPO.matches(it) } ?: TIPO_QUALSIASI

        /** I byte di un testo base64 (quello di btoa); null se il testo non lo è. Pura. */
        fun decodifica(base64: String): ByteArray? = try {
            Base64.getDecoder().decode(base64)
        } catch (e: IllegalArgumentException) {
            null
        }
    }
}

/**
 * Legge il file di un messaggio {nome, mime, base64} e lo passa ad [azione]; se il messaggio non va risponde subito:
 * "parametri" quando manca un campo o non è un testo, "base64" quando il contenuto non si decodifica.
 */
inline fun conFile(dati: JSONObject, azione: (FileUtente) -> JSONObject): JSONObject {
    val nome = dati.testo("nome") ?: return Risposta.errore("parametri")
    val mime = dati.testo("mime") ?: return Risposta.errore("parametri")
    val base64 = dati.testo("base64") ?: return Risposta.errore("parametri")
    val byte = FileUtente.decodifica(base64) ?: return Risposta.errore("base64")
    return azione(FileUtente(FileUtente.nomePulito(nome), FileUtente.tipoPulito(mime), byte))
}
