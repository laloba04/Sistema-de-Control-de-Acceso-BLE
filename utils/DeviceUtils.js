import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Application from 'expo-application';
import * as Network from 'expo-network';
import { Platform } from 'react-native';
import { Alert } from 'react-native';

// Storage keys
const MAC_ADDRESS_KEY = '@device:mac_address';
const DEVICE_NAME_KEY = '@device:name';
const DEVICE_ID_KEY = '@device:unique_id';
const MANUAL_MAC_KEY = '@device:manual_mac';
const MAC_TYPE_KEY = '@device:mac_type'; // 'real' o 'simulated'

/**
 * Gets the device's MAC address - either from storage or real if available
 */
export const getDeviceMacAddress = async () => {
  try {
    // First check if a manually entered MAC exists (highest priority)
    const manualMAC = await AsyncStorage.getItem(MANUAL_MAC_KEY);
    if (manualMAC) {
      console.log('✅ Usando dirección MAC ingresada manualmente:', manualMAC);
      await AsyncStorage.setItem(MAC_TYPE_KEY, 'real');
      await AsyncStorage.setItem(MAC_ADDRESS_KEY, manualMAC);
      return manualMAC;
    }

    // Si no tenemos una MAC manual, intentar obtener la MAC real
    // Nota: Debido a restricciones de privacidad, esto sólo funcionará en versiones antiguas de Android
    try {
      if (Platform.OS === 'android' && parseInt(Platform.Version, 10) < 10) {
        // Solo intentamos en Android < 10
        const networkInfo = await Network.getNetworkStateAsync();
        if (networkInfo && networkInfo.type === Network.NetworkStateType.WIFI) {
          // En algunos dispositivos antiguos, podríamos obtener la MAC real
          // Esta opción se mantiene sólo para compatibilidad con versiones antiguas
          console.log('Intentando obtener MAC real en dispositivo Android antiguo');
        }
      }
    } catch (networkError) {
      console.log('No se pudo obtener MAC real:', networkError);
    }
    
    // Check if a MAC was previously stored
    const storedMAC = await AsyncStorage.getItem(MAC_ADDRESS_KEY);
    if (storedMAC) {
      const macType = await AsyncStorage.getItem(MAC_TYPE_KEY) || 'unknown';
      console.log(`⚠️ Usando dirección MAC almacenada (${macType}):`, storedMAC);
      return storedMAC;
    }

    // Si llegamos aquí, no tenemos ninguna MAC - solicitar ingreso manual
    console.log('⚠️ No se encontró dirección MAC. El usuario debe ingresarla manualmente.');
    Alert.alert(
      "Dirección MAC Requerida",
      "Para usar esta aplicación correctamente, necesitamos la dirección MAC real de tu dispositivo. " +
      "Por favor, ingresa la dirección MAC de tu dispositivo en la configuración. Puedes encontrarla siguiendo las instrucciones que se muestran en pantalla.",
      [
        { text: "OK", onPress: () => console.log("Alerta MAC cerrada") }
      ]
    );
    
    // Regresamos una MAC temporal claramente identificable como inválida
    const tempMAC = "00:00:00:00:00:00";
    await AsyncStorage.setItem(MAC_TYPE_KEY, 'invalid');
    await AsyncStorage.setItem(MAC_ADDRESS_KEY, tempMAC);
    return tempMAC;
  } catch (error) {
    console.error('❌ Error en getDeviceMacAddress:', error);
    return "00:00:00:00:00:00";
  }
};

/**
 * Save a manually entered MAC address
 * This is separate from auto-generated MACs and has higher priority
 */
export const setManualMacAddress = async (macAddress) => {
  try {
    if (!macAddress) return false;
    
    if (!isValidMacFormat(macAddress)) {
      Alert.alert(
        "Formato incorrecto",
        "La dirección MAC debe tener el formato XX:XX:XX:XX:XX:XX donde X es un dígito hexadecimal (0-9, A-F)",
        [{ text: "OK" }]
      );
      return false;
    }
    
    // Standardize format (uppercase)
    const formattedMac = macAddress.toUpperCase();
    
    // Save to storage in both keys for backward compatibility
    await AsyncStorage.setItem(MANUAL_MAC_KEY, formattedMac);
    await AsyncStorage.setItem(MAC_ADDRESS_KEY, formattedMac);
    await AsyncStorage.setItem(MAC_TYPE_KEY, 'real');
    
    console.log(`✅ MAC Address real guardada con éxito: ${formattedMac}`);
    
    Alert.alert(
      "MAC Guardada",
      `Tu dirección MAC ${formattedMac} ha sido guardada correctamente.`,
      [{ text: "OK" }]
    );
    
    return true;
  } catch (error) {
    console.error('Error saving manual MAC address:', error);
    Alert.alert("Error", "No se pudo guardar la dirección MAC. Por favor intenta de nuevo.");
    return false;
  }
};

