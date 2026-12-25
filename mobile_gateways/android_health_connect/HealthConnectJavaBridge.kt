package ai.fittrack.wearablegateway

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.request.AggregateRequest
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
            HealthPermission.getReadPermission(StepsRecord::class),
            HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
            HealthPermission.getReadPermission(ExerciseSessionRecord::class),
            HealthPermission.getReadPermission(DistanceRecord::class)
        )

        private fun classifyDeviceType(device: Device?): String {
            return when (device?.type) {
                Device.TYPE_WATCH -> "watch"
                Device.TYPE_FITNESS_BAND -> "fitness_band"
                Device.TYPE_PHONE -> "phone"
                Device.TYPE_CHEST_STRAP -> "chest_strap"
                Device.TYPE_RING -> "ring"
                Device.TYPE_SCALE -> "scale"
                else -> "unknown"
            }
        }

        private fun classifyOriginApp(packageName: String, device: Device?): String {
            val pkg = packageName.lowercase()
            if (pkg.contains("boat") || pkg.contains("crest") || pkg.contains("cove")) {
                return "boAt Crest"
            }
            if (pkg == "com.google.android.apps.fitness" || pkg.contains("google") && pkg.contains("fit")) {
                return "Google Fit"
            }
            if (device?.type == Device.TYPE_PHONE || pkg.contains("wellbeing") || pkg.contains("miui.steps")) {
                return "Phone Sensor"
            }
            return "Other Application"
        }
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
     * Reads authorized Health Connect records (defaulting to the latest 7 days on initial pull)
     * preserving dataOrigin package name, origin classification, and device metadata.
     */
    fun readAuthorizedRecordsJsonAsync(sinceIso: String?, initialLookbackDays: Long = 7L): CompletableFuture<String> = scope.future {
        val granted = client.permissionController.getGrantedPermissions()
        val end = Instant.now()
        val start = if (sinceIso != null) Instant.parse(sinceIso) else end.minus(initialLookbackDays, ChronoUnit.DAYS)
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
            r.samples.mapIndexed { idx, s ->
                metricJson("heart_rate", "point", s.beatsPerMinute.toDouble(), "bpm", s.time.toString(), null, "${r.metadata.id}_hr_$idx", r)
            }
        }
        collectAll(OxygenSaturationRecord::class) { r ->
            listOf(metricJson("spo2", "point", r.percentage.value, "%", r.time.toString(), null, r.metadata.id, r))
        }
        collectAll(SleepSessionRecord::class) { r ->
            val hrs = ChronoUnit.MINUTES.between(r.startTime, r.endTime) / 60.0
            listOf(metricJson("sleep_session", "interval", hrs, "hours", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r))
        }
        collectAll(StepsRecord::class) { r ->
            listOf(metricJson("steps", "cumulative", r.count.toDouble(), "count", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r))
        }
        collectAll(ActiveCaloriesBurnedRecord::class) { r ->
            listOf(metricJson("active_energy", "cumulative", r.energy.inKilocalories, "kcal", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r))
        }
        collectAll(TotalCaloriesBurnedRecord::class) { r ->
            listOf(metricJson("total_energy", "cumulative", r.energy.inKilocalories, "kcal", r.startTime.toString(), r.endTime.toString(), r.metadata.id, r))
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
        record: Record
    ): JSONObject {
        val originApp = record.metadata.dataOrigin.packageName
        val dev = record.metadata.device
        val devType = classifyDeviceType(dev)
        val originCat = classifyOriginApp(originApp, dev)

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
                put("origin_category", originCat)
                put("device_type", devType)
                if (dev?.manufacturer != null) put("device_manufacturer", dev.manufacturer)
                if (dev?.model != null) put("device_model", dev.model)
            })
        }
    }

    /**
     * Inspects authorized Health Connect records over [lookbackDays] (default 7 days) using
     * pagination AND Health Connect cumulative aggregation, distinguishing phone vs watch/app origins.
     */
    fun auditHealthConnectCapabilitiesAsync(lookbackDays: Long = 7L): CompletableFuture<String> = scope.future {
        val status = getSdkStatus()
        val sdkAvailable = status == HealthConnectClient.SDK_AVAILABLE
        val granted = if (sdkAvailable) client.permissionController.getGrantedPermissions() else emptySet()
        val end = Instant.now()
        val start = end.minus(lookbackDays, ChronoUnit.DAYS)
        val filter = TimeRangeFilter.between(start, end)

        suspend fun <T : Record> inspectRecordType(
            label: String,
            recordTypeName: String,
            unit: String,
            clazz: kotlin.reflect.KClass<T>,
            extractor: (T) -> Pair<Instant, Double?>,
            aggregateTotalFn: (suspend () -> Double?)? = null
        ): JSONObject {
            val perm = HealthPermission.getReadPermission(clazz)
            val isPermGranted = granted.contains(perm)
            var count = 0
            val apps = mutableSetOf<String>()
            val categories = mutableSetOf<String>()
            val devTypes = mutableSetOf<String>()
            var phoneCount = 0
            var watchOrAppCount = 0
            var latestTs: Instant? = null
            var latestVal: Double? = null

            if (isPermGranted) {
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
                        count += 1
                        val pkg = rec.metadata.dataOrigin.packageName
                        val dev = rec.metadata.device
                        val dtype = classifyDeviceType(dev)
                        val cat = classifyOriginApp(pkg, dev)

                        apps.add(pkg)
                        categories.add(cat)
                        devTypes.add(dtype)
                        if (cat == "Phone Sensor" || dtype == "phone") phoneCount += 1 else watchOrAppCount += 1

                        val (ts, value) = extractor(rec)
                        if (latestTs == null || ts.isAfter(latestTs)) {
                            latestTs = ts
                            latestVal = value
                        }
                    }
                    pageToken = res.pageToken
                } while (pageToken != null)
            }

            val aggTotal = if (isPermGranted && aggregateTotalFn != null) {
                try { aggregateTotalFn() } catch (_: Exception) { null }
            } else null

            return JSONObject().apply {
                put("metric", label)
                put("record_type", recordTypeName)
                put("permission_granted", isPermGranted)
                put("record_count", count)
                if (latestVal != null) put("latest_value", latestVal)
                put("latest_unit", unit)
                if (latestTs != null) put("latest_measured_at", latestTs.toString())
                if (aggTotal != null) put("aggregated_total", aggTotal)
                put("source_applications", JSONArray(apps.toList()))
                put("origin_categories", JSONArray(categories.toList()))
                put("device_types", JSONArray(devTypes.toList()))
                put("phone_records_count", phoneCount)
                put("watch_or_app_records_count", watchOrAppCount)
                put("sync_status", if (count > 0) "Synced" else "No Data Available")
            }
        }

        val matrix = JSONArray().apply {
            put(
                inspectRecordType(
                    label = "Heart Rate",
                    recordTypeName = "HeartRateRecord",
                    unit = "bpm",
                    clazz = HeartRateRecord::class,
                    extractor = { r ->
                        val lastSample = r.samples.maxByOrNull { it.time }
                        Pair(lastSample?.time ?: r.endTime, lastSample?.beatsPerMinute?.toDouble())
                    }
                )
            )
            put(
                inspectRecordType(
                    label = "SpO2",
                    recordTypeName = "OxygenSaturationRecord",
                    unit = "%",
                    clazz = OxygenSaturationRecord::class,
                    extractor = { r -> Pair(r.time, r.percentage.value) }
                )
            )
            put(
                inspectRecordType(
                    label = "Sleep",
                    recordTypeName = "SleepSessionRecord",
                    unit = "hours",
                    clazz = SleepSessionRecord::class,
                    extractor = { r ->
                        val hrs = ChronoUnit.MINUTES.between(r.startTime, r.endTime) / 60.0
                        Pair(r.endTime, hrs)
                    }
                )
            )
            put(
                inspectRecordType(
                    label = "Steps",
                    recordTypeName = "StepsRecord",
                    unit = "count",
                    clazz = StepsRecord::class,
                    extractor = { r -> Pair(r.endTime, r.count.toDouble()) },
                    aggregateTotalFn = {
                        val agg = client.aggregate(
                            AggregateRequest(
                                metrics = setOf(StepsRecord.COUNT_TOTAL),
                                timeRangeFilter = filter
                            )
                        )
                        agg[StepsRecord.COUNT_TOTAL]?.toDouble()
                    }
                )
            )
            put(
                inspectRecordType(
                    label = "Active Calories",
                    recordTypeName = "ActiveCaloriesBurnedRecord",
                    unit = "kcal",
                    clazz = ActiveCaloriesBurnedRecord::class,
                    extractor = { r -> Pair(r.endTime, r.energy.inKilocalories) },
                    aggregateTotalFn = {
                        val agg = client.aggregate(
                            AggregateRequest(
                                metrics = setOf(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL),
                                timeRangeFilter = filter
                            )
                        )
                        agg[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories
                    }
                )
            )
            put(
                inspectRecordType(
                    label = "Total Calories",
                    recordTypeName = "TotalCaloriesBurnedRecord",
                    unit = "kcal",
                    clazz = TotalCaloriesBurnedRecord::class,
                    extractor = { r -> Pair(r.endTime, r.energy.inKilocalories) },
                    aggregateTotalFn = {
                        val agg = client.aggregate(
                            AggregateRequest(
                                metrics = setOf(TotalCaloriesBurnedRecord.ENERGY_TOTAL),
                                timeRangeFilter = filter
                            )
                        )
                        agg[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories
                    }
                )
            )
        }

        val sdkLabel = when (status) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "unavailable"
        }

        JSONObject().apply {
            put("sdk_status", sdkLabel)
            put("sdk_available", sdkAvailable)
            put("granted_permissions", JSONArray(granted.toList()))
            put("metrics", matrix)
            put("notes", "Audited live on Android over latest $lookbackDays days with SDK aggregation & dataOrigin tracking.")
        }.toString()
    }
}
