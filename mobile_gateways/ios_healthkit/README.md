# FitTrack AI — Apple HealthKit iOS Companion Gateway

This Swift gateway reads Apple Watch and iPhone **HealthKit** records using `HKAnchoredObjectQuery` and `HKObserverQuery` background delivery, then synchronizes normalized records to the FitTrack AI backend (`/api/v1/wearables/health-data/batch`).

## Why a Native iOS App Is Required
- Browser web apps (React / Safari WebView) cannot access Apple HealthKit APIs due to iOS platform sandboxing.
- An iOS companion target built with Xcode and signed with the **HealthKit Capability** is mandatory for Apple Watch telemetry.

## Setup Steps
1. Create an iOS App target in Xcode and enable **Signing & Capabilities -> HealthKit** (plus Background Delivery).
2. Merge `Info.plist.snippet` keys (`NSHealthShareUsageDescription`, `UIBackgroundModes`) into your app's `Info.plist`.
3. Add `HealthKitManager.swift`, `BackgroundDeliveryManager.swift`, and `BackendSyncClient.swift` to your Xcode target.
4. Register the Apple Watch / iPhone gateway via `POST /api/v1/wearables/devices` with `connection_type: "healthkit"`.
5. Call `BackgroundDeliveryManager.registerBackgroundObservers(deviceId:)` during `didFinishLaunchingWithOptions`.

## Platform Notes
- Apple HealthKit never reveals whether the user denied a *read* permission (it returns empty results for privacy). The UI should inform users how to verify read access in **Settings -> Privacy & Security -> Health**.
- Background delivery frequency is governed by iOS power management and cannot guarantee exact real-time intervals when the screen is locked.
