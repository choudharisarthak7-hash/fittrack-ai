import Foundation

final class BackendSyncClient {
    private let baseUrl: URL
    private let tokenProvider: () -> String?
    private let session: URLSession

    struct BatchPayload: Encodable {
        let device_id: Int?
        let source: String
        let sync_mode: String
        let cursor: String?
        let records: [CanonicalHealthMetric]
    }

    init(baseUrl: URL, tokenProvider: @escaping () -> String?, session: URLSession = .shared) {
        self.baseUrl = baseUrl
        self.tokenProvider = tokenProvider
        self.session = session
    }

    func uploadBatch(
        deviceId: Int?,
        records: [CanonicalHealthMetric],
        cursor: String?,
        syncMode: String = "manual",
        completion: @escaping (Result<Void, Error>) -> Void
    ) {
        guard let token = tokenProvider() else {
            completion(.failure(NSError(domain: "FitTrackSync", code: 401, userInfo: [NSLocalizedDescriptionKey: "Missing FitTrack AI JWT token."])))
            return
        }

        let endpoint = baseUrl.appendingPathComponent("api/v1/wearables/health-data/batch")
        var request = URLRequest(url: endpoint)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

        let payload = BatchPayload(
            device_id: deviceId,
            source: "healthkit",
            sync_mode: syncMode,
            cursor: cursor,
            records: records
        )

        do {
            request.httpBody = try JSONEncoder().encode(payload)
        } catch {
            completion(.failure(error))
            return
        }

        session.dataTask(with: request) { _, response, error in
            if let error = error {
                completion(.failure(error))
                return
            }
            if let http = response as? HTTPURLResponse, !(200...299).contains(http.statusCode) {
                completion(.failure(NSError(domain: "FitTrackSync", code: http.statusCode, userInfo: [NSLocalizedDescriptionKey: "Sync HTTP error \(http.statusCode)"])))
                return
            }
            completion(.success(()))
        }.resume()
    }
}