/**
 * Check if user has manually entered a MAC address
 */
export const hasManualMacAddress = async () => {
  try {
    const manualMAC = await AsyncStorage.getItem(MANUAL_MAC_KEY);
    return !!manualMAC;
  } catch (error) {
    console.error('Error checking for manual MAC address:', error);
    return false;
  }
};

/**
 * Check if stored MAC address is real or simulated
 */
export const checkMacAddressType = async () => {
  try {
    const macType = await AsyncStorage.getItem(MAC_TYPE_KEY);
    return macType === 'real' ? 'real' : (macType === 'invalid' ? 'invalid' : 'unknown');
  } catch (error) {
    console.error('Error checking MAC address type:', error);
    return 'unknown';
  }
};

/**
 * Get device name - either the actual device name or a stored custom name
 */
export const getDeviceName = async () => {
  try {
    // First check if a name was manually set
    const storedName = await AsyncStorage.getItem(DEVICE_NAME_KEY);
    if (storedName) {
      return storedName;
    }
    
    // Otherwise use the device name from expo-device
    const deviceName = Device.deviceName || Device.modelName || 'Unknown Device';
    
    // Save this name for future use
    await AsyncStorage.setItem(DEVICE_NAME_KEY, deviceName);
    
    return deviceName;
  } catch (error) {
    console.error('Error getting device name:', error);
    return 'Unknown Device';
  }
};

/**
 * Save a device name to storage
 */
export const setDeviceNameInStorage = async (name) => {
  try {
    if (!name) return false;
    await AsyncStorage.setItem(DEVICE_NAME_KEY, name);
    return true;
  } catch (error) {
    console.error('Error saving device name:', error);
    return false;
  }
};

/**
 * Get a unique device identifier
 */
export const getDeviceUniqueId = async () => {
  try {
    // First check if we've already generated and stored an ID
    const storedId = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (storedId) {
      return storedId;
    }
    
    // Try to get a platform-specific ID
    let deviceId;
    
    if (Platform.OS === 'ios') {
      deviceId = await Application.getIosIdForVendorAsync();
    } else {
      deviceId = await Application.androidId;
    }
    
    // If we couldn't get a platform ID, create one
    if (!deviceId) {
      deviceId = 'device-' + Date.now() + '-' + Math.random().toString(36).substring(2, 15);
    }
    
    // Store for future use
    await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
    
    return deviceId;
  } catch (error) {
    console.error('Error getting device ID:', error);
    
    // If all else fails, generate a random ID
    const fallbackId = 'device-' + Date.now() + '-' + Math.random().toString(36).substring(2, 15);
    return fallbackId;
  }
};

/**
 * Clear all stored device information
 * Useful for testing or when user wants to reset
 */
export const clearDeviceInfo = async () => {
  try {
    await AsyncStorage.multiRemove([MAC_ADDRESS_KEY, DEVICE_NAME_KEY, DEVICE_ID_KEY, MANUAL_MAC_KEY]);
    return true;
  } catch (error) {
    console.error('Error clearing device info:', error);
    return false;
  }
};

/**
 * Get complete device information
 */
export const getCompleteDeviceInfo = async () => {
  const [macAddress, deviceName, deviceId] = await Promise.all([
    getDeviceMacAddress(),
    getDeviceName(),
    getDeviceUniqueId()
  ]);
  
  const macType = await checkMacAddressType();
  const hasManualMac = await hasManualMacAddress();
  
  return {
    macAddress,
    deviceName,
    deviceId,
    platform: Platform.OS,
    osVersion: Platform.Version,
    deviceType: Device.deviceType,
    brand: Device.brand,
    modelName: Device.modelName,
    isTablet: Device.isTablet || false,
    hasManualMac,
    macAddressType: macType, // 'real', 'invalid', o 'unknown'
    timestamp: new Date().toISOString(),
    // Información adicional para debugging
    requiresManualMac: Platform.OS === 'ios' || (Platform.OS === 'android' && parseInt(Platform.Version, 10) >= 10)
  };
};

/**
 * Validate MAC address format
 */
export const isValidMacFormat = (mac) => {
  if (!mac) return false;
  const macRegex = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
  return macRegex.test(mac);
};

/**
 * Muestra un mensaje al usuario explicando por qué necesitamos la dirección MAC
 * e instrucciones para encontrarla
 */
export const showMacAddressInstructions = () => {
  Alert.alert(
    "¿Cómo encontrar tu dirección MAC?",
    "La dirección MAC es un identificador único de 12 dígitos con formato XX:XX:XX:XX:XX:XX\n\n" +
    "Para encontrarla:\n\n" +
    "En Android:\n" +
    "1. Ve a Configuración > Acerca del teléfono > Estado\n" +
    "2. Busca 'Dirección MAC WiFi' o 'Dirección MAC'\n\n" +
    "En iPhone/iPad:\n" +
    "1. Ve a Configuración > General > Acerca de\n" +
    "2. Busca 'Dirección WiFi' o 'Dirección Bluetooth'\n\n" +
    "O consulta en la configuración de tu router para ver la lista de dispositivos conectados.",
    [{ text: "Entendido" }]
  );
};

