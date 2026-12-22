package it.gestionestipendio.telefono

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import it.gestionestipendio.watch.core.ClientRejected
import java.io.IOException
import kotlinx.coroutines.tasks.await

sealed interface Permesso {
    data class Concesso(val token: String) : Permesso

    /** Serve un tocco: va aperta la finestra di Google. */
    data class DaChiedere(val finestra: PendingIntent) : Permesso
}

/** Accesso a Drive con l'account del telefono. Non ci sono password né segreti da conservare. */
interface Accesso {
    suspend fun chiedi(altroAccount: Boolean = false): Permesso
    fun esito(data: Intent?): Permesso
    suspend fun dimentica(token: String)
}

class AccessoGoogle(context: Context) : Accesso {
    private val client = Identity.getAuthorizationClient(context)

    override suspend fun chiedi(altroAccount: Boolean): Permesso = tradotto {
        val request = AuthorizationRequest.builder()
            // Google non ha una versione in sola lettura di questo permesso: qui si fanno solo letture
            .setRequestedScopes(listOf(Scope("https://www.googleapis.com/auth/drive.appdata")))
            .apply { if (altroAccount) setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT) }
            .build()
        client.authorize(request).await().permesso()
    }

    override fun esito(data: Intent?): Permesso = tradotto { client.getAuthorizationResultFromIntent(data).permesso() }

    override suspend fun dimentica(token: String) {
        tradotto { client.clearToken(ClearTokenRequest.builder().setToken(token).build()).await() }
    }

    private fun AuthorizationResult.permesso(): Permesso {
        pendingIntent?.takeIf { hasResolution() }?.let { return Permesso.DaChiedere(it) }
        return Permesso.Concesso(accessToken ?: throw IOException("Google non ha dato l'accesso."))
    }

    private inline fun <T> tradotto(block: () -> T): T = try {
        block()
    } catch (e: ApiException) {
        // 28444: il progetto Google Cloud non conosce questa app o la sua firma
        if (e.statusCode == CommonStatusCodes.DEVELOPER_ERROR || "28444" in e.message.orEmpty()) {
            throw ClientRejected(e.statusCode.toString())
        }
        if (e.statusCode == CommonStatusCodes.CANCELED) throw AccessoAnnullato()
        throw IOException(e)
    }
}

class AccessoAnnullato : Exception()
