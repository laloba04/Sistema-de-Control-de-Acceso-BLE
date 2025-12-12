# BLE-Based Automatic Attendance System

## Overview

This system allows automatic detection of employee presence and attendance registration using Bluetooth Low Energy (BLE) technology. The project consists of two main components:

1. **React Native Mobile App**: 
   - Employees register their Bluetooth devices
   - Provides attendance history
   - Includes admin tools for monitoring

2. **Raspberry Pi Detection System**:
   - Continuously scans for registered BLE devices
   - Automatically records check-ins when employees are nearby
   - Sends attendance data to Firebase

## How It Works

1. **Device Registration**:
   - Each employee registers their personal BLE device (mobile phone or tag)
   - The device's UUID or MAC address is stored in Firebase

2. **Automatic Check-in**:
   - Raspberry Pi continuously scans for BLE devices
   - When a registered device is detected with sufficient signal strength, it logs a check-in
   - Signal strength (RSSI) is used to determine proximity

3. **Data Storage**:
   - All attendance records are stored in Firebase
   - Records include timestamp, location, and method of check-in

## Technical Implementation

### Mobile App Components

1. **DeviceContext (React Context)**:
   - Manages BLE device state
   - Provides scanning functionality
   - Handles device registration

2. **Device Registration Screen**:
   - Allows users to scan for nearby BLE devices
   - Register selected device for automatic attendance

3. **Check-in Simulator**:
   - Testing tool for administrators
   - Simulates what the Raspberry Pi does

### Raspberry Pi Components

1. **Python Script**:
   - Uses bluepy for BLE scanning
   - Firebase admin SDK for data access
   - Runs as a system service

2. **Data Processing**:
   - Filters devices by signal strength
   - Prevents duplicate check-ins with cooldown periods

## Firebase Database Structure

```
/devices
  /{userId}
    - userId
    - deviceId (BLE device identifier)
    - deviceName
    - registeredAt
    - lastUpdated

/attendance
  /{auto-id}
    - userId
    - deviceId
    - timestamp
    - type (check-in/check-out)
    - location
    - method
    - rssi (signal strength)
```

## Security & Privacy Considerations

- BLE scanning only detects registered devices
- User consent required for device registration
- No personal data transmitted over BLE

## Requirements

- React Native with `react-native-ble-plx`
- Raspberry Pi with Bluetooth module
- Firebase account with Firestore
- Python 3.7+ with bluepy library
