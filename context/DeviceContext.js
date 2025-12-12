import React, { createContext, useState, useContext, useEffect } from 'react';
import { Platform, Alert, PermissionsAndroid } from 'react-native';
import { BleManager } from 'react-native-ble-plx';
import { useAuth } from './AuthContext';
import { doc, setDoc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';

// Create the BLE manager
const bleManager = new BleManager();

// Create context
const DeviceContext = createContext({
  deviceId: null,
  isRegistered: false,
  isScanning: false,
  discoveredDevices: [],
  registerDevice: (id, deviceName) => Promise.resolve(),
  startScan: () => {},
  stopScan: () => {},
  checkDeviceRegistration: () => Promise.resolve(false),
});

export const DeviceProvider = ({ children }) => {
  const { user } = useAuth();
  const [deviceId, setDeviceId] = useState(null);
  const [isRegistered, setIsRegistered] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [discoveredDevices, setDiscoveredDevices] = useState([]);

  // Check if device is already registered when user logs in
  useEffect(() => {
    if (user) {
      checkDeviceRegistration();
    }
  }, [user]);

  // Request permissions for BLE
  const requestPermissions = async () => {
    if (Platform.OS === 'android') {
      const grantedStatus = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        {
          title: 'Location Permission',
          message: 'Bluetooth requires location permission',
          buttonNeutral: 'Ask Me Later',
          buttonNegative: 'Cancel',
          buttonPositive: 'OK',
        }
      );
      
      // For Android 12+, also request Bluetooth scan permission
      if (Platform.Version >= 31) {
        const scanStatus = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          {
            title: 'Bluetooth Scan Permission',
            message: 'App needs Bluetooth scan permission',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        
        const connectStatus = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          {
            title: 'Bluetooth Connect Permission',
            message: 'App needs Bluetooth connect permission',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        
        return (
          grantedStatus === PermissionsAndroid.RESULTS.GRANTED &&
          scanStatus === PermissionsAndroid.RESULTS.GRANTED &&
          connectStatus === PermissionsAndroid.RESULTS.GRANTED
        );
      }
      
      return grantedStatus === PermissionsAndroid.RESULTS.GRANTED;
    }
    
    return true; // iOS handles permissions differently
  };

  // Start scanning for BLE devices
  const startScan = async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) {
      Alert.alert('Permission Denied', 'BLE scanning requires location permissions');
      return;
    }

    // Clear previous results
    setDiscoveredDevices([]);
    setIsScanning(true);

    // Start scanning
    bleManager.startDeviceScan(null, null, (error, device) => {
      if (error) {
        console.error('BLE scan error:', error);
        stopScan();
        return;
      }

      if (device) {
        // Add device to list if not already there
        setDiscoveredDevices(prevDevices => {
          const exists = prevDevices.some(d => d.id === device.id);
          if (!exists) {
            return [...prevDevices, {
              id: device.id,
              name: device.name || 'Unknown Device',
              rssi: device.rssi
            }];
          }
          return prevDevices;
        });
      }
    });

    // Stop scan after 10 seconds
    setTimeout(() => {
      stopScan();
    }, 10000);
  };

  // Stop scanning
  const stopScan = () => {
    bleManager.stopDeviceScan();
    setIsScanning(false);
  };

  // Register device in Firestore
  const registerDevice = async (selectedDeviceId, deviceName) => {
    if (!user) {
      Alert.alert('Error', 'You must be logged in to register a device');
      return;
    }

    try {
      // Create device document in Firestore
      const deviceRef = doc(db, 'devices', user.uid);
      await setDoc(deviceRef, {
        userId: user.uid,
        deviceId: selectedDeviceId,
        deviceName: deviceName,
        registeredAt: new Date(),
        lastUpdated: new Date()
      });

      // Update local state
      setDeviceId(selectedDeviceId);
      setIsRegistered(true);
      
      Alert.alert('Success', 'Device registered successfully');
      return true;
    } catch (error) {
      console.error('Error registering device:', error);
      Alert.alert('Error', 'Failed to register device');
      return false;
    }
  };

  // Check if user has already registered a device
  const checkDeviceRegistration = async () => {
    if (!user) return false;

    try {
      const deviceRef = doc(db, 'devices', user.uid);
      const deviceDoc = await getDoc(deviceRef);

      if (deviceDoc.exists()) {
        const deviceData = deviceDoc.data();
        setDeviceId(deviceData.deviceId);
        setIsRegistered(true);
        return true;
      } else {
        setDeviceId(null);
        setIsRegistered(false);
        return false;
      }
    } catch (error) {
      console.error('Error checking device registration:', error);
      return false;
    }
  };

  return (
    <DeviceContext.Provider value={{
      deviceId,
      isRegistered,
      isScanning,
      discoveredDevices,
      registerDevice,
      startScan,
      stopScan,
      checkDeviceRegistration,
    }}>
      {children}
    </DeviceContext.Provider>
  );
};

export const useDevice = () => useContext(DeviceContext);
