import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, updateDoc, serverTimestamp, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/firebase/config';

interface TokenRegistrationResult {
  success: boolean;
  token?: string;
  error?: string;
}

export const setupPushNotificationsForUser = async (userId: string): Promise<TokenRegistrationResult> => {
  try {
    // Register for push notifications
    const result = await registerForPushNotificationsAsync();
    
    if (result.success && result.token) {
      // Store token for user in Firestore
      await storeTokenInFirestore(userId, result.token);
      console.log('Push notification setup completed for user:', userId);
      return { success: true, token: result.token };
    } else {
      console.warn('Failed to register for push notifications:', result.error);
      return { success: false, error: result.error };
    }
  } catch (error) {
    console.error('Error setting up push notifications:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
};

const registerForPushNotificationsAsync = async (): Promise<TokenRegistrationResult> => {
  try {
    // Check if we're on a physical device
    if (!Device.isDevice) {
      return { success: false, error: 'Must use physical device for Push Notifications' };
    }

    // Check for existing permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    // Request permissions if not already granted
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return { success: false, error: 'Permission not granted for push notifications' };
    }

    // Get the token
    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: '1528769c-60c6-4491-86d8-371ef5f52a8c'
    });

    if (!tokenData.data) {
      return { success: false, error: 'Failed to get push token' };
    }

    const token = tokenData.data;
    
    // Store token locally
    await AsyncStorage.setItem('pushToken', token);
    
    console.log('Push token obtained:', token);
    return { success: true, token };

  } catch (error) {
    console.error('Error registering for push notifications:', error);
    return { 
      success: false, 
      error: error instanceof Error ? error.message : 'Unknown registration error' 
    };
  }
};

const storeTokenInFirestore = async (userId: string, token: string): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    
    // Check if user document exists
    const userDoc = await getDoc(userRef);
    
    if (userDoc.exists()) {
      // Update existing document
      await updateDoc(userRef, {
        pushToken: token,
        tokenUpdatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp()
      });
    } else {
      // Create new document
      await setDoc(userRef, {
        pushToken: token,
        tokenUpdatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp()
      });
    }
    
    console.log('Token stored in Firestore for user:', userId);
  } catch (error) {
    console.error('Error storing token in Firestore:', error);
    throw error;
  }
};
