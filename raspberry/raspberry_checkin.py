#!/usr/bin/env python3
# raspberry_checkin.py - Script to run on a Raspberry Pi that scans for BLE devices
# and records attendance in Firebase when registered devices are detected

import time
import json
import os
import logging
from datetime import datetime
import firebase_admin
from firebase_admin import credentials, firestore
from bluepy.btle import Scanner, DefaultDelegate

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler("/var/log/ble_attendance.log"),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger("BLEAttendance")

# Firebase configuration
FIREBASE_CONFIG = {
    # Fill in your Firebase config details
    "apiKey": "AIzaSyC26XiWrBEE2_5IWI7-CtNoxEro19_YwU8",
    "authDomain": "reactaccess-b345d.firebaseapp.com",
    "databaseURL": "https://reactaccess-b345d-default-rtdb.europe-west1.firebasedatabase.app",
    "projectId": "reactaccess-b345d",
    "storageBucket": "reactaccess-b345d.firebaseestorage.app",
    "messagingSenderId": "408593539020",
    "appId": "1:408593539020:web:00d442e88a11e526284769",
    "measurementId": "G-CYGQ0ET4R7"
}

# Constants
SCAN_INTERVAL = 5  # seconds between each scan
RSSI_THRESHOLD = -70  # minimum signal strength to consider device as "present"
LOCATION_NAME = "Main Office"  # location identifier for this Raspberry Pi
CHECK_IN_COOLDOWN = 300  # seconds (5 minutes) - minimum time before allowing another check-in
CHECK_OUT_AFTER = 900  # seconds (15 minutes) - time after which to automatically check out

# BLE Scanner Delegate
class ScanDelegate(DefaultDelegate):
    def __init__(self):
        DefaultDelegate.__init__(self)
        
    def handleDiscovery(self, dev, isNewDev, isNewData):
        if isNewDev:
            logger.debug(f"Discovered device: {dev.addr} (RSSI: {dev.rssi})")
        elif isNewData:
            logger.debug(f"Received new data from: {dev.addr}")

# Store for the last check in times to prevent duplicate check-ins
last_check_ins = {}  # device_id -> timestamp

# To store registered devices from Firebase
registered_devices = {}  # device_id -> {user_id, device_name, etc.}

# Initialize Firebase
def initialize_firebase():
    try:
        # Use default application credentials or service account
        cred = credentials.Certificate("service-account.json")
        firebase_admin.initialize_app(cred)
        db = firestore.client()
        logger.info("Firebase initialized successfully")
        return db
    except Exception as e:
        logger.error(f"Firebase initialization error: {e}")
        return None

# Fetch all registered devices from Firebase
def fetch_registered_devices(db):
    try:
        devices_collection = db.collection('devices')
        devices = devices_collection.stream()
        
        result = {}
        for device in devices:
            device_data = device.to_dict()
            # Store using device_id as the key for fast lookups during scanning
            if 'deviceId' in device_data:
                result[device_data['deviceId']] = {
                    'userId': device_data.get('userId'),
                    'deviceName': device_data.get('deviceName'),
                    'registeredAt': device_data.get('registeredAt')
                }
        
        logger.info(f"Fetched {len(result)} registered devices")
        return result
    except Exception as e:
        logger.error(f"Error fetching registered devices: {e}")
        return {}

# Record attendance in Firebase
def record_attendance(db, user_id, device_id, device_name, event_type="check-in"):
    try:
        attendance_ref = db.collection('attendance').document()
        attendance_ref.set({
            'userId': user_id,
            'deviceId': device_id, 
            'deviceName': device_name,
            'timestamp': firestore.SERVER_TIMESTAMP,
            'type': event_type,
            'location': LOCATION_NAME,
            'method': 'bluetooth-auto'
        })
        logger.info(f"Recorded {event_type} for user {user_id} with device {device_id}")
        return True
    except Exception as e:
        logger.error(f"Error recording attendance: {e}")
        return False

# Process scanned devices and record attendance if needed
def process_scanned_devices(db, devices):
    current_time = time.time()
    
    for addr, device_data in devices.items():
        # Normalize the address format (some systems return MAC in different formats)
        normalized_addr = addr.replace("-", ":").upper()
        rssi = device_data.get('rssi', -100)
        
        # Check if this is a registered device
        if normalized_addr in registered_devices:
            user_data = registered_devices[normalized_addr]
            user_id = user_data.get('userId')
            device_name = user_data.get('deviceName', 'Unknown Device')
            
            # Check signal strength to determine proximity
            if rssi >= RSSI_THRESHOLD:
                # Check if we should record a check-in
                last_time = last_check_ins.get(normalized_addr, 0)
                if current_time - last_time > CHECK_IN_COOLDOWN:
                    # Record check-in
                    success = record_attendance(db, user_id, normalized_addr, device_name, "check-in")
                    if success:
                        last_check_ins[normalized_addr] = current_time
            else:
                # Device is out of range, could trigger a check-out if needed
                # This is an optional feature - only register check-out if they've been away for a while
                last_time = last_check_ins.get(normalized_addr, 0)
                if last_time > 0 and current_time - last_time > CHECK_OUT_AFTER:
                    success = record_attendance(db, user_id, normalized_addr, device_name, "check-out")
                    if success:
                        # Reset last check-in time
                        last_check_ins[normalized_addr] = 0

# Main scanning function
def scan_for_devices():
    try:
        scanner = Scanner().withDelegate(ScanDelegate())
        devices = scanner.scan(4.0)  # scan for 4 seconds
        
        result = {}
        for dev in devices:
            result[dev.addr] = {
                'name': dev.getValueText(9) or "Unknown", # Complete Local Name
                'rssi': dev.rssi,
                'connectable': dev.connectable
            }
        
        return result
    except Exception as e:
        logger.error(f"Scanning error: {e}")
        return {}

# Main function
def main():
    logger.info("Starting BLE Attendance System")
    
    # Initialize Firebase
    db = initialize_firebase()
    if not db:
        logger.error("Failed to initialize Firebase. Exiting.")
        return
    
    # Main loop
    try:
        while True:
            # Refresh registered devices periodically
            global registered_devices
            registered_devices = fetch_registered_devices(db)
            
            # Scan for devices
            logger.info("Starting BLE scan...")
            scanned_devices = scan_for_devices()
            logger.info(f"Found {len(scanned_devices)} devices")
            
            # Process found devices
            process_scanned_devices(db, scanned_devices)
            
            # Wait before next scan
            time.sleep(SCAN_INTERVAL)
            
    except KeyboardInterrupt:
        logger.info("BLE Attendance System stopped by user")
    except Exception as e:
        logger.error(f"Unexpected error: {e}")

if __name__ == "__main__":
    main()
