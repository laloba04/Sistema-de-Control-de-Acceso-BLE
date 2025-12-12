import React, { useState, useEffect } from 'react';
import { StyleSheet, ActivityIndicator, ScrollView, Alert, Platform } from 'react-native';
import { Stack } from 'expo-router';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useThemeColor } from '@/hooks/useThemeColor';
import { FontAwesome } from '@expo/vector-icons';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { db } from '@/firebase/config';
import { collection, getDocs, doc, setDoc, Timestamp } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { useDevice } from '@/context/DeviceContext';
import { BleManager } from 'react-native-ble-plx';

// This is a simplified simulation of what the Raspberry Pi would do
// In a real implementation, this logic would run on the Raspberry Pi

// Define types
interface RegisteredDevice {
  userId: string;
  deviceId: string;
  deviceName: string;
  userName?: string;
  userEmail?: string;
}

interface DetectedEmployee {
  userId: string;
  deviceId: string;
  deviceName: string;
  userName: string;
  rssi: number;
  timestamp: Date;
  status: 'checking-in' | 'checked-in' | 'failed';
}

export default function CheckinSimulatorScreen() {
  const { user } = useAuth();
  const { deviceId, isRegistered } = useDevice();
  const [isScanning, setIsScanning] = useState(false);
  const [registeredDevices, setRegisteredDevices] = useState<RegisteredDevice[]>([]);
  const [detectedEmployees, setDetectedEmployees] = useState<DetectedEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const tintColor = useThemeColor({ light: '#2f95dc', dark: '#fff' }, 'tint');

  // BLE manager for Raspberry Pi simulation
  const bleManager = new BleManager();

  useEffect(() => {
    // Load all registered devices (simulate what the Raspberry Pi would do)
    const loadRegisteredDevices = async () => {
      try {
        const devicesCollection = collection(db, 'devices');
        const devicesSnapshot = await getDocs(devicesCollection);
        const devicesData: RegisteredDevice[] = [];

        for (const deviceDoc of devicesSnapshot.docs) {
          const deviceData = deviceDoc.data() as RegisteredDevice;
          
          // In a real implementation, we'd also fetch user details to show name
          devicesData.push({
            userId: deviceData.userId,
            deviceId: deviceData.deviceId,
            deviceName: deviceData.deviceName,
            userName: 'Employee ' + deviceData.userId.substring(0, 4) // Simplified name for demo
          });
        }

        setRegisteredDevices(devicesData);
        setLoading(false);
      } catch (error) {
        console.error('Error loading registered devices:', error);
        Alert.alert('Error', 'Failed to load registered devices');
        setLoading(false);
      }
    };

    loadRegisteredDevices();
  }, []);

  // Start scanning for BLE devices
  const handleStartScan = () => {
    setIsScanning(true);
    setDetectedEmployees([]);
    
    // In reality, this would be running on the Raspberry Pi
    bleManager.startDeviceScan(null, null, async (error, device) => {
      if (error) {
        console.error('BLE scan error:', error);
        stopScan();
        return;
      }

      if (device) {
        // Check if the device is a registered employee device
        const matchedDevice = registeredDevices.find(
          registered => registered.deviceId === device.id
        );

        if (matchedDevice) {
          // Calculate proximity based on RSSI
          // RSSI values typically range from -30 (very close) to -100 (far)
          const isNearby = device.rssi && device.rssi > -70; // Adjust threshold as needed
          
          setDetectedEmployees(prev => {
            const exists = prev.some(emp => emp.deviceId === device.id);
            if (!exists) {
              // In a real implementation, we would record this check-in to Firebase
              const newEmployee: DetectedEmployee = {
                userId: matchedDevice.userId,
                deviceId: matchedDevice.deviceId,
                deviceName: matchedDevice.deviceName,
                userName: matchedDevice.userName || 'Unknown Employee',
                rssi: device.rssi || -100,
                timestamp: new Date(),
                status: isNearby ? 'checking-in' : 'failed'
              };
              
              // If nearby, register attendance
              if (isNearby) {
                recordAttendance(newEmployee);
              }
              
              return [...prev, newEmployee];
            }
            return prev;
          });
        }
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

  // Record attendance in Firebase (simulated)
  const recordAttendance = async (employee: DetectedEmployee) => {
    try {
      // Create a new attendance record
      const attendanceRef = doc(collection(db, 'attendance'));
      await setDoc(attendanceRef, {
        userId: employee.userId,
        deviceId: employee.deviceId,
        deviceName: employee.deviceName,
        timestamp: Timestamp.fromDate(employee.timestamp),
        type: 'check-in', // or 'check-out' based on business logic
        location: 'Main Office', // In a real app, this could be determined by the Raspberry Pi's location
        rssi: employee.rssi,
        method: 'bluetooth-auto'
      });
      
      // Update the employee status in our local state
      setDetectedEmployees(prev => 
        prev.map(emp => 
          emp.deviceId === employee.deviceId 
            ? { ...emp, status: 'checked-in' } 
            : emp
        )
      );
      
    } catch (error) {
      console.error('Error recording attendance:', error);
      
      // Update the employee status to failed in our local state
      setDetectedEmployees(prev => 
        prev.map(emp => 
          emp.deviceId === employee.deviceId 
            ? { ...emp, status: 'failed' } 
            : emp
        )
      );
    }
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Check-in Simulator', headerLargeTitle: true }} />
      
      <ThemedText style={styles.instructionText}>
        This screen simulates the Raspberry Pi scanning for nearby employee devices.
        In a real implementation, this would run on the Pi, not on your phone.
      </ThemedText>
      
      <ThemedView style={styles.actionsContainer}>
        <TouchableOpacity 
          style={[styles.scanButton, isScanning && styles.stopButton]} 
          onPress={isScanning ? stopScan : handleStartScan}
          disabled={loading}
        >
          <ThemedText style={styles.buttonText}>
            {isScanning ? 'Stop Scan' : 'Start Scan (Simulate Pi)'}
          </ThemedText>
        </TouchableOpacity>
      </ThemedView>

      <ThemedView style={styles.statusContainer}>
        <ThemedText style={styles.sectionTitle}>
          {loading ? 'Loading devices...' : 
           isScanning ? 'Scanning for employees...' : 
           'Scan Results'}
        </ThemedText>
        
        {loading ? (
          <ActivityIndicator size="small" color="#007BFF" style={styles.scanningIndicator} />
        ) : isScanning ? (
          <ActivityIndicator size="small" color="#007BFF" style={styles.scanningIndicator} />
        ) : null}
        
        <ScrollView style={styles.resultsList}>
          {detectedEmployees.length > 0 ? (
            detectedEmployees.map((employee, index) => (
              <ThemedView 
                key={index}
                style={[
                  styles.employeeItem,
                  employee.status === 'checked-in' ? styles.checkedInItem :
                  employee.status === 'failed' ? styles.failedItem : 
                  styles.checkingItem
                ]}
              >
                <FontAwesome 
                  name={
                    employee.status === 'checked-in' ? 'check-circle' :
                    employee.status === 'failed' ? 'times-circle' : 
                    'clock-o'
                  }
                  size={16} 
                  color={
                    employee.status === 'checked-in' ? '#4CAF50' :
                    employee.status === 'failed' ? '#FF3B30' : 
                    '#FF9500'
                  }
                  style={styles.employeeIcon}
                />
                <ThemedView style={styles.employeeDetails}>
                  <ThemedText style={styles.employeeName}>
                    {employee.userName}
                  </ThemedText>
                  <ThemedText style={styles.employeeInfo}>
                    Device: {employee.deviceName || employee.deviceId}
                  </ThemedText>
                  <ThemedText style={styles.employeeInfo}>
                    Signal: {employee.rssi} dBm | Status: {
                      employee.status === 'checked-in' ? 'Checked In' :
                      employee.status === 'failed' ? 'Failed' :
                      'Checking In...'
                    }
                  </ThemedText>
                </ThemedView>
              </ThemedView>
            ))
          ) : (
            <ThemedView style={styles.noResultsContainer}>
              <ThemedText style={styles.noResultsText}>
                {isScanning ? 'Searching for employees...' : 
                 'No employees detected. Try scanning again.'}
              </ThemedText>
            </ThemedView>
          )}
        </ScrollView>
      </ThemedView>
      
      <ThemedView style={styles.infoContainer}>
        <ThemedText style={styles.infoTitle}>How it works:</ThemedText>
        <ThemedText style={styles.infoText}>
          1. The Raspberry Pi continuously scans for nearby Bluetooth devices
        </ThemedText>
        <ThemedText style={styles.infoText}>
          2. When a registered employee device is detected with a strong signal (nearby), their attendance is automatically recorded
        </ThemedText>
        <ThemedText style={styles.infoText}>
          3. The system can be configured to detect both check-ins and check-outs
        </ThemedText>
      </ThemedView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  instructionText: {
    fontSize: 16,
    marginBottom: 20,
    lineHeight: 22,
    opacity: 0.7,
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
  statusContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  scanningIndicator: {
    marginBottom: 16,
  },
  resultsList: {
    flex: 1,
    marginBottom: 8,
  },
  employeeItem: {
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
  checkedInItem: {
    borderLeftWidth: 4,
    borderLeftColor: '#4CAF50',
  },
  failedItem: {
    borderLeftWidth: 4,
    borderLeftColor: '#FF3B30',
  },
  checkingItem: {
    borderLeftWidth: 4,
    borderLeftColor: '#FF9500',
  },
  employeeIcon: {
    marginRight: 12,
  },
  employeeDetails: {
    flex: 1,
  },
  employeeName: {
    fontSize: 16,
    fontWeight: '500',
  },
  employeeInfo: {
    fontSize: 12,
    marginTop: 4,
    opacity: 0.7,
  },
  noResultsContainer: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 8,
  },
  noResultsText: {
    fontSize: 14,
    opacity: 0.6,
  },
  infoContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    borderRadius: 12,
    padding: 16,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    marginBottom: 6,
    opacity: 0.7,
  },
});
