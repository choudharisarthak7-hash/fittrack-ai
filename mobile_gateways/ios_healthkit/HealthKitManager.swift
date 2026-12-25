import Foundation
import HealthKit

struct CanonicalHealthMetric: Encodable {
    let metric_type: String
    let measurement_kind: String
    let value: Double?
    let unit: String
    let measured_at: String
    let end_at: String?
    let source: String
    let external_record_id: String
    let metadata: [String: String]
}

final class HealthKitManager {
    let healthStore = HKHealthStore()
    private let anchorStoreKeyPrefix = "fittrack_hk_anchor_"
    private let isoFormatter: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        f.timeZone = TimeZone(secondsFromGMT: 0)
        return f
    }()

    var isHealthDataAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
    }

    var readTypes: Set<HKObjectType> {
        var types = Set<HKObjectType>()
        let quantityIds: [HKQuantityTypeIdentifier] = [
            .heartRate,
            .oxygenSaturation,
            .stepCount,
            .activeEnergyBurned,
            .basalEnergyBurned,
            .distanceWalkingRunning,
            .respiratoryRate
        ]
        for id in quantityIds {
            if let t = HKObjectType.quantityType(forIdentifier: id) {
                types.insert(t)
            }
        }
        if let sleep = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) {
            types.insert(sleep)
        }
        types.insert(HKObjectType.workoutType())
        return types
    }

    func requestAuthorization(completion: @escaping (Bool, Error?) -> Void) {
        guard isHealthDataAvailable else {
            completion(false, NSError(domain: "FitTrackHealthKit", code: 1, userInfo: [NSLocalizedDescriptionKey: "HealthKit unavailable on this device."]))
            return
        }
        healthStore.requestAuthorization(toShare: nil, read: readTypes) { success, error in
            completion(success, error)
        }
    }

    func fetchIncrementalMetrics(for sampleType: HKSampleType, completion: @escaping ([CanonicalHealthMetric], String?, Error?) -> Void) {
        let anchor = loadAnchor(for: sampleType.identifier)
        let query = HKAnchoredObjectQuery(
            type: sampleType,
            predicate: nil,
            anchor: anchor,
            limit: 500
        ) { [weak self] _, samples, _, newAnchor, error in
            guard let self = self else { return }
            if let error = error {
                completion([], nil, error)
                return
            }

            let normalized = (samples ?? []).compactMap { self.normalizeSample($0) }
            var anchorToken: String? = nil
            if let newAnchor = newAnchor {
                self.saveAnchor(newAnchor, for: sampleType.identifier)
                anchorToken = try? NSKeyedArchiver.archivedData(withRootObject: newAnchor, requiringSecureCoding: true).base64EncodedString()
            }
            completion(normalized, anchorToken, nil)
        }
        healthStore.execute(query)
    }

    private func normalizeSample(_ sample: HKSample) -> CanonicalHealthMetric? {
        let startIso = isoFormatter.string(from: sample.startDate)
        let endIso = isoFormatter.string(from: sample.endDate)
        let sourceBundle = sample.sourceRevision.source.bundleIdentifier

        if let qSample = sample as? HKQuantitySample {
            let identifier = HKQuantityTypeIdentifier(rawValue: qSample.quantityType.identifier)
            switch identifier {
            case .heartRate:
                let bpm = qSample.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
                return CanonicalHealthMetric(
                    metric_type: "heart_rate",
                    measurement_kind: "point",
                    value: bpm,
                    unit: "bpm",
                    measured_at: startIso,
                    end_at: nil,
                    source: "healthkit",
                    external_record_id: qSample.uuid.uuidString,
                    metadata: ["source_bundle": sourceBundle]
                )
            case .oxygenSaturation:
                // HealthKit stores oxygenSaturation as fraction 0.0 - 1.0
                let pct = qSample.quantity.doubleValue(for: .percent()) * 100.0
                return CanonicalHealthMetric(
                    metric_type: "spo2",
                    measurement_kind: "point",
                    value: pct,
                    unit: "%",
                    measured_at: startIso,
                    end_at: nil,
                    source: "healthkit",
                    external_record_id: qSample.uuid.uuidString,
                    metadata: ["source_bundle": sourceBundle]
                )
            case .stepCount:
                let steps = qSample.quantity.doubleValue(for: .count())
                return CanonicalHealthMetric(
                    metric_type: "steps",
                    measurement_kind: "cumulative",
                    value: steps,
                    unit: "count",
                    measured_at: startIso,
                    end_at: endIso,
                    source: "healthkit",
                    external_record_id: qSample.uuid.uuidString,
                    metadata: ["source_bundle": sourceBundle]
                )
            case .activeEnergyBurned:
                let kcal = qSample.quantity.doubleValue(for: .kilocalorie())
                return CanonicalHealthMetric(
                    metric_type: "active_energy",
                    measurement_kind: "cumulative",
                    value: kcal,
                    unit: "kcal",
                    measured_at: startIso,
                    end_at: endIso,
                    source: "healthkit",
                    external_record_id: qSample.uuid.uuidString,
                    metadata: ["source_bundle": sourceBundle]
                )
            case .basalEnergyBurned:
                // Kept strictly distinct from active_energy
                let kcal = qSample.quantity.doubleValue(for: .kilocalorie())
                return CanonicalHealthMetric(
                    metric_type: "total_energy",
                    measurement_kind: "cumulative",
                    value: kcal,
                    unit: "kcal",
                    measured_at: startIso,
                    end_at: endIso,
                    source: "healthkit",
                    external_record_id: qSample.uuid.uuidString,
                    metadata: ["energy_kind": "basal_resting", "source_bundle": sourceBundle]
                )
            case .distanceWalkingRunning:
                let meters = qSample.quantity.doubleValue(for: .meter())
                return CanonicalHealthMetric(
                    metric_type: "distance",
                    measurement_kind: "cumulative",
                    value: meters,
                    unit: "m",
                    measured_at: startIso,
                    end_at: endIso,
                    source: "healthkit",
                    external_record_id: qSample.uuid.uuidString,
                    metadata: ["source_bundle": sourceBundle]
                )
            case .respiratoryRate:
                let brpm = qSample.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
                return CanonicalHealthMetric(
                    metric_type: "respiratory_rate",
                    measurement_kind: "point",
                    value: brpm,
                    unit: "brpm",
                    measured_at: startIso,
                    end_at: nil,
                    source: "healthkit",
                    external_record_id: qSample.uuid.uuidString,
                    metadata: ["source_bundle": sourceBundle]
                )
            default:
                return nil
            }
        }

        if let cSample = sample as? HKCategorySample,
           cSample.categoryType.identifier == HKCategoryTypeIdentifier.sleepAnalysis.rawValue {
            let minutes = cSample.endDate.timeIntervalSince(cSample.startDate) / 60.0
            let isInBedOrAsleep = cSample.value != HKCategoryValueSleepAnalysis.awake.rawValue
            guard isInBedOrAsleep else { return nil }
            return CanonicalHealthMetric(
                metric_type: "sleep_stage",
                measurement_kind: "interval",
                value: minutes,
                unit: "minutes",
                measured_at: startIso,
                end_at: endIso,
                source: "healthkit",
                external_record_id: cSample.uuid.uuidString,
                metadata: ["hk_sleep_value": String(cSample.value), "source_bundle": sourceBundle]
            )
        }

        if let workout = sample as? HKWorkout {
            let mins = workout.duration / 60.0
            return CanonicalHealthMetric(
                metric_type: "workout",
                measurement_kind: "interval",
                value: mins,
                unit: "minutes",
                measured_at: startIso,
                end_at: endIso,
                source: "healthkit",
                external_record_id: workout.uuid.uuidString,
                metadata: [
                    "activity_type": String(workout.workoutActivityType.rawValue),
                    "source_bundle": sourceBundle
                ]
            )
        }

        return nil
    }

    private func loadAnchor(for key: String) -> HKQueryAnchor? {
        guard let data = UserDefaults.standard.data(forKey: anchorStoreKeyPrefix + key) else {
            return nil
        }
        return try? NSKeyedUnarchiver.unarchivedObject(ofClass: HKQueryAnchor.self, from: data)
    }

    private func saveAnchor(_ anchor: HKQueryAnchor, for key: String) {
        if let data = try? NSKeyedArchiver.archivedData(withRootObject: anchor, requiringSecureCoding: true) {
            UserDefaults.standard.set(data, forKey: anchorStoreKeyPrefix + key)
        }
    }
}
