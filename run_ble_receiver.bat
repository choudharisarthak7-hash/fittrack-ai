@echo off
title FitTrack AI - Windows BLE GATT Receiver
cd /d "%~dp0backend"
echo Starting FitTrack AI Windows BLE GATT Health Data Receiver...
echo (No Wi-Fi, internet, or React dev server required.)
python -m app.services.ble_gatt_server
pause
