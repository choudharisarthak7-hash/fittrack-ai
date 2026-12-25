package ai.fittrack.wearablegateway;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.concurrent.TimeUnit;

public class BackendApiClient {

    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");
    private final String baseUrl;
    private final String jwtToken;
    private final OkHttpClient client;

    public BackendApiClient(String baseUrl, String jwtToken) {
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.jwtToken = jwtToken;
        this.client = new OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(30, TimeUnit.SECONDS)
                .build();
    }

    public JSONObject registerSmartwatch(String deviceName, String manufacturer, String model) throws IOException {
        JSONObject payload = new JSONObject();
        try {
            payload.put("device_name", deviceName);
            payload.put("manufacturer", manufacturer);
            payload.put("model", model);
            payload.put("gateway_type", "health_connect");
            payload.put("external_device_id", "hc-" + android.os.Build.MODEL);
            JSONArray metrics = new JSONArray();
            metrics.put("heart_rate");
            metrics.put("spo2");
            metrics.put("sleep_session");
            metrics.put("active_energy");
            metrics.put("total_energy");
            metrics.put("steps");
            payload.put("supported_metrics", metrics);
            payload.put("granted_metrics", metrics);
        } catch (Exception ignored) {
        }

        return postJson("/api/wearables/connect", payload.toString());
    }

    public JSONObject uploadHealthBatch(Integer deviceId, String recordsJsonArray, String cursor, String syncMode) throws IOException {
        JSONObject payload = new JSONObject();
        try {
            if (deviceId != null) payload.put("device_id", deviceId);
            payload.put("source", "health_connect");
            payload.put("sync_mode", syncMode);
            if (cursor != null) payload.put("cursor", cursor);
            payload.put("records", new JSONArray(recordsJsonArray));
        } catch (Exception e) {
            throw new IOException("Failed to serialize batch payload: " + e.getMessage());
        }
        return postJson("/api/wearables/sync", payload.toString());
    }

    public JSONObject uploadHealthConnectAudit(String auditJson) throws IOException {
        return postJson("/api/wearables/health-connect/diagnostic", auditJson);
    }

    private JSONObject postJson(String path, String jsonBody) throws IOException {
        if (jwtToken == null || jwtToken.isEmpty()) {
            throw new IOException("Missing FitTrack AI authentication token.");
        }
        Request request = new Request.Builder()
                .url(baseUrl + path)
                .addHeader("Authorization", "Bearer " + jwtToken)
                .post(RequestBody.create(jsonBody, JSON))
                .build();

        try (Response resp = client.newCall(request).execute()) {
            String raw = resp.body() != null ? resp.body().string() : "{}";
            if (!resp.isSuccessful()) {
                throw new IOException("HTTP " + resp.code() + ": " + raw);
            }
            return new JSONObject(raw);
        } catch (Exception e) {
            if (e instanceof IOException) throw (IOException) e;
            throw new IOException("Invalid JSON response: " + e.getMessage());
        }
    }
}
