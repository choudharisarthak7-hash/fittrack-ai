import Foundation
import HealthKit

final class BackgroundDeliveryManager {
    private let healthKitManager: HealthKitManager
    private let syncClient: BackendSyncClient

    init(healthKitManager: HealthKitManager, syncClient: BackendSyncClient) {
        self.healthKitManager = healthKitManager
        self.syncClient = syncClient
    }

    /// Call from AppDelegate `application(_:didFinishLaunchingWithOptions:)`.
    func registerBackgroundObservers(deviceId: Int?) {
        for objType in healthKitManager.readTypes {
            guard let sampleType = objType as? HKSampleType else { continue }

            let observer = HKObserverQuery(sampleType: sampleType, predicate: nil) { [weak self] _, completionHandler, error in
                guard let self = self else {
                    completionHandler()
                    return
                }
                if error != nil {
                    completionHandler()
                    return
                }
                self.healthKitManager.fetchIncrementalMetrics(for: sampleType) { metrics, cursor, fetchErr in
                    guard fetchErr == nil, !metrics.isEmpty else {
                        completionHandler()
                        return
                    }
                    self.syncClient.uploadBatch(
                        deviceId: deviceId,
                        records: metrics,
                        cursor: cursor,
                        syncMode: "background"
                    ) { _ in
                        // Always call HealthKit's completion handler promptly
                        completionHandler()
                    }
                }
            }

            healthKitManager.healthStore.execute(observer)
            healthKitManager.healthStore.enableBackgroundDelivery(for: sampleType, frequency: .hourly) { _, _ in }
        }
    }
}
