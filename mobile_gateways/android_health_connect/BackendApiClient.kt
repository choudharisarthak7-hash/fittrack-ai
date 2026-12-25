package ai.fittrack.wearablegateway

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

class BackendApiClient(
    private val baseUrl: String = BuildConfig.FITTRACK_API_BASE_URL,
    private val jwtTokenProvider: () -> String?
) {
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    suspend fun uploadHealthBatch(
        deviceId: Int?,
        records: List<CanonicalHealthMetric>,
        cursor: String?,
        syncMode: String = "background"
    ): Result<JSONObject> = withContext(Dispatchers.IO) {
        val token = jwtTokenProvider()
            ?: return@withContext Result.failure(IllegalStateException("Missing FitTrack AI auth token"))

        val recordArray = JSONArray()
        for (rec in records) {
            val item = JSONObject().apply {
                put("metric_type", rec.metricType)
                put("measurement_kind", rec.measurementKind)
                put("value", rec.value ?: JSONObject.NULL)
                put("unit", rec.unit)
                put("measured_at", rec.measuredAtUtc)
                if (rec.endAtUtc != null) put("end_at", rec.endAtUtc)
                put("source", rec.source)
                put("external_record_id", rec.externalRecordId)
                put("metadata", JSONObject(rec.metadata))
            }
            recordArray.put(item)
        }

        val bodyJson = JSONObject().apply {
            if (deviceId != null) put("device_id", deviceId)
            put("source", "health_connect")
            put("sync_mode", syncMode)
            if (cursor != null) put("cursor", cursor)
            put("records", recordArray)
        }

        val request = Request.Builder()
            .url("${baseUrl.trimEnd('/')}/api/v1/wearables/health-data/batch")
            .addHeader("Authorization", "Bearer $token")
            .post(bodyJson.toString().toRequestBody(jsonMedia))
            .build()

        try {
            httpClient.newCall(request).execute().use { resp ->
                val raw = resp.body?.string() ?: "{}"
                if (!resp.isSuccessful) {
                    return@withContext Result.failure(IOException("HTTP ${resp.code}: $raw"))
                }
                Result.success(JSONObject(raw))
            }
        } catch (ex: Exception) {
            Result.failure(ex)
        }
    }
}
