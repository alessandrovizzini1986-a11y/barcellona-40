package it.ironhorse.gym.file

import androidx.core.content.FileProvider
import it.ironhorse.gym.R

/**
 * Il FileProvider dell'app (manifest, `${applicationId}.file`): mostra solo cache/condivisi. È una sottoclasse vuota
 * perché la documentazione di FileProvider lo chiede: usata direttamente, la classe di androidx «is not reliable and
 * will causes crashes on some devices».
 */
class FileCondivisi : FileProvider(R.xml.percorsi_file)