/**
 * Check if Bluetooth is likely to be available based on platforms and modules
 */
export const checkBluetoothAvailability = async () => {
  try {
    // Check if we're on a platform that supports Bluetooth
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      return { available: false, reason: 'Unsupported platform' };
    }
    
    // Try to dynamically import the BLE modules
    try {
      const { NativeModules } = require('react-native');
      
      // Check for required native modules
      const requiredModules = ['BleClientManager', 'BleModule'];
      const missingModules = requiredModules.filter(module => !NativeModules[module]);
      
      if (missingModules.length > 0) {
        return { 
          available: false, 
          reason: `Missing native modules: ${missingModules.join(', ')}` 
        };
      }
      
      return { available: true };
    } catch (error) {
      return { available: false, reason: `Error checking modules: ${error.message}` };
    }
  } catch (error) {
    console.error('Error in checkBluetoothAvailability:', error);
    return { available: false, reason: 'Unexpected error' };
  }
};

/**
 * Verifica si la funcionalidad BLE está disponible en la plataforma actual
 * @returns {boolean} true si BLE está disponible
 */
export const isBleAvailable = () => {
  try {
    // Verificar que estamos en una plataforma compatible
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
      console.log(`BLE no compatible con la plataforma: ${Platform.OS}`);
      return false;
    }
    
    // Intentar importar el módulo BLE dinámicamente
    let BleManager;
    try {
      BleManager = require('react-native-ble-plx').BleManager;
    } catch (e) {
      console.log('Módulo BLE no encontrado:', e.message);
      return false;
    }
    
    // Verificar si el objeto BleManager está disponible
    if (!BleManager) {
      console.log('BleManager no está disponible');
      return false;
    }
    
    return true;
  } catch (error) {
    console.warn('Error al verificar disponibilidad de BLE:', error);
    return false;
  }
};

/**
 * Obtiene información del dispositivo actual
 * @returns {Promise<Object>} Información del dispositivo
 */
export const getDeviceInfo = async () => {
  try {
    const deviceName = await Device.getDeviceNameAsync() || 'Dispositivo desconocido';
    const deviceType = await Device.getDeviceTypeAsync();
    const isTablet = deviceType === Device.DeviceType.TABLET;
    const deviceId = await Device.getUniqueIdAsync() || 'unknown-device';
    const modelName = Device.modelName || 'Unknown model';
    const brand = Device.brand || 'Unknown brand';
    const osVersion = Device.osVersion || 'Unknown OS';
    const platform = Platform.OS;
    
    // Usar la MAC almacenada o la que el usuario ingresó manualmente
    const macAddress = await getDeviceMacAddress();
    const hasManualMac = await hasManualMacAddress();
    const macType = await checkMacAddressType();

    // Devolver toda la información recopilada
    return {
      deviceName,
      deviceId,
      modelName,
      brand,
      isTablet,
      deviceType,
      platform,
      osVersion,
      macAddress,
      hasManualMac,
      macAddressType: macType,
      timestamp: new Date().toISOString()
    };
  } catch (error) {
    console.error('Error al obtener información del dispositivo:', error);
    return {
      deviceName: 'Error Device',
      deviceId: 'error-device',
      macAddress: '00:00:00:00:00:00',
      hasManualMac: false,
      macAddressType: 'invalid',
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
};

/**
 * Generate a random MAC address for testing purposes
 * Esta función crea una dirección MAC aleatoria claramente identificable como simulada
 * @returns {string} Una dirección MAC simulada en formato XX:XX:XX:XX:XX:XX
 */
export const generateRandomMacForTesting = () => {
  // Usar prefijo SIM para indicar claramente que es una MAC simulada
  const prefix = 'SI:MU:LA';
  
  // Generar los últimos 3 bytes aleatoriamente
  const bytes = [];
  for (let i = 0; i < 3; i++) {
    const byte = Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase();
    bytes.push(byte);
  }
  
  const randomPart = bytes.join(':');
  const simulatedMac = `${prefix}:${randomPart}`;
  
  // Almacenar esta MAC como 'simulada' para que la aplicación sepa que no es real
  AsyncStorage.setItem(MAC_TYPE_KEY, 'simulated').catch(error => {
    console.error('Error storing MAC type:', error);
  });
  
  console.log('⚠️ Generada dirección MAC simulada para pruebas:', simulatedMac);
  
  return simulatedMac;
};

export default {
  getDeviceInfo,
  getDeviceMacAddress,
  setManualMacAddress,
  hasManualMacAddress,
  checkMacAddressType,
  isBleAvailable,
  checkBluetoothAvailability
};