import { StyleSheet, View, RefreshControl, ScrollView, ActivityIndicator, TouchableOpacity, Alert, Modal, Platform, PermissionsAndroid, Text, Linking, NativeModules } from 'react-native';
import React, { useState, useEffect, useCallback } from 'react';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useAuth } from '@/context/AuthContext';
import { TextInput } from 'react-native';
import { 
  getUserProfile as getFirestoreUserProfile, 
  updateUserMacAddress as updateFirestoreMacAddress,
  getUserWorkGroups as getFirestoreWorkGroups,
  getUserActiveSchedules as getFirestoreActiveSchedules,
  checkMacAddressExists as checkFirestoreMacAddress,
  subscribeToUserAccessLogs as subscribeToFirestoreAccessLogs
} from '../../firebase/firestore';

// Import the adapter functions
import { 
  adaptFirestoreUserProfile,
  adaptFirestoreWorkGroup,
  adaptFirestoreWorkSchedule,
  UserProfile,
  WorkGroup,
  WorkSchedule
} from '@/utils/adapters';

import * as DeviceUtils from '@/utils/DeviceUtils';

// Define a type for BleManager
type BleManagerType = any;

// Improved BleManager import and initialization with better error handling
let BleManager: typeof import('react-native-ble-plx').BleManager | undefined;
let bleModulesAvailable = false;

try {
  if (Platform.OS === 'android' || Platform.OS === 'ios') {
    // Check for required native modules
    const requiredModules = ['BleClientManager', 'BleModule'];
    const missingModules = requiredModules.filter(
      module => !NativeModules[module]
    );
    
    if (missingModules.length > 0) {
      console.warn(`Módulos nativos faltantes: ${missingModules.join(', ')}`);
      bleModulesAvailable = false;
    } else {
      // Only import if native modules are available
      const BleManagerModule = require('react-native-ble-plx');
      BleManager = BleManagerModule.BleManager;
      bleModulesAvailable = true;
    }
  }
} catch (error) {
  console.warn("Error importando BleManager:", error);
  bleModulesAvailable = false;
}

// Interfaz para el usuario
interface User {
  uid: string;
  email: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

// Interfaz para el registro de acceso
interface AccessLog {
  id: string;
  device_mac: string;
  device_name: string;
  user_id: string;
  event_type: 'entry' | 'exit';
  timestamp: any; // Timestamp de Firebase
  date: string;
  time: string;
  duration_seconds?: number;
  entry_timestamp?: any;
}

// Interfaz para el procesamiento de logs de acceso
interface ProcessedAccessLogs {
  isCurrentlyPresent: boolean;
  lastEntry: AccessLog | null;
  lastExit: AccessLog | null;
}

// Interfaz para dispositivos Bluetooth escaneados
interface BluetoothDevice {
  id: string;
  name: string | null;
  macAddress: string;
  rssi: number;
}

export default function HomeScreen() {
  const { user } = useAuth() as { user: User | null };
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accessLogs, setAccessLogs] = useState<ProcessedAccessLogs | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Nuevos estados para funcionalidades avanzadas
  const [workGroups, setWorkGroups] = useState<WorkGroup[]>([]);
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);
  const [isManager, setIsManager] = useState(false);
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [macAddress, setMacAddress] = useState('');
  const [deviceName, setDeviceName] = useState('');
  
  // Estados para escaneo Bluetooth real
  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<BluetoothDevice[]>([]);
  const [bleManager, setBleManager] = useState<BleManagerType | null>(null);
  const [bluetoothSupported, setBluetoothSupported] = useState<boolean>(true);
  const [showDeviceList, setShowDeviceList] = useState(false);
  
  // Nueva implementación: Modal para ingresar MAC manualmente
  const [showManualMacModal, setShowManualMacModal] = useState(false);
  const [manualMacInput, setManualMacInput] = useState('');
  const [manualMacError, setManualMacError] = useState('');
  
  const router = useRouter();

  // Inicializar BleManager con mejor manejo de errores
  useEffect(() => {
    let manager: BleManagerType | null = null;
    let isMounted = true;
    
    const initializeBluetooth = async () => {
      if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
        console.warn('Plataforma no soportada para Bluetooth');
        setBluetoothSupported(false);
        return;
      }
      
      if (!BleManager) {
        console.warn('BleManager no disponible para esta plataforma');
        setBluetoothSupported(false);
        return;
      }
      
      try {
        // Verificar si tenemos acceso a módulos nativos necesarios
        const requiredNativeModules = ['BleClientManager', 'BleModule'];
        const missingModules = requiredNativeModules.filter(
          module => !NativeModules[module]
        );
        
        if (missingModules.length > 0) {
          console.warn(`Módulos nativos faltantes: ${missingModules.join(', ')}`);
          setBluetoothSupported(false);
          return;
        }
        
        // Crear la instancia de BleManager de manera segura
        manager = new BleManager();
        
        // Verificar que la instancia se creó correctamente
        if (!manager) {
          throw new Error('No se pudo crear la instancia de BleManager');
        }
        
        if (isMounted) {
          setBleManager(manager);
        }
      } catch (error) {
        console.error('Error inicializando BleManager:', error);
        if (isMounted) {
          setBluetoothSupported(false);
          Alert.alert(
            'Error de Bluetooth',
            'No se pudo inicializar el sistema Bluetooth. Es posible que tu dispositivo no sea compatible o que falten dependencias necesarias.'
          );
        }
      }
    };
    
    initializeBluetooth();
    
    // Limpiar al desmontar
    return () => {
      isMounted = false;
      if (manager) {
        try {
          manager.destroy();
        } catch (e) {
          console.warn('Error al destruir BleManager:', e);
        }
      }
    };
  }, []);

  // Nueva función para obtener la MAC del dispositivo actual
  const getThisDeviceMac = useCallback(async () => {
    try {
      setScanning(true);
      
      // Intentar obtener información del dispositivo actual
      const deviceInfo = await DeviceUtils.getCompleteDeviceInfo();
      console.log('Información del dispositivo obtenida:', deviceInfo);
      
      // Establecer la MAC y nombre del dispositivo
      setMacAddress(deviceInfo.macAddress);
      setDeviceName(deviceInfo.deviceName);
      
      // Crear un dispositivo simulado para mostrar
      const thisDevice = {
        id: deviceInfo.macAddress,
        name: deviceInfo.deviceName,
        macAddress: deviceInfo.macAddress,
        rssi: -50 // Simulamos una buena señal para el propio dispositivo
      };
      
      // Mostrar el dispositivo en la lista
      setDevices([thisDevice]);
      
      // Finalizar el "escaneo"
      setScanning(false);
      setShowDeviceList(true);
      
      return deviceInfo;
    } catch (error) {
      console.error('Error obteniendo la información del dispositivo:', error);
      setScanning(false);
      // Fallar silenciosamente y usar simulación como respaldo
      simulateBluetoothScan();
      return null;
    }
  }, []);

  // Función para formatear la duración en horas y minutos
  const formatDuration = (seconds: number) => {
    if (!seconds) return '0m';
    
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  // Función para calcular la duración actual si está dentro del recinto
  const calculateCurrentDuration = (entryTimestamp: any) => {
    if (!entryTimestamp) return 0;
    
    const entryDate = entryTimestamp.seconds ? 
      new Date(entryTimestamp.seconds * 1000) : 
      new Date(entryTimestamp);
    
    const now = new Date();
    return Math.floor((now.getTime() - entryDate.getTime()) / 1000);
  };

  // Solicitar permisos Bluetooth (necesarios en Android)
  const requestBluetoothPermissions = async () => {
    try {
      if (Platform.OS === 'android' && Platform.Version >= 23) {
        const bluetoothPermissions = [
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ];
        
        // Para Android 12 (API 31) o superior
        if (Platform.Version >= 31) {
          bluetoothPermissions.push(
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
          );
        }
        
        const granted = await PermissionsAndroid.requestMultiple(bluetoothPermissions);
        
        const allPermissionsGranted = Object.values(granted).every(
          status => status === PermissionsAndroid.RESULTS.GRANTED
        );
        
        if (!allPermissionsGranted) {
          Alert.alert(
            'Permisos insuficientes',
            'Se necesitan permisos de ubicación y Bluetooth para escanear dispositivos',
          );
          return false;
        }
        return true;
      }
      return true;  // iOS o Android antiguo
    } catch (error) {
      console.error('Error al solicitar permisos:', error);
      return false;
    }
  };

  // Modificar la función de simulación para incluir el dispositivo actual
  const simulateBluetoothScan = useCallback(async () => {
    setScanning(true);
    setDevices([]);
    setShowDeviceList(true);
    
    try {
      // Intentar obtener el dispositivo actual primero
      const deviceInfo = await DeviceUtils.getCompleteDeviceInfo();
      
      // Generar dispositivos simulados después de un pequeño retraso
      setTimeout(() => {
        const simulatedDevices = [
          {
            id: deviceInfo?.macAddress || 'DE:VI:CE:00:00:01',
            name: deviceInfo?.deviceName || 'Este Dispositivo',
            macAddress: deviceInfo?.macAddress || 'DE:VI:CE:00:00:01',
            rssi: -50
          },
          {
            id: '00:11:22:33:44:55',
            name: 'Mi Teléfono',
            macAddress: '00:11:22:33:44:55',
            rssi: -65
          },
          {
            id: 'AA:BB:CC:DD:EE:FF',
            name: 'Auriculares BT',
            macAddress: 'AA:BB:CC:DD:EE:FF',
            rssi: -78
          }
        ];
        
        setDevices(simulatedDevices);
        setScanning(false);
      }, 2000);
    } catch (error) {
      console.warn('Error en simulación de escaneo:', error);
      // Simulación de respaldo
      setTimeout(() => {
        const backupDevices = [
          {
            id: 'DE:VI:CE:00:00:01',
            name: 'Este Dispositivo',
            macAddress: 'DE:VI:CE:00:00:01',
            rssi: -50
          },
          {
            id: '11:22:33:44:55:66',
            name: 'Dispositivo Aleatorio',
            macAddress: '11:22:33:44:55:66',
            rssi: -82
          }
        ];
        setDevices(backupDevices);
        setScanning(false);
      }, 2000);
    }
  }, []);

  // Función para iniciar el escaneo Bluetooth real o simulado
  const startBluetoothScan = async () => {
    // Obtener la MAC del dispositivo actual como primera opción
    const thisDeviceInfo = await getThisDeviceMac();
    
    // Si pudimos obtener la MAC del dispositivo actual, no necesitamos escaneo completo
    if (thisDeviceInfo && thisDeviceInfo.macAddress) {
      console.log('Usando MAC del dispositivo actual:', thisDeviceInfo.macAddress);
      return;
    }
    
    // Si no hay soporte para Bluetooth, usar simulación
    if (!bluetoothSupported || !bleManager) {
      console.log('Utilizando escaneo simulado debido a que el soporte real de Bluetooth no está disponible');
      simulateBluetoothScan();
      return;
    }
    
    const hasPermissions = await requestBluetoothPermissions();
    if (!hasPermissions) return;
    
    try {
      setScanning(true);
      setDevices([]);
      setShowDeviceList(true);
      
      // Intentar obtener el estado del Bluetooth de manera segura
      let bluetoothState = 'unknown';
      try {
        bluetoothState = await bleManager.state();
      } catch (stateError) {
        console.warn('Error obteniendo estado de Bluetooth:', stateError);
      }
      
      if (bluetoothState !== 'PoweredOn') {
        Alert.alert(
          'Bluetooth desactivado',
          'Por favor activa el Bluetooth para escanear dispositivos',
          [
            {
              text: 'Cancelar',
              onPress: () => {
                setScanning(false);
              },
              style: 'cancel',
            },
            {
              text: 'Usar simulación',
              onPress: () => {
                simulateBluetoothScan();
              },
            },
            {
              text: 'Configuración',
              onPress: () => {
                setScanning(false);
                if (Platform.OS === 'ios') {
                  Linking.openURL('App-Prefs:Bluetooth');
                } else if (Platform.OS === 'android') {
                  Linking.openSettings();
                }
              },
            },
          ]
        );
        return;
      }
      
      // Escanear dispositivos con manejo de errores mejorado
      try {
        bleManager.startDeviceScan(null, null, (error: any, device: any) => {
          if (error) {
            console.error('Error durante el escaneo de dispositivos:', error);
            Alert.alert('Error', 'Ocurrió un error al escanear dispositivos. Usando datos simulados.');
            setScanning(false);
            simulateBluetoothScan();
            return;
          }
          
          if (device && device.id) {
            // Obtener dirección MAC formateada
            const macAddr = formatMacAddress(device.id);
            
            // Verificar si el dispositivo ya está en la lista
            setDevices(prevDevices => {
              const existingDevice = prevDevices.find(d => d.id === device.id);
              if (existingDevice) {
                return prevDevices;
              } else {
                return [...prevDevices, {
                  id: device.id,
                  name: device.name || device.localName || 'Dispositivo desconocido',
                  macAddress: macAddr,
                  rssi: device.rssi || 0
                }];
              }
            });
          }
        });
      } catch (scanError) {
        console.error('Error iniciando escaneo de dispositivos:', scanError);
        simulateBluetoothScan();
      }
      
      // Detener escaneo después de 10 segundos
      setTimeout(() => {
        try {
          if (bleManager) {
            bleManager.stopDeviceScan();
          }
        } catch (stopError) {
          console.warn('Error al detener escaneo:', stopError);
        }
        setScanning(false);
      }, 10000);
    } catch (error) {
      console.error('Error al iniciar escaneo:', error);
      Alert.alert(
        'Error', 
        'No se pudo iniciar el escaneo de dispositivos Bluetooth. Usando simulación.'
      );
      simulateBluetoothScan();
    }
  };
  
  // Función para formatear direcciones MAC
  const formatMacAddress = (id: string): string => {
    // En iOS, el ID suele ser un UUID, no una MAC
    // En Android, puede variar según el dispositivo
    if (Platform.OS === 'ios') {
      // Para iOS devolvemos un formato simulado de MAC basado en el UUID
      return id.replace(/-/g, '').match(/.{1,2}/g)?.join(':').toUpperCase().substring(0, 17) || id;
    } else {
      // En Android intentamos extraer la MAC real
      const macPattern = /([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})/;
      const match = id.match(macPattern);
      return match ? match[0].toUpperCase() : id;
    }
  };
  
  // Función para seleccionar un dispositivo escaneado
  const selectDevice = (device: BluetoothDevice) => {
    setMacAddress(device.macAddress);
    setDeviceName(device.name || 'Dispositivo Bluetooth');
    setShowDeviceList(false);
  };

  // Cargar datos del usuario y sus registros de acceso
  useEffect(() => {
    const loadUserData = async () => {
      if (user?.uid) {
        try {
          // Cargar perfil del usuario
          const firestoreProfile = await getFirestoreUserProfile(user.uid);
          const userProfile = adaptFirestoreUserProfile(firestoreProfile);
          setProfile(userProfile);
          
          // Determinar si el usuario es manager o admin
          const isManagerOrAdmin = userProfile?.role === 'manager' || userProfile?.role === 'admin';
          setIsManager(isManagerOrAdmin);
          
          // Cargar grupos y horarios si es necesario
          if (isManagerOrAdmin) {
            const firestoreGroups = await getFirestoreWorkGroups(user.uid);
            const groups = firestoreGroups.map(adaptFirestoreWorkGroup);
            setWorkGroups(groups);
          }
          
          // Cargar horarios activos para todos los usuarios
          const firestoreSchedules = await getFirestoreActiveSchedules(user.uid);
          const activeSchedules = firestoreSchedules.map(adaptFirestoreWorkSchedule);
          setSchedules(activeSchedules);
          
          // Suscribirse a logs de acceso en tiempo real
          let unsubscribe: any = null;
          
          if (userProfile?.macAddress) {
            unsubscribe = subscribeToFirestoreAccessLogs(user.uid, (logs: any) => {
              if (logs) {
                setAccessLogs(logs);
              } else {
                // Si no hay logs reales, usar datos simulados
                simulateAccessLogs(userProfile);
              }
            });
          } else {
            // Usar datos simulados si no hay dirección MAC registrada
            simulateAccessLogs(userProfile);
          }
          
          setLoading(false);
          
          // Limpiar suscripción al desmontar
          return () => {
            if (unsubscribe) {
              unsubscribe();
            }
          };
        } catch (error) {
          console.error('Error cargando datos:', error);
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };
    
    loadUserData();
  }, [user]);

  // Función para simular datos de acceso (solo para demostración)
  const simulateAccessLogs = (userProfile: UserProfile | null) => {
    if (!user) return;
    
    const mockAccessLogs: ProcessedAccessLogs = {
      isCurrentlyPresent: Math.random() > 0.5, // Simular si está o no en el recinto
      lastEntry: {
        id: 'entry-1',
        user_id: user.uid,
        device_mac: userProfile?.macAddress || '00:11:22:33:44:55',
        device_name: userProfile?.deviceName || 'Mi Dispositivo',
        event_type: 'entry',
        date: new Date().toLocaleDateString(),
        time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
        timestamp: new Date(),
      },
      lastExit: Math.random() > 0.5 ? {
        id: 'exit-1',
        user_id: user.uid,
        device_mac: userProfile?.macAddress || '00:11:22:33:44:55',
        device_name: userProfile?.deviceName || 'Mi Dispositivo',
        event_type: 'exit',
        date: new Date().toLocaleDateString(),
        time: new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
        timestamp: new Date(),
        duration_seconds: 3600 + Math.floor(Math.random() * 7200) // Entre 1 y 3 horas
      } : null
    };
    
    setAccessLogs(mockAccessLogs);
  };

  // Refrescar datos
  const handleRefresh = async () => {
    if (!user?.uid) return;
    
    setRefreshing(true);
    try {
      // Recargar perfil
      const firestoreProfile = await getFirestoreUserProfile(user.uid);
      const userProfile = adaptFirestoreUserProfile(firestoreProfile);
      setProfile(userProfile);
      
      // Recargar grupos si es manager
      if (userProfile?.role === 'manager' || userProfile?.role === 'admin') {
        const firestoreGroups = await getFirestoreWorkGroups(user.uid);
        const groups = firestoreGroups.map(adaptFirestoreWorkGroup);
        setWorkGroups(groups);
        setIsManager(true);
      }
      
      // Recargar horarios
      const firestoreSchedules = await getFirestoreActiveSchedules(user.uid);
      const activeSchedules = firestoreSchedules.map(adaptFirestoreWorkSchedule);
      setSchedules(activeSchedules);
      
      // Simular actualización de logs de acceso si no hay reales
      if (!userProfile?.macAddress) {
        simulateAccessLogs(userProfile);
      }
      
      setRefreshing(false);
    } catch (error) {
      console.error('Error refrescando datos:', error);
      setRefreshing(false);
    }
  };

  // Registrar o actualizar dirección MAC
  const handleUpdateDevice = async () => {
    if (!user?.uid || !macAddress) {
      Alert.alert('Error', 'Por favor selecciona o introduce una dirección MAC');
      return;
    }
    
    // Si no hay nombre de dispositivo, intentar obtenerlo
    if (!deviceName || deviceName.trim() === '') {
      try {
        const deviceInfo = await DeviceUtils.getDeviceName();
        setDeviceName(deviceInfo || 'Mi Dispositivo');
      } catch (error) {
        setDeviceName('Mi Dispositivo');
      }
    }
    
    try {
      // Validar formato de MAC
      const macRegex = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
      if (!macRegex.test(macAddress)) {
        Alert.alert('Error', 'Formato de MAC inválido. Usa el formato XX:XX:XX:XX:XX:XX');
        return;
      }
      
      // Verificar si la MAC ya está registrada por otro usuario
      const macExists = await checkFirestoreMacAddress(macAddress);
      
      if (macExists && (!profile?.macAddress || profile.macAddress.toUpperCase() !== macAddress.toUpperCase())) {
        Alert.alert('Error', 'Esta dirección MAC ya está registrada por otro usuario');
        return;
      }
      
      // Mostrar diálogo de confirmación
      Alert.alert(
        'Confirmar registro',
        `¿Estás seguro de registrar este dispositivo?\n\nMAC: ${macAddress}\nNombre: ${deviceName}`,
        [
          {
            text: 'Cancelar',
            style: 'cancel',
          },
          {
            text: 'Registrar',
            onPress: async () => {
              try {
                await updateFirestoreMacAddress(user.uid, macAddress, deviceName || 'Mi Dispositivo');
                
                // Actualizar estado local
                setProfile(prev => ({
                  ...prev!,
                  macAddress,
                  deviceName: deviceName || 'Mi Dispositivo'
                }));
                
                Alert.alert('Éxito', 'Dispositivo registrado correctamente');
                setShowDeviceModal(false);
                
                // Recargar datos
                handleRefresh();
              } catch (error) {
                console.error('Error en registro final:', error);
                Alert.alert('Error', 'No se pudo registrar el dispositivo. Inténtalo de nuevo.');
              }
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error registrando dispositivo:', error);
      Alert.alert('Error', 'No se pudo registrar el dispositivo');
    }
  };

  // Comprobar si el usuario tiene su MAC registrada
  const hasRegisteredDevice = profile?.macAddress && profile.macAddress.length > 0;

  // Formatear día y hora para mostrar horarios
  const formatWeekDays = (days: number[]) => {
    const dayNames = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
    return days.map(day => dayNames[day]).join(', ');
  };
  
  const formatTimeFromTimestamp = (timestamp: any) => {
    if (!timestamp) return '';
    
    const date = timestamp.seconds ?
      new Date(timestamp.seconds * 1000) :
      new Date(timestamp);
    
    return date.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
  };
  
  // Navegación a pantalla de gestión de grupos
  const handleManageGroups = () => {
    router.push('/group-management' as any);
  };

  // Función para validar el formato MAC
  const validateMacFormat = (mac: string) => {
    return /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/.test(mac);
  };
  
  // Función para guardar la MAC ingresada manualmente
  const saveManualMac = () => {
    if (!validateMacFormat(manualMacInput)) {
      setManualMacError('Formato inválido. Use XX:XX:XX:XX:XX:XX');
      return;
    }
    
    setMacAddress(manualMacInput.toUpperCase());
    DeviceUtils.setManualMacAddress(manualMacInput.toUpperCase());
    setShowManualMacModal(false);
    Alert.alert('Dirección MAC ingresada', 
      'Has ingresado: ' + manualMacInput.toUpperCase() + '\n\n¡Asegúrate de que esta sea exactamente la misma dirección MAC que ves en los ajustes de Bluetooth de tu dispositivo!');
  };

  return (
    <>
      <Stack.Screen options={{ 
        title: isManager ? 'Panel de Control' : 'Control de Acceso',
        headerLargeTitle: true,
      }} />
      
      <ScrollView 
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        {loading ? (
          <ActivityIndicator size="large" color="#007BFF" style={styles.loader} />
        ) : (
          <>
            {/* Sección de información del usuario */}
            <ThemedView style={styles.card}>
              <ThemedText type="title" style={styles.welcomeText}>
                Bienvenido, {profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Usuario'}
              </ThemedText>
              
              <View style={styles.userInfoContainer}>
                <FontAwesome name="user-circle" size={24} color="#007BFF" style={styles.icon} />
                <ThemedText>{profile?.email || user?.email}</ThemedText>
              </View>
              
              {profile?.department && (
                <View style={styles.userInfoContainer}>
                  <FontAwesome name="building" size={24} color="#007BFF" style={styles.icon} />
                  <ThemedText>{profile.department}</ThemedText>
                </View>
              )}
              
              {/* Mostrar rol del usuario */}
              <View style={styles.userInfoContainer}>
                <FontAwesome name="id-badge" size={24} color="#007BFF" style={styles.icon} />
                <ThemedText>
                  Rol: {profile?.role === 'admin' ? 'Administrador' : 
                       profile?.role === 'manager' ? 'Encargado' : 'Empleado'}
                </ThemedText>
              </View>
            </ThemedView>

            {/* Tarjeta de acceso para todos los usuarios */}
            <ThemedView style={styles.card}>
              <View style={styles.cardHeader}>
                <ThemedText type="subtitle">Estado de Acceso</ThemedText>
                <View style={[
                  styles.statusIndicator, 
                  accessLogs?.isCurrentlyPresent ? styles.statusActive : styles.statusInactive
                ]} />
              </View>

              {!hasRegisteredDevice && (
                <View style={styles.warningContainer}>
                  <FontAwesome name="exclamation-triangle" size={24} color="#FFC107" style={styles.icon} />
                  <ThemedText style={styles.warningText}>
                    No tienes un dispositivo Bluetooth registrado. Actualiza tu perfil para registrar tu dispositivo.
                  </ThemedText>
                </View>
              )}
              
              {hasRegisteredDevice && (
                <View style={styles.deviceContainer}>
                  <FontAwesome name="bluetooth-b" size={24} color="#007BFF" style={styles.icon} />
                  <ThemedText>
                    Dispositivo: {profile?.deviceName || 'Dispositivo registrado'}
                  </ThemedText>
                  <ThemedText style={styles.macAddress}>
                    MAC: {profile?.macAddress}
                  </ThemedText>
                </View>
              )}

              {accessLogs?.isCurrentlyPresent ? (
                <ThemedView style={styles.accessStatusCard}>
                  <ThemedText style={styles.statusTitle}>Actualmente DENTRO del recinto</ThemedText>
                  
                  <View style={styles.accessInfoRow}>
                    <ThemedText style={styles.accessLabel}>Entrada:</ThemedText>
                    <ThemedText style={styles.accessValue}>
                      {accessLogs.lastEntry?.date} - {accessLogs.lastEntry?.time}
                    </ThemedText>
                  </View>
                  
                  <View style={styles.accessInfoRow}>
                    <ThemedText style={styles.accessLabel}>Duración:</ThemedText>
                    <ThemedText style={styles.accessValue}>
                      {formatDuration(calculateCurrentDuration(accessLogs.lastEntry?.timestamp))}
                    </ThemedText>
                  </View>
                </ThemedView>
              ) : accessLogs?.lastEntry ? (
                <ThemedView style={[styles.accessStatusCard, styles.inactiveStatusCard]}>
                  <ThemedText style={styles.statusTitle}>Actualmente FUERA del recinto</ThemedText>
                  
                  <View style={styles.accessInfoRow}>
                    <ThemedText style={styles.accessLabel}>Última entrada:</ThemedText>
                    <ThemedText style={styles.accessValue}>
                      {accessLogs.lastEntry?.date} - {accessLogs.lastEntry?.time}
                    </ThemedText>
                  </View>
                  
                  {accessLogs.lastExit && (
                    <>
                      <View style={styles.accessInfoRow}>
                        <ThemedText style={styles.accessLabel}>Última salida:</ThemedText>
                        <ThemedText style={styles.accessValue}>
                          {accessLogs.lastExit?.date} - {accessLogs.lastExit?.time}
                        </ThemedText>
                      </View>
                      
                      <View style={styles.accessInfoRow}>
                        <ThemedText style={styles.accessLabel}>Duración:</ThemedText>
                        <ThemedText style={styles.accessValue}>
                          {formatDuration(accessLogs.lastExit?.duration_seconds || 0)}
                        </ThemedText>
                      </View>
                    </>
                  )}
                </ThemedView>
              ) : (
                <ThemedText style={styles.noRecordsText}>
                  No hay registros de acceso recientes
                </ThemedText>
              )}
            </ThemedView>

            {/* Visualización de horarios activos */}
            {schedules.length > 0 && (
              <ThemedView style={styles.card}>
                <ThemedText type="subtitle" style={styles.sectionTitle}>
                  Mis Horarios
                </ThemedText>
                
                {schedules.map((schedule) => (
                  <ThemedView key={schedule.id} style={styles.scheduleCard}>
                    <View style={styles.scheduleHeader}>
                      <ThemedText style={styles.scheduleName}>{schedule.groupName}</ThemedText>
                    </View>
                    <View style={styles.scheduleDetail}>
                      <ThemedText>
                        <FontAwesome name="calendar" size={16} color="#007BFF" style={styles.icon} /> {formatWeekDays(schedule.weekDays)}
                      </ThemedText>
                    </View>
                    <View style={styles.scheduleDetail}>
                      <ThemedText>
                        <FontAwesome name="clock-o" size={16} color="#007BFF" style={styles.icon} /> 
                        {formatTimeFromTimestamp(schedule.startTime)} - {formatTimeFromTimestamp(schedule.endTime)}
                      </ThemedText>
                    </View>
                    {schedule.description && (
                      <View style={styles.scheduleDetail}>
                        <ThemedText style={styles.scheduleDescription}>{schedule.description}</ThemedText>
                      </View>
                    )}
                  </ThemedView>
                ))}
              </ThemedView>
            )}

            {/* Panel de administración para managers y admins */}
            {isManager && (
              <ThemedView style={styles.card}>
                <ThemedText type="subtitle" style={styles.sectionTitle}>
                  Panel de Administración
                </ThemedText>
                
                <TouchableOpacity style={styles.adminButton} onPress={handleManageGroups}>
                  <FontAwesome name="users" size={20} color="#FFFFFF" />
                  <ThemedText style={styles.buttonText}>
                    Gestionar Grupos y Horarios
                  </ThemedText>
                </TouchableOpacity>
                
                <TouchableOpacity style={styles.adminButton} onPress={() => router.push({
                  pathname: '/attendance-report' as any
                })}>
                  <FontAwesome name="bar-chart" size={20} color="#FFFFFF" />
                  <ThemedText style={styles.buttonText}>
                    Reporte de Asistencia
                  </ThemedText>
                </TouchableOpacity>
              </ThemedView>
            )}

            {/* Botón para registro de dispositivo Bluetooth */}
            <TouchableOpacity 
              style={styles.updateDeviceButton}
              onPress={() => {
                setMacAddress(profile?.macAddress || '');
                setDeviceName(profile?.deviceName || '');
                setShowDeviceModal(true);
              }}
            >
              <FontAwesome name="bluetooth" size={20} color="#FFFFFF" />
              <ThemedText style={styles.updateDeviceText}>
                {hasRegisteredDevice ? 'Actualizar dispositivo Bluetooth' : 'Registrar dispositivo Bluetooth'}
              </ThemedText>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* Modal para registrar/actualizar dispositivo */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showDeviceModal}
        onRequestClose={() => setShowDeviceModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView style={styles.modalContent}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              {hasRegisteredDevice ? 'Actualizar Dispositivo' : 'Registrar Dispositivo'}
              {!bluetoothSupported && ' (Modo Alternativo)'}
            </ThemedText>
            
            {!bluetoothSupported && (
              <View style={styles.warningContainer}>
                <FontAwesome name="exclamation-triangle" size={16} color="#FFC107" />
                <ThemedText style={styles.warningText}>
                  Bluetooth no disponible. Usando identificador alternativo del dispositivo.
                </ThemedText>
              </View>
            )}
            
            <View style={styles.inputContainer}>
              <ThemedText>Dirección MAC del dispositivo</ThemedText>
              <TouchableOpacity 
                style={styles.textInput} 
                onPress={startBluetoothScan}
              >
                <ThemedText>{macAddress || 'Presiona para obtener el identificador del dispositivo...'}</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.scanButton}
                onPress={startBluetoothScan}
                disabled={scanning}
              >
                {scanning ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <ThemedText style={styles.scanButtonText}>
                      Obteniendo...
                    </ThemedText>
                  </>
                ) : (
                  <>
                    <FontAwesome name={bluetoothSupported ? "bluetooth-b" : "mobile"} size={16} color="#FFFFFF" />
                    <ThemedText style={styles.scanButtonText}>
                      Obtener Identificador de Este Dispositivo
                    </ThemedText>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.thisDeviceButton}
                onPress={getThisDeviceMac}
                disabled={scanning}
              >
                <FontAwesome name="mobile" size={16} color="#FFFFFF" />
                <ThemedText style={styles.scanButtonText}>
                  Usar Este Dispositivo
                </ThemedText>
              </TouchableOpacity>
              
              {/* Opción para introducir MAC manualmente - Mejorada y más prominente */}
              <View style={styles.manualEntryContainer}>
                <ThemedText style={styles.manualEntryHeader}>
                  IMPORTANTE: Ingresa la MAC real de tu dispositivo
                </ThemedText>
                <ThemedText style={styles.manualEntryDescription}>
                  Para que la detección de presencia funcione correctamente, debes ingresar EXACTAMENTE la misma dirección MAC que ves en los ajustes de Bluetooth de tu dispositivo (formato XX:XX:XX:XX:XX:XX)
                </ThemedText>
                <TouchableOpacity 
                  style={styles.manualEntryButtonImproved}
                  onPress={() => setShowManualMacModal(true)}
                >
                  <FontAwesome name="edit" size={20} color="#FFFFFF" />
                  <ThemedText style={styles.manualEntryTextImproved}>
                    INGRESAR MAC REAL DEL BLUETOOTH
                  </ThemedText>
                </TouchableOpacity>
              </View>
            </View>
            
            {/* Lista de dispositivos escaneados */}
            {showDeviceList && devices.length > 0 && (
              <View style={styles.deviceListContainer}>
                <ThemedText type="subtitle">Dispositivos encontrados</ThemedText>
                {devices.map(device => (
                  <TouchableOpacity 
                    key={device.id} 
                    style={styles.deviceItem}
                    onPress={() => selectDevice(device)}
                  >
                    <View style={styles.deviceInfo}>
                      <ThemedText style={styles.deviceName}>
                        {device.name || 'Dispositivo desconocido'}
                      </ThemedText>
                      <ThemedText style={styles.deviceAddress}>
                        {device.macAddress}
                      </ThemedText>
                    </View>
                    <View style={[styles.signalStrength, {
                      backgroundColor: device.rssi > -60 ? '#4CAF50' : 
                                     device.rssi > -80 ? '#FFC107' : '#F44336'
                    }]} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            
            <View style={styles.inputContainer}>
              <ThemedText>Nombre del dispositivo</ThemedText>
              <TextInput
                style={styles.textInput}
                value={deviceName}
                onChangeText={setDeviceName}
                placeholder="Mi Dispositivo"
              />
            </View>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.cancelButton]} 
                onPress={() => {
                  setShowDeviceModal(false);
                  setShowDeviceList(false);
                  if (scanning && bleManager) {
                    try {
                      bleManager.stopDeviceScan();
                    } catch (e) {
                      console.warn('Error al detener escaneo:', e);
                    }
                  }
                }}
              >
                <ThemedText style={styles.buttonText}>Cancelar</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.modalButton, styles.saveButton]} 
                onPress={handleUpdateDevice}
                disabled={!macAddress}
              >
                <ThemedText style={styles.buttonText}>Guardar</ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>
        </View>
      </Modal>

      {/* Modal personalizado para ingresar MAC manualmente (compatible con todas las plataformas) */}
      <Modal
        visible={showManualMacModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowManualMacModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.manualMacContainer}>
            <ThemedText style={styles.manualMacTitle}>Ingresa la dirección MAC de Bluetooth</ThemedText>
            
            <ThemedText style={styles.manualMacDescription}>
              Introduce la dirección MAC que ves en los ajustes de Bluetooth de tu dispositivo.
            </ThemedText>
            
            <TextInput
              style={styles.manualMacInput}
              placeholder="XX:XX:XX:XX:XX:XX"
              value={manualMacInput}
              onChangeText={(text) => {
                setManualMacInput(text);
                setManualMacError('');
              }}
              autoCapitalize="characters"
              maxLength={17}
            />
            
            {manualMacError ? (
              <ThemedText style={styles.manualMacError}>{manualMacError}</ThemedText>
            ) : null}
            
            <View style={styles.manualMacButtons}>
              <TouchableOpacity 
                style={[styles.manualMacButton, styles.manualMacCancelButton]} 
                onPress={() => setShowManualMacModal(false)}
              >
                <ThemedText style={styles.manualMacButtonText}>Cancelar</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.manualMacButton, styles.manualMacSaveButton]} 
                onPress={saveManualMac}
              >
                <ThemedText style={styles.manualMacButtonText}>Guardar</ThemedText>
              </TouchableOpacity>
            </View>
            
            <View style={styles.manualMacHelper}>
              <FontAwesome name="info-circle" size={16} color="#007BFF" />
              <ThemedText style={styles.manualMacHelperText}>
                Puedes encontrar tu dirección MAC en los ajustes de Bluetooth de tu dispositivo o en la configuración de red.
              </ThemedText>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  loader: {
    marginTop: 50,
  },
  card: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  welcomeText: {
    marginBottom: 16,
  },
  userInfoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  icon: {
    marginRight: 8,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statusActive: {
    backgroundColor: '#4CAF50',
  },
  statusInactive: {
    backgroundColor: '#F44336',
  },
  warningContainer: {
    backgroundColor: '#FFF8E1',
    padding: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  warningText: {
    flex: 1,
    color: '#FF8F00',
  },
  deviceContainer: {
    flexDirection: 'column',
    marginBottom: 12,
  },
  macAddress: {
    marginLeft: 32,
    fontSize: 13,
    color: '#666',
  },
  accessStatusCard: {
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  inactiveStatusCard: {
    backgroundColor: '#FFEBEE',
  },
  statusTitle: {
    fontWeight: 'bold',
    marginBottom: 8,
  },
  accessInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  accessLabel: {
    color: '#616161',
  },
  accessValue: {
    fontWeight: 'bold',
  },
  noRecordsText: {
    textAlign: 'center',
    marginTop: 16,
    color: '#757575',
    fontStyle: 'italic',
  },
  updateDeviceButton: {
    backgroundColor: '#007BFF',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  updateDeviceText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  sectionTitle: {
    marginBottom: 12,
  },
  scheduleCard: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  scheduleHeader: {
    marginBottom: 8,
  },
  scheduleName: {
    fontWeight: 'bold',
  },
  scheduleDetail: {
    marginBottom: 4,
  },
  scheduleDescription: {
    fontStyle: 'italic',
    marginTop: 4,
    color: '#666',
  },
  adminButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    width: '90%',
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: {
    marginBottom: 20,
    textAlign: 'center',
  },
  inputContainer: {
    marginBottom: 16,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  scanButton: {
    backgroundColor: '#007BFF',
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  scanButtonText: {
    color: '#FFFFFF',
    marginLeft: 8,
  },
  deviceListContainer: {
    maxHeight: 200,
    marginVertical: 16,
    paddingHorizontal: 4,
  },
  deviceItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
  },
  deviceInfo: {
    flex: 1,
  },
  deviceName: {
    fontWeight: 'bold',
    fontSize: 14,
  },
  deviceAddress: {
    fontSize: 12,
    color: '#666666',
    marginTop: 2,
  },
  signalStrength: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginLeft: 8,
  },
  noDevicesText: {
    textAlign: 'center',
    marginTop: 20,
    marginBottom: 10,
    fontStyle: 'italic',
    color: '#777777',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  modalButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#9E9E9E',
    marginRight: 8,
  },
  saveButton: {
    backgroundColor: '#4CAF50',
    marginLeft: 8,
  },
  manualEntryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#DDDDDD',
    borderRadius: 8,
  },
  manualEntryText: {
    color: '#555555',
    marginLeft: 8,
  },
  thisDeviceButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  manualEntryContainer: {
    marginTop: 16,
  },
  manualEntryHeader: {
    fontWeight: 'bold',
    color: '#FF5722',
    marginBottom: 8,
  },
  manualEntryDescription: {
    color: '#757575',
    marginBottom: 8,
  },
  manualEntryButtonImproved: {
    backgroundColor: '#FF5722',
    borderRadius: 8,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualEntryTextImproved: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  // Estilos para el modal de ingreso de MAC
  manualMacContainer: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  manualMacTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  manualMacDescription: {
    fontSize: 14,
    color: '#555',
    marginBottom: 16,
    textAlign: 'center',
  },
  manualMacInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 16,
    width: '100%',
    marginBottom: 10,
    textAlign: 'center',
  },
  manualMacError: {
    color: '#FF3B30',
    marginBottom: 10,
    fontSize: 14,
  },
  manualMacButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 10,
  },
  manualMacButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  manualMacCancelButton: {
    backgroundColor: '#f2f2f2',
  },
  manualMacSaveButton: {
    backgroundColor: '#007BFF',
  },
  manualMacButtonText: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#fff',
  },
  manualMacHelper: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    width: '100%',
  },
  manualMacHelperText: {
    fontSize: 12,
    color: '#666',
    marginLeft: 8,
    flex: 1,
  },
});
