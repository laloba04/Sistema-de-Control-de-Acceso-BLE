# Raspberry Pi BLE Attendance System

This folder contains the Python script that runs on a Raspberry Pi to automatically detect employees via Bluetooth Low Energy (BLE) and register their attendance in Firebase.

## System Requirements

- Raspberry Pi 3 or 4 (with built-in Bluetooth)
- Raspbian OS (Bullseye or newer recommended)
- Python 3.7+
- Internet connection for Firebase access

## Installation

1. Install required system packages:

```bash
sudo apt update
sudo apt install python3-pip libglib2.0-dev
```

2. Install required Python packages:

```bash
pip3 install -r requirements.txt
```

3. Create a Firebase service account:
   - Go to Firebase Console > Project Settings > Service accounts
   - Generate new private key
   - Save the JSON file as `service-account.json` in this directory

## Configuration

Edit the `raspberry_checkin.py` script to adjust the following settings:

- `SCAN_INTERVAL`: Time between scans (in seconds)
- `RSSI_THRESHOLD`: Signal strength threshold to consider an employee as present
- `LOCATION_NAME`: Name of this location (useful if you have multiple check-in points)
- `CHECK_IN_COOLDOWN`: Minimum time before recording another check-in for the same employee
- `CHECK_OUT_AFTER`: Time after which to automatically check an employee out if their device isn't detected

## Running the Script

Start the script manually:

```bash
sudo python3 raspberry_checkin.py
```

## Setup as a Service

To run the script as a system service that starts automatically:

1. Create a service file:

```bash
sudo nano /etc/systemd/system/ble-attendance.service
```

2. Add the following content:

```
[Unit]
Description=BLE Attendance System
After=network.target bluetooth.target

[Service]
ExecStart=/usr/bin/python3 /path/to/raspberry_checkin.py
WorkingDirectory=/path/to/directory
StandardOutput=inherit
StandardError=inherit
Restart=always
User=root

[Install]
WantedBy=multi-user.target
```

3. Replace `/path/to/` with the actual path to the script.

4. Enable and start the service:

```bash
sudo systemctl enable ble-attendance
sudo systemctl start ble-attendance
```

5. Check the service status:

```bash
sudo systemctl status ble-attendance
```

## Troubleshooting

- **Cannot access Bluetooth**: Make sure the script runs as root or with appropriate permissions
- **No devices detected**: Check the Bluetooth adapter is working with `hciconfig`
- **Connection issues with Firebase**: Verify internet connectivity and service account permissions

## Logs

Logs are stored in `/var/log/ble_attendance.log` and also output to the console.
