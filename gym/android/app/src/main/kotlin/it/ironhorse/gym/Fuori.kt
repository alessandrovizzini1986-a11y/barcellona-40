package it.ironhorse.gym

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.net.toUri

const val TAG = "IronHorse"

/** Apre un indirizzo fuori dall'app (browser, posta, telefono). false se sul telefono non c'è niente che lo apra. */
fun apriFuori(contesto: Context, url: String): Boolean = try {
    contesto.startActivity(
        Intent(Intent.ACTION_VIEW, url.toUri())
            .addCategory(Intent.CATEGORY_BROWSABLE)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
    true
} catch (e: Exception) {
    // ActivityNotFoundException se manca l'app, SecurityException su qualche telefono: niente indirizzo nel log
    Log.w(TAG, "apriFuori: " + e.javaClass.simpleName)
    false
}
