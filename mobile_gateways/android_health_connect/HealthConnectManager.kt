package ai.fittrack.wearablegateway

import android.content.Context
import android.content.SharedPreferences
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.changes.UpsertionChange
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.OxygenSaturationRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.ChangesTokenRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import java.time.temporal.ChronoUnit

data class CanonicalHealthMetric(
    val metricType: String,
    val measurementKind: String,
    val value: Double?,
    val unit: String,
    val measuredAtUtc: String,
    val endAtUtc: String? = null,
    val source: String = "health_connect",
    val externalRecordId: String,
    val metadata: Map<String, Any> = emptyMap()
)

data class IncrementalSyncResult(
    val records: List<CanonicalHealthMetric>,
    val nextCursor: String?,
    val permissionRevoked: Boolean = false
)

class HealthConnectManager(private val context: Context) {

    private val client: HealthConnectClient by lazy { HealthConnectClient.getOrCreate(context) }
    private val prefs: SharedPreferences =
        context.getSharedPreferences("fittrack_hc_prefs", Context.MODE_PRIVATE)

    companion object {
        private const val KEY_CHANGES_TOKEN = "hc_changes_token"

        val REQUIRED_PERMISSIONS: Set<String> = setOf(
            HealthPermission.getReadPermission(HeartRateRecord::class),
            HealthPermission.getReadPermission(OxygenSaturationRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(SleepSessionRecord::class),
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            HealthPermission.getReadPermission(DistanceRecord::class)
        )

        val RECORD_TYPES = setOf(
            HeartRateRecord::class,
            OxygenSaturationRecord::class,
            StepsRecord::class,
            ActiveCaloriesBurnedRecord::class,
            TotalCaloriesBurnedRecord::class,
            SleepSessionRecord::class,
            ExerciseSessionRecord::class,
            DistanceRecord::class
        )
    }

    fun isAvailable(): Boolean {
        return HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    }

    suspend fun hasAllPermissions(): Boolean {
        val granted = client.permissionController.getGrantedPermissions()
        return granted.containsAll(REQUIRED_PERMISSIONS)
    }

    suspend fun fetchIncrementalChanges(): IncrementalSyncResult {
        val granted = client.permissionController.getGrantedPermissions()
        if (granted.isEmpty()) {
            return IncrementalSyncResult(emptyList(), null, permissionRevoked = true)
        }

        var token = prefs.getString(KEY_CHANGES_TOKEN, null)
        if (token == null) {
            // Initial bootstrap: read the last 7 days with pagination, then issue a changes token
            val end = Instant.now()
            val start = end.minus(7, ChronoUnit.DAYS)
            val initialMetrics = readHistoricalWindow(start, end, granted)
            token = client.getChangesToken(ChangesTokenRequest(recordTypes = RECORD_TYPES))
            prefs.edit().putString(KEY_CHANGES_TOKEN, token).apply()
            return IncrementalSyncResult(initialMetrics, token, permissionRevoked = false)
        }

        val collected = mutableListOf<CanonicalHealthMetric>()
        var nextToken: String = token
        do {
            val response = client.getChanges(nextToken)
            if (response.changesTokenExpired) {
                prefs.edit().remove(KEY_CHANGES_TOKEN).apply()
                return fetchIncrementalChanges()
            }
            for (change in response.changes) {
                if (change is UpsertionChange) {
                    collected.addAll(normalizeRecord(change.record))
                }
            }
            nextToken = response.nextChangesToken
        } while (response.hasMore)

        prefs.edit().putString(KEY_CHANGES_TOKEN, nextToken).apply()
        return IncrementalSyncResult(collected, nextToken, permissionRevoked = false)
    }

    private suspend fun readHistoricalWindow(
        start: Instant,
        end: Instant,
        granted: Set<String>
    ): List<CanonicalHealthMetric> {
        val output = mutableListOf<CanonicalHealthMetric>()
        val filter = TimeRangeFilter.between(start, end)

        suspend fun <T : Record> readAllPages(recordClass: kotlin.reflect.KClass<T>) {
            if (!granted.contains(HealthPermission.getReadPermission(recordClass))) return
            var pageToken: String? = null
            do {
                val res = client.readRecords(
                    ReadRecordsRequest(
                        recordType = recordClass,
                        timeRangeFilter = filter,
                        pageToken = pageToken
                    )
                )
                res.records.forEach { output.addAll(normalizeRecord(it)) }
                pageToken = res.pageToken
            } while (pageToken != null)
        }

        readAllPages(HeartRateRecord::class)
        readAllPages(OxygenSaturationRecord::class)
        readAllPages(StepsRecord::class)
        readAllPages(ActiveCaloriesBurnedRecord::class)
        readAllPages(TotalCaloriesBurnedRecord::class)
        readAllPages(SleepSessionRecord::class)
        readAllPages(ExerciseSessionRecord::class)
        readAllPages(DistanceRecord::class)
        return output
    }

    private fun normalizeRecord(record: Record): List<CanonicalHealthMetric> {
        val dataOrigin = record.metadata.dataOrigin.packageName
        val baseId = record.metadata.id
        return when (record) {
            is HeartRateRecord -> record.samples.mapIndexed { idx, sample ->
                CanonicalHealthMetric(
                    metricType = "heart_rate",
                    measurementKind = "point",
                    value = sample.beatsPerMinute.toDouble(),
                    unit = "bpm",
                    measuredAtUtc = sample.time.toString(),
                    externalRecordId = "${baseId}_hr_$idx",
                    metadata = mapOf("origin_package" to dataOrigin)
                )
            }
            is OxygenSaturationRecord -> listOf(
                CanonicalHealthMetric(
                    metricType = "spo2",
                    measurementKind = "point",
                    value = record.percentage.value,
                    unit = "%",
                    measuredAtUtc = record.time.toString(),
                    externalRecordId = baseId,
                    metadata = mapOf("origin_package" to dataOrigin)
                )
            )
            is StepsRecord -> listOf(
                CanonicalHealthMetric(
                    metricType = "steps",
                    measurementKind = "cumulative",
                    value = record.count.toDouble(),
                    unit = "count",
                    measuredAtUtc = record.startTime.toString(),
                    endAtUtc = record.endTime.toString(),
                    externalRecordId = baseId,
                    metadata = mapOf("origin_package" to dataOrigin)
                )
            )
            is ActiveCaloriesBurnedRecord -> listOf(
                CanonicalHealthMetric(
                    metricType = "active_energy",
                    measurementKind = "cumulative",
                    value = record.energy.inKilocalories,
                    unit = "kcal",
                    measuredAtUtc = record.startTime.toString(),
                    endAtUtc = record.endTime.toString(),
                    externalRecordId = baseId,
                    metadata = mapOf("origin_package" to dataOrigin)
                )
            )
            is TotalCaloriesBurnedRecord -> listOf(
                CanonicalHealthMetric(
                    metricType = "total_energy",
                    measurementKind = "cumulative",
                    value = record.energy.inKilocalories,
                    unit = "kcal",
                    measuredAtUtc = record.startTime.toString(),
                    endAtUtc = record.endTime.toString(),
                    externalRecordId = baseId,
                    metadata = mapOf("origin_package" to dataOrigin)
                )
            )
            is SleepSessionRecord -> {
                val hours = ChronoUnit.MINUTES.between(record.startTime, record.endTime) / 60.0
                val session = CanonicalHealthMetric(
                    metricType = "sleep_session",
                    measurementKind = "interval",
                    value = hours,
                    unit = "hours",
                    measuredAtUtc = record.startTime.toString(),
                    endAtUtc = record.endTime.toString(),
                    externalRecordId = baseId,
                    metadata = mapOf("origin_package" to dataOrigin)
                )
                val stages = record.stages.mapIndexed { idx, st ->
                    val mins = ChronoUnit.MINUTES.between(st.startTime, st.endTime).toDouble()
                    CanonicalHealthMetric(
                        metricType = "sleep_stage",
                        measurementKind = "interval",
                        value = mins,
                        unit = "minutes",
                        measuredAtUtc = st.startTime.toString(),
                        endAtUtc = st.endTime.toString(),
                        externalRecordId = "${baseId}_stage_$idx",
                        metadata = mapOf("stage_code" to st.stage, "origin_package" to dataOrigin)
                    )
                }
                listOf(session) + stages
            }
            is DistanceRecord -> listOf(
                CanonicalHealthMetric(
                    metricType = "distance",
                    measurementKind = "cumulative",
                    value = record.distance.inMeters,
                    unit = "m",
                    measuredAtUtc = record.startTime.toString(),
                    endAtUtc = record.endTime.toString(),
                    externalRecordId = baseId,
                    metadata = mapOf("origin_package" to dataOrigin)
                )
            )
            is ExerciseSessionRecord -> {
                val mins = ChronoUnit.MINUTES.between(record.startTime, record.endTime).toDouble()
                listOf(
                    CanonicalHealthMetric(
                        metricType = "workout",
                        measurementKind = "interval",
                        value = mins,
                        unit = "minutes",
                        measuredAtUtc = record.startTime.toString(),
                        endAtUtc = record.endTime.toString(),
                        externalRecordId = baseId,
                        metadata = mapOf(
                            "exercise_type" to record.exerciseType,
                            "title" to (record.title ?: ""),
                            "origin_package" to dataOrigin
                        )
                    )
                )
            }
            else -> emptyList()
        }
    }
}
