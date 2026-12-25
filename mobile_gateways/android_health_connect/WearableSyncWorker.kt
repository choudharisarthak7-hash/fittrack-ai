package ai.fittrack.wearablegateway

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

class WearableSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    companion object {
        const val WORK_NAME = "fittrack_health_connect_sync"
        const val KEY_DEVICE_ID = "registered_device_id"

        fun schedulePeriodicSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<WearableSyncWorker>(30, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request
            )
        }
    }

    override suspend fun doWork(): Result {
        val hcManager = HealthConnectManager(applicationContext)
        if (!hcManager.isAvailable()) {
            return Result.failure()
        }

        val syncResult = hcManager.fetchIncrementalChanges()
        if (syncResult.permissionRevoked) {
            // Stop retrying until user re-grants Health Connect permissions in app UI
            return Result.failure()
        }

        if (syncResult.records.isEmpty()) {
            return Result.success()
        }

        val prefs = applicationContext.getSharedPreferences("fittrack_auth", Context.MODE_PRIVATE)
        val deviceId = inputData.getInt(KEY_DEVICE_ID, -1).takeIf { it > 0 }
        val apiClient = BackendApiClient(
            jwtTokenProvider = { prefs.getString("jwt_token", null) }
        )

        var allOk = true
        for (chunk in syncResult.records.chunked(500)) {
            val upload = apiClient.uploadHealthBatch(
                deviceId = deviceId,
                records = chunk,
                cursor = syncResult.nextCursor,
                syncMode = "background"
            )
            if (upload.isFailure) {
                allOk = false
                break
            }
        }

        return if (allOk) Result.success() else Result.retry()
    }
}
