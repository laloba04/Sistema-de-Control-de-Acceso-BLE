import React, { useState, useEffect, useContext } from 'react';
import { StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, Alert, Platform } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '@/context/AuthContext';
import { useDevice } from '@/context/DeviceContext';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useThemeColor } from '@/hooks/useThemeColor';
import { FontAwesome } from '@expo/vector-icons';

// Define device type for TypeScript
interface BleDevice {
  id: string;
  name: string | null;
  rssi: number;
}

export default function DeviceRegistrationScreen() {
  const { user } = useAuth();
  const { 
    deviceId, 
    isRegistered, 
    isScanning, 
    discoveredDevices, 
    registerDevice, 
    startScan, 
    stopScan,
    checkDeviceRegistration
  } = useDevice();
  
  const [selectedDevice, setSelectedDevice] = useState<BleDevice | null>(null);
  const [loading, setLoading] = useState(true);
  const tintColor = useThemeColor({ light: '#2f95dc', dark: '#fff' }, 'tint');
  
  // Check if device is already registered
  useEffect(() => {
    const checkRegistration = async () => {
      await checkDeviceRegistration();
      setLoading(false);
    };
    
    checkRegistration();
  }, []);

  const handleStartScan = () => {
    startScan();
  };

  const handleStopScan = () => {
    stopScan();
  };

  const handleSelectDevice = (device: BleDevice) => {
    setSelectedDevice(device);
  };

  const handleRegisterDevice = async () => {
    if (!selectedDevice) {
      Alert.alert('Error', 'Please select a device first');
      return;
    }

    try {
      const result = await registerDevice(selectedDevice.id, selectedDevice.name || 'Unknown Device');
      // Registration successful if no error is thrown
      await checkDeviceRegistration();
    } catch (error) {
      console.error('Error registering device:', error);
      Alert.alert('Error', 'Failed to register device');
    }
  };

  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Device Registration', headerLargeTitle: true }} />

      {isRegistered ? (
        <ThemedView style={styles.registeredContainer}>
          <FontAwesome name="check-circle" size={60} color="#4CAF50" style={styles.icon} />
          <ThemedText style={styles.registeredTitle}>Device Registered</ThemedText>
          <ThemedText style={styles.registeredDescription}>
            Your device has been successfully registered for automatic attendance tracking.
          </ThemedText>
          <ThemedView style={styles.deviceInfoCard}>
            <ThemedText style={styles.deviceInfoLabel}>Device ID:</ThemedText>
            <ThemedText style={styles.deviceInfoValue}>{deviceId}</ThemedText>
          </ThemedView>
          <TouchableOpacity 
            style={styles.unregisterButton}
            onPress={() => Alert.alert(
              'Unregister Device',
              'Are you sure you want to unregister this device?',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Unregister', style: 'destructive', onPress: () => {} }
              ]
            )}
          >
            <ThemedText style={styles.unregisterButtonText}>Unregister Device</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      ) : (
        <ThemedView style={styles.mainContainer}>
          <ThemedText style={styles.instructionText}>
            Register your Bluetooth device for automatic attendance tracking.
            Your device will be used to automatically check you in when you're near the office.
          </ThemedText>
          
          <ThemedView style={styles.actionsContainer}>
            <TouchableOpacity 
              style={[styles.scanButton, isScanning && styles.stopButton]} 
              onPress={isScanning ? handleStopScan : handleStartScan}
              disabled={loading}
            >
              <ThemedText style={styles.buttonText}>
                {isScanning ? 'Stop Scan' : 'Start Scan'}
              </ThemedText>
            </TouchableOpacity>
          </ThemedView>

          <ThemedView style={styles.devicesContainer}>
            <ThemedText style={styles.sectionTitle}>
              {isScanning ? 'Scanning for devices...' : 'Available Devices'}
            </ThemedText>
            
            {isScanning && (
              <ActivityIndicator size="small" color="#007BFF" style={styles.scanningIndicator} />
            )}
            
            <ScrollView style={styles.devicesList}>
              {discoveredDevices.length > 0 ? (
                discoveredDevices.map((device: BleDevice, index: number) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.deviceItem,
                      selectedDevice?.id === device.id && styles.deviceItemSelected
                    ]}
                    onPress={() => handleSelectDevice(device)}
                  >
                    <FontAwesome 
                      name="bluetooth-b" 
                      size={16} 
                      color={selectedDevice?.id === device.id ? "#fff" : "#007BFF"} 
                      style={styles.deviceIcon}
                    />
                    <ThemedView style={styles.deviceDetails}>
                      <ThemedText style={[
                        styles.deviceName,
                        selectedDevice?.id === device.id && styles.deviceNameSelected
                      ]}>
                        {device.name || 'Unknown Device'}
                      </ThemedText>
                      <ThemedText style={[
                        styles.deviceId,
                        selectedDevice?.id === device.id && styles.deviceIdSelected
                      ]}>
                        ID: {device.id}
                      </ThemedText>
                      <ThemedText style={[
                        styles.deviceSignal,
                        selectedDevice?.id === device.id && styles.deviceSignalSelected
                      ]}>
                        Signal: {device.rssi} dBm
                      </ThemedText>
                    </ThemedView>
                  </TouchableOpacity>
                ))
              ) : (
                <ThemedView style={styles.noDevicesContainer}>
                  <ThemedText style={styles.noDevicesText}>
                    {isScanning ? 'Searching for devices...' : 'No devices found. Try scanning again.'}
                  </ThemedText>
                </ThemedView>
              )}
            </ScrollView>
            
            <TouchableOpacity 
              style={[
                styles.registerButton, 
                !selectedDevice && styles.registerButtonDisabled
              ]}
              onPress={handleRegisterDevice}
              disabled={!selectedDevice}
            >
              <ThemedText style={styles.registerButtonText}>
                Register Selected Device
              </ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </ThemedView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainContainer: {
    flex: 1,
  },
  instructionText: {
    fontSize: 16,
    marginBottom: 20,
    lineHeight: 22,
  },
  actionsContainer: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  scanButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    flex: 1,
    alignItems: 'center',
  },
  stopButton: {
    backgroundColor: '#FF3B30',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  devicesContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  scanningIndicator: {
    marginBottom: 16,
  },
  devicesList: {
    flex: 1,
    marginBottom: 16,
  },
  deviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    backgroundColor: '#fff',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  deviceItemSelected: {
    backgroundColor: '#007BFF',
  },
  deviceIcon: {
    marginRight: 12,
  },
  deviceDetails: {
    flex: 1,
  },
  deviceName: {
    fontSize: 16,
    fontWeight: '500',
  },
  deviceNameSelected: {
    color: '#fff',
  },
  deviceId: {
    fontSize: 12,
    marginTop: 4,
    opacity: 0.7,
  },
  deviceIdSelected: {
    color: '#fff',
    opacity: 0.9,
  },
  deviceSignal: {
    fontSize: 12,
    marginTop: 2,
    opacity: 0.7,
  },
  deviceSignalSelected: {
    color: '#fff',
    opacity: 0.9,
  },
  noDevicesContainer: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 8,
  },
  noDevicesText: {
    fontSize: 14,
    opacity: 0.6,
  },
  registerButton: {
    backgroundColor: '#4CAF50',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  registerButtonDisabled: {
    backgroundColor: '#CCCCCC',
  },
  registerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  // Registered device styles
  registeredContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  icon: {
    marginBottom: 20,
  },
  registeredTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  registeredDescription: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 30,
    opacity: 0.7,
    lineHeight: 22,
  },
  deviceInfoCard: {
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 30,
  },
  deviceInfoLabel: {
    fontSize: 14,
    opacity: 0.7,
    marginBottom: 4,
  },
  deviceInfoValue: {
    fontSize: 16,
    fontWeight: '500',
  },
  unregisterButton: {
    backgroundColor: '#FF3B30',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
  },
  unregisterButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
});