# FitTrack AI — Android Health Connect Companion Gateway (Java + XML + Minimal Kotlin Bridge)

## Why Kotlin `HealthConnectJavaBridge.kt` Accompanies Java & XML
Android Jetpack's official **Health Connect Client** (`androidx.health.connect:connect-client`) exposes its data methods (`readRecords`, `getChanges`, `PermissionController.getGrantedPermissions`) solely as **Kotlin `suspend` functions** without a built-in Java callback or `Future` interface.
Therefore:
- **`HealthConnectJavaBridge.kt`** wraps those `suspend` Health Connect calls via `kotlinx-coroutines-jdk8` (`future { ... }`) returning standard Java **`CompletableFuture`** objects.
- **`MainActivity.java`**, **`BackendApiClient.java`**, **`WearableSyncWorker.java`**, and **`res/layout/activity_main.xml`** keep all UI, permission workflows, scheduling, and REST communication in **Java & XML**.

## boAt Storm Call 3 (`STORMCALL3_E995`) -> Health Connect / Google Fit Data Flow
1. Pair `STORMCALL3_E995` inside **boAt Crest** on Android.
2. In **boAt Crest**, connect third-party sharing to **Health Connect / Google Fit**.
3. Open Android **Settings -> Apps -> Health Connect -> App permissions**:
   - Confirm **boAt Crest** has **Write** permission for Steps, Heart Rate, Sleep, Calories, Distance, Exercise.
   - Open FitTrack AI Gateway (`MainActivity`) and grant **Read** permissions individually.
4. *(Google Fit caveat)* Google Fit REST APIs are deprecated for new integrations; Google Fit itself reads/writes through Health Connect on Android. Not every vendor field exported by boAt Crest is guaranteed across every OS version—FitTrack AI reads only metrics genuinely present in Health Connect.

## Supported Health Connect Data Types Read
- `HeartRateRecord` -> `heart_rate` (`bpm`)
- `OxygenSaturationRecord` -> `spo2` (`%`)
- `SleepSessionRecord` -> `sleep_session` (`hours`)
- `TotalCaloriesBurnedRecord` -> `total_energy` (`kcal`)
- `ActiveCaloriesBurnedRecord` -> `active_energy` (`kcal`)
- `StepsRecord` -> `steps` (`count`)
- `ExerciseSessionRecord` -> `workout` (`minutes`)
- `DistanceRecord` -> `distance` (`m`)
