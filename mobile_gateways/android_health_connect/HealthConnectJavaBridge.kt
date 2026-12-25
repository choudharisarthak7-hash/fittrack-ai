package ai.fittrack.wearablegateway

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.future.future
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.concurrent.CompletableFuture

/**
 * Minimal Kotlin bridge required ONLY because Android Jetpack's official
 * androidx.health.connect:connect-client SDK exposes Kotlin `suspend` functions
 * without a native Java callback or Future API.
 * All UI, scheduling, networking, and XML layouts remain in Java & XML.
 */
class HealthConnectJavaBridge(private val context: Context) {

    private val client: HealthConnectClient by lazy { HealthConnectClient.getOrCreate(context) }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        @JvmField
        val ALL_READ_PERMISSIONS: Set<String> = setOf(
            HealthPermission.getReadPermission(HeartRateRecord::class),
            HealthPermission.getReadPermission(OxygenSaturationRecord::class),
            HealthPermission.getReadPermission(SleepSessionRecord::class),
            HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            HealthPermission.getReadPermission(DistanceRecord::class)
        )
    }

    fun getSdkStatus(): Int = HealthConnectClient.getSdkStatus(context)

    fun getGrantedPermissionsAsync(): CompletableFuture<Set<String>> = scope.future {
        client.permissionController.getGrantedPermissions()
    }

    fun revokeAllPermissionsAsync(): CompletableFuture<Void?> = scope.future {
        client.permissionController.revokeAllPermissions()
        null
    }

    /**
     * Reads authorized Health Connect records from [sinceIso] to now and returns normalized JSON array.
     * Unchecked/ungranted permissions are skipped safely without crashing or faking readings.
     */
    fun readAuthorizedRecordsJsonAsync(sinceIso: String?): CompletableFuture<String> = scope.future {
        val granted = client.permissionController.getGrantedPermissions()
        val end = Instant.now()
        val start = if (sinceIso != null) Instant.parse(sinceIso) else end.minus(7, ChronoUnit.DAYS)
        val filter = TimeRangeFilter.between(start, end)
        val array = JSONArray()

        suspend fun <T : Record> collectAll(
            clazz: kotlin.reflect.KClass<T>,
            mapper: (T) -> List<JSONObject>
        ) {
            if (!granted.contains(HealthPermission.getReadPermission(clazz))) return
            var pageToken: String? = null
            do {
                val res = client.readRecords(
                    ReadRecordsRequest(
                        recordType = clazz,
                        timeRangeFilter = filter,
                        pageToken = pageToken
                    )
                )
                for (rec in res.records) {
                    mapper(rec).forEach { array.put(it) }
                }
                pageToken = res.pageToken
            } while (pageToken != null)
        }

        collectAll(HeartRateRecord::class) { r ->
            val origin = r.metadata.dataOrigin.packageName
            r.samples.mapIndexed { idx, s ->
                metricJson("heart_rate", "point", s.beatsPerMinute.toDouble(), "bpm", s.time.toString(), null, "${r.metadata.id}_hr_$idx", origin)
            }
        }
        collectAll(OxygenSaturationRecord::class) { r ->
            listOf(metricJson("spo2", "point", r.percentage.value, "%", r.time.toString(), null, r.metadata.id, r.metadata.dataOrigin.packageName))
        }
        collectAll(StepsRecord::class) { r ->
            listOf(metricJson("steps", "cumulative", r.count.toDouble(), "count", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r.metadata.dataOrigin.packageName))
        }
        collectAll(ActiveCaloriesBurnedRecord::class) { r ->
            listOf(metricJson("active_energy", "cumulative", r.energy.inKilocalories, "kcal", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r.metadata.dataOrigin.packageName))
        }
        collectAll(TotalCaloriesBurnedRecord::class) { r ->
            listOf(metricJson("total_energy", "cumulative", r.energy.inKilocalories, "kcal", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r.metadata.dataOrigin.packageName))
        }
        collectAll(SleepSessionRecord::class) { r ->
            val hrs = ChronoUnit.MINUTES.between(r.startTime, r.endTime) / 60.0
            listOf(metricJson("sleep_session", "interval", hrs, "hours", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r.metadata.dataOrigin.packageName))
        }
        collectAll(ExerciseSessionRecord::class) { r ->
            val mins = ChronoUnit.MINUTES.between(r.startTime, r.endTime).toDouble()
            listOf(metricJson("workout", "interval", mins, "minutes", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r.metadata.dataOrigin.packageName))
        }
        collectAll(DistanceRecord::class) { r ->
            listOf(metricJson("distance", "cumulative", r.distance.inMeters, "m", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r.metadata.dataOrigin.packageName))
        }

        array.toString()
    }

    private fun metricJson(
        metricType: String,
        kind: String,
        value: Double,
        unit: String,
        measuredAt: String,
        endAt: String?,
        extId: String,
        originApp: String
    ): JSONObject {
        return JSONObject().apply {
            put("metric_type", metricType)
            put("measurement_kind", kind)
            put("value", value)
            put("unit", unit)
            put("measured_at", measuredAt)
            if (endAt != null) put("end_at", endAt)
            put("source", "health_connect")
            put("external_record_id", extId)
            put("metadata", JSONObject().apply {
                put("origin_package", originApp)
            })
        }
    }
}
