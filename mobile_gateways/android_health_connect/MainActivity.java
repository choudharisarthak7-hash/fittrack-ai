package ai.fittrack.wearablegateway;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.widget.Button;
import android.widget.TextView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.appcompat.app.AppCompatActivity;
import androidx.health.connect.client.HealthConnectClient;
import androidx.health.connect.client.PermissionController;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends AppCompatActivity {

    private HealthConnectJavaBridge hcBridge;
    private TextView txtStatus;
    private TextView txtLastSync;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private final ActivityResultLauncher<Set<String>> permissionLauncher =
            registerForActivityResult(PermissionController.createRequestPermissionResultContract(), granted -> {
                refreshPermissionState();
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        hcBridge = new HealthConnectJavaBridge(this);
        txtStatus = findViewById(R.id.txtStatus);
        txtLastSync = findViewById(R.id.txtLastSync);

        Button btnPermissions = findViewById(R.id.btnRequestPermissions);
        Button btnValidateAudit = findViewById(R.id.btnValidateAudit);
        Button btnSyncNow = findViewById(R.id.btnSyncNow);
        Button btnDisconnect = findViewById(R.id.btnDisconnect);

        checkHealthConnectAvailability();
        refreshPermissionState();

        btnPermissions.setOnClickListener(v ->
                permissionLauncher.launch(HealthConnectJavaBridge.ALL_READ_PERMISSIONS)
        );

        btnValidateAudit.setOnClickListener(v -> runCapabilityAudit());

        btnSyncNow.setOnClickListener(v -> runManualSync());

        btnDisconnect.setOnClickListener(v -> {
            hcBridge.revokeAllPermissionsAsync().thenRun(() ->
                    runOnUiThread(() -> txtStatus.setText("Status: Permissions revoked & disconnected"))
            );
        });
    }

    private void checkHealthConnectAvailability() {
        int sdkStatus = hcBridge.getSdkStatus();
        if (sdkStatus == HealthConnectClient.SDK_UNAVAILABLE) {
            txtStatus.setText("Status: Health Connect unavailable on this Android device.");
        } else if (sdkStatus == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
            txtStatus.setText("Status: Health Connect requires installation or update via Play Store.");
        }
    }

    private void refreshPermissionState() {
        hcBridge.getGrantedPermissionsAsync().thenAccept(granted -> runOnUiThread(() -> {
            if (granted.isEmpty()) {
                txtStatus.setText("Status: Permission Required (grant read access in Health Connect)");
            } else {
                txtStatus.setText("Status: Authorized (" + granted.size() + " metric permissions granted)");
                WearableSyncWorker.schedule(this);
            }
        }));
    }

    private void runCapabilityAudit() {
        txtStatus.setText("Status: Auditing Health Connect (7 days) & source origins...");
        executor.execute(() -> {
            try {
                SharedPreferences prefs = getSharedPreferences("fittrack_prefs", Context.MODE_PRIVATE);
                String token = prefs.getString("jwt_token", "");
                String auditJson = hcBridge.auditHealthConnectCapabilitiesAsync(7L).get();

                JSONObject auditObj = new JSONObject(auditJson);
                JSONArray matrix = auditObj.optJSONArray("metrics");
                StringBuilder summary = new StringBuilder("Health Connect Audit (Latest 7 Days):\n");
                if (matrix != null) {
                    for (int i = 0; i < matrix.length(); i++) {
                        JSONObject row = matrix.getJSONObject(i);
                        int count = row.optInt("record_count", 0);
                        String metric = row.optString("metric");
                        String categories = row.optJSONArray("origin_categories").toString();
                        int phoneCnt = row.optInt("phone_records_count", 0);
                        summary.append("• ").append(metric).append(": ")
                                .append(count > 0 ? "Available" : "Not Available")
                                .append(" (").append(count).append(") ").append(categories);
                        if (phoneCnt > 0) {
                            summary.append(" [Phone: ").append(phoneCnt).append("]");
                        }
                        summary.append("\n");
                    }
                }

                if (token != null && !token.isEmpty()) {
                    BackendApiClient api = new BackendApiClient(BuildConfig.FITTRACK_API_BASE_URL, token);
                    api.uploadHealthConnectAudit(auditJson);
                    summary.append("\nUploaded genuine audit snapshot to FitTrack AI.");
                }

                final String output = summary.toString();
                runOnUiThread(() -> txtStatus.setText(output));
            } catch (Exception ex) {
                runOnUiThread(() -> txtStatus.setText("Audit Failed: " + ex.getMessage()));
            }
        });
    }

    private void runManualSync() {
        txtStatus.setText("Status: Synchronizing Health Connect records...");
        executor.execute(() -> {
            try {
                SharedPreferences prefs = getSharedPreferences("fittrack_prefs", Context.MODE_PRIVATE);
                String token = prefs.getString("jwt_token", "");
                String lastIso = prefs.getString("last_sync_iso", null);
                int deviceId = prefs.getInt("device_id", -1);

                String recordsJson = hcBridge.readAuthorizedRecordsJsonAsync(lastIso).get();
                JSONArray arr = new JSONArray(recordsJson);
                if (arr.length() == 0) {
                    runOnUiThread(() -> txtStatus.setText("Status: Connected (No new Health Connect data since last sync)"));
                    return;
                }

                BackendApiClient api = new BackendApiClient(BuildConfig.FITTRACK_API_BASE_URL, token);
                if (deviceId <= 0) {
                    JSONObject dev = api.registerSmartwatch("boAt Storm Call 3 (STORMCALL3_E995)", "boAt", "Storm Call 3");
                    deviceId = dev.optInt("id", -1);
                    prefs.edit().putInt("device_id", deviceId).apply();
                }

                String nowIso = Instant.now().toString();
                JSONObject syncRes = api.uploadHealthBatch(deviceId > 0 ? deviceId : null, recordsJson, nowIso, "manual");
                prefs.edit().putString("last_sync_iso", nowIso).apply();

                int stored = syncRes.optInt("records_stored", 0);
                runOnUiThread(() -> {
                    txtStatus.setText("Status: Connected (" + stored + " records synced)");
                    txtLastSync.setText("Last synced: " + nowIso);
                });
            } catch (Exception ex) {
                runOnUiThread(() -> txtStatus.setText("Status: Sync Failed - " + ex.getMessage()));
            }
        });
    }
}
