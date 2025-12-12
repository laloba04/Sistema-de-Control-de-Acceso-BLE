// filepath: /home/diego/Escritorio/my-firebase-expo-app/context/AccessContext.js
import React, { createContext, useState, useContext, useEffect } from 'react';
import { Alert } from 'react-native';
import { AuthContext } from './AuthContext';
import { 
  updateUserMacAddress,
  checkMacAddressExists, 
  getLastAccessLog,
  getUserAccessLogs,
  getAccessLogsByDate,
  subscribeToUserAccessLogs,
  getUserProfile
} from '../firebase/firestore';
import {
  getDeviceMacAddress,
  getDeviceName,
  setManualMacAddress,
  setDeviceNameInStorage,
  getCompleteDeviceInfo,
  isValidMacFormat,
  hasManualMacAddress,
  generateRandomMacForTesting,
  checkBluetoothAvailability,
  clearDeviceInfo
} from '../utils/DeviceUtils';

export const AccessContext = createContext();

export const AccessProvider = ({ children }) => {
  const { user } = useContext(AuthContext);
  const [userMacAddress, setUserMacAddress] = useState(null);
  const [deviceName, setDeviceName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [accessLogs, setAccessLogs] = useState([]);
  const [lastAccessStatus, setLastAccessStatus] = useState(null);
  const [recentAccessLogs, setRecentAccessLogs] = useState([]);
  const [deviceInfo, setDeviceInfo] = useState(null);
  const [bluetoothAvailable, setBluetoothAvailable] = useState(null);

  // Validate MAC address format
  const isValidMacAddress = (mac) => {
    return isValidMacFormat(mac);
  };

  // Generate a random MAC address for testing
  const generateRandomMac = () => {
    const mac = generateRandomMacForTesting();
    return mac;
  };

  // Check Bluetooth availability
  const checkBluetooth = async () => {
    const bleStatus = await checkBluetoothAvailability();
    setBluetoothAvailable(bleStatus.available);
    return bleStatus;
  };

  // Register or update user's MAC address
  const registerMacAddress = async (macAddress, deviceName) => {
    setIsLoading(true);
    try {
      // Validate format
      if (!isValidMacAddress(macAddress)) {
        Alert.alert("Invalid Format", "Please enter a valid MAC address (XX:XX:XX:XX:XX:XX)");
        setIsLoading(false);
        return false;
      }

      // Check if MAC is already registered to another user
      const macExists = await checkMacAddressExists(macAddress);
      if (macExists && macExists !== user.uid) {
        Alert.alert("MAC Address in Use", 
          "This MAC address is already registered by another user.");
        setIsLoading(false);
        return false;
      }

      // Store MAC locally using DeviceUtils
      const storedSuccessfully = await setManualMacAddress(macAddress);
      if (!storedSuccessfully) {
        console.warn("Error storing MAC address locally");
      }
      
      // Store device name locally
      await setDeviceNameInStorage(deviceName);
      
      // Update MAC in Firebase database
      await updateUserMacAddress(user.uid, macAddress, deviceName);
      
      // Update complete device info
      const updatedDeviceInfo = await getCompleteDeviceInfo();
      setDeviceInfo(updatedDeviceInfo);
      
      // Update local state
      setUserMacAddress(macAddress);
      setDeviceName(deviceName);
      
      Alert.alert("Success", "Your device has been registered successfully!");
      setIsLoading(false);
      return true;
    } catch (error) {
      console.error("Error registering MAC address:", error);
      Alert.alert("Error", "Failed to register your device. Please try again.");
      setIsLoading(false);
      return false;
    }
  };

  // Reset device information
  const resetDeviceInfo = async () => {
    try {
      setIsLoading(true);
      await clearDeviceInfo();
      
      // Update the state
      const updatedDeviceInfo = await getCompleteDeviceInfo();
      setDeviceInfo(updatedDeviceInfo);
      setUserMacAddress(updatedDeviceInfo.macAddress);
      setDeviceName(updatedDeviceInfo.deviceName);
      
      Alert.alert("Success", "Device information has been reset.");
      setIsLoading(false);
      return true;
    } catch (error) {
      console.error("Error resetting device info:", error);
      Alert.alert("Error", "Failed to reset device information.");
      setIsLoading(false);
      return false;
    }
  };

  // Get user's current access status and recent logs
  const fetchAccessStatus = async () => {
    if (!user) return;
    
    try {
      const status = await getLastAccessLog(user.uid);
      setLastAccessStatus(status);
    } catch (error) {
      console.error("Error fetching access status:", error);
    }
  };

  // Get access logs for a specific date range
  const fetchAccessLogs = async (date = null, limit = 50) => {
    setIsLoading(true);
    try {
      let logs;
      if (date) {
        logs = await getAccessLogsByDate(date, user.uid);
      } else {
        logs = await getUserAccessLogs(user.uid, limit);
      }
      setAccessLogs(logs);
      setIsLoading(false);
      return logs;
    } catch (error) {
      console.error("Error fetching access logs:", error);
      setIsLoading(false);
      return [];
    }
  };

  // Subscribe to real-time access log updates
  useEffect(() => {
    let unsubscribe = () => {};
    
    if (user) {
      unsubscribe = subscribeToUserAccessLogs(user.uid, (status) => {
        if (status) {
          setLastAccessStatus(status);
        }
      });
    }
    
    return () => unsubscribe();
  }, [user]);

  // Check Bluetooth availability on initial load
  useEffect(() => {
    checkBluetooth();
  }, []);

  // Load user's device information when user changes
  useEffect(() => {
    const loadUserDeviceData = async () => {
      if (!user) {
        setUserMacAddress(null);
        setDeviceName('');
        setDeviceInfo(null);
        return;
      }
      
      try {
        setIsLoading(true);
        
        // First try to get device info from local storage
        const deviceInfo = await getCompleteDeviceInfo();
        setDeviceInfo(deviceInfo);
        
        // Get MAC address from local storage or generate one
        const localMac = await getDeviceMacAddress();
        const localDeviceName = deviceInfo.deviceName;
        
        // Check if user has MAC address in their profile
        const userProfile = await getUserProfile(user.uid);
        
        if (userProfile?.macAddress) {
          // User has a MAC in their profile, use that
          setUserMacAddress(userProfile.macAddress);
          setDeviceName(userProfile.deviceName || localDeviceName);
          
          // If the stored MAC is different from profile, update local storage
          if (localMac !== userProfile.macAddress) {
            await setManualMacAddress(userProfile.macAddress);
          }
        } else {
          // User doesn't have a MAC address in profile, use local one
          setUserMacAddress(localMac);
          setDeviceName(localDeviceName);
          
          // If we have a valid local MAC, update Firebase
          if (localMac && isValidMacAddress(localMac)) {
            // Only update if we have a non-empty device name
            if (localDeviceName) {
              await updateUserMacAddress(user.uid, localMac, localDeviceName);
            }
          }
        }
        
        // Fetch recent access logs
        const logs = await getUserAccessLogs(user.uid, 10);
        setRecentAccessLogs(logs);
        
        // Fetch current access status
        await fetchAccessStatus();
        
        setIsLoading(false);
      } catch (error) {
        console.error("Error loading user device data:", error);
        setIsLoading(false);
      }
    };
    
    loadUserDeviceData();
  }, [user]);

  return (
    <AccessContext.Provider
      value={{
        userMacAddress,
        deviceName,
        deviceInfo,
        isLoading,
        accessLogs,
        lastAccessStatus,
        recentAccessLogs,
        bluetoothAvailable,
        registerMacAddress,
        fetchAccessLogs,
        fetchAccessStatus,
        isValidMacAddress,
        generateRandomMac,
        resetDeviceInfo,
        checkBluetooth
      }}
    >
      {children}
    </AccessContext.Provider>
  );
};

export default AccessContext;