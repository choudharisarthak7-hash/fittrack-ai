package ai.fittrack.wearablegateway;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.health.connect.client.HealthConnectClient;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import org.json.JSONArray;

import java.time.Instant;
import java.util.Set;
import java.util.concurrent.TimeUnit;

public class WearableSyncWorker extends Worker {

    public static final String WORK_NAME = "fittrack_hc_periodic_sync";

    public WearableSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    public static void schedule(Context context) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .setRequiresBatteryNotLow(true)
                .build();

        PeriodicWorkRequest work = new PeriodicWorkRequest.Builder(WearableSyncWorker.class, 30, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build();

        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                work
        );
    }

    @NonNull
    @Override
    public Result doWork() {
        HealthConnectJavaBridge bridge = new HealthConnectJavaBridge(getApplicationContext());
        if (bridge.getSdkStatus() != HealthConnectClient.SDK_AVAILABLE) {
            return Result.failure();
        }

        try {
            Set<String> granted = bridge.getGrantedPermissionsAsync().get();
            if (granted.isEmpty()) {
                return Result.failure();
            }

            SharedPreferences prefs = getApplicationContext().getSharedPreferences("fittrack_prefs", Context.MODE_PRIVATE);
            String token = prefs.getString("jwt_token", null);
            String lastSyncIso = prefs.getString("last_sync_iso", null);
            int deviceId = prefs.getInt("device_id", -1);

            if (token == null || token.isEmpty()) {
                return Result.failure();
            }

            String recordsJson = bridge.readAuthorizedRecordsJsonAsync(lastSyncIso).get();
            JSONArray array = new JSONArray(recordsJson);
            if (array.length() == 0) {
                return Result.success();
            }

            String nowIso = Instant.now().toString();
            BackendApiClient api = new BackendApiClient(BuildConfig.FITTRACK_API_BASE_URL, token);
            api.uploadHealthBatch(deviceId > 0 ? deviceId : null, recordsJson, nowIso, "background");

            prefs.edit().putString("last_sync_iso", nowIso).apply();
            return Result.success();
        } catch (Exception ex) {
            return Result.retry();
        }
    }
}
