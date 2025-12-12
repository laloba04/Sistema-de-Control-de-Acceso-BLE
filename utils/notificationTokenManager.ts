import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth } from '../firebase/config';
import { doc, updateDoc, serverTimestamp, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';

/**
 * Save user's push notification token to Firestore
 * @param userId - User ID to save token for
 * @param expoPushToken - Expo push notification token
 * @returns Success status
 */
const saveUserPushTokenToFirestore = async (userId: string, expoPushToken: string): Promise<boolean> => {
  if (!userId || !expoPushToken) {
    console.error('saveUserPushTokenToFirestore: userId and expoPushToken are required');
    return false;
  }
  
  try {
    // Save token to the user's profile
    const userDocRef = doc(db, 'userProfiles', userId);
    
    // First check if user profile exists
    const userDoc = await getDoc(userDocRef);
    
    if (userDoc.exists()) {
      // Update existing document
      await updateDoc(userDocRef, {
        expoPushToken,
        pushTokenUpdatedAt: serverTimestamp()
      });
    } else {
      // Create new user profile if it doesn't exist
      await setDoc(userDocRef, {
        expoPushToken,
        createdAt: serverTimestamp(),
        pushTokenUpdatedAt: serverTimestamp(),
        role: 'employee'  // Default role
      }, { merge: true });
    }
    
    console.log(`Push token saved for user ${userId}: ${expoPushToken}`);
    return true;
  } catch (error) {
    console.error('Error saving push token:', error);
    return false;
  }
};

/**
 * Remove user's push notification token from Firestore
 * @param userId - User ID to remove token for
 * @returns Success status
 */
const removeUserPushToken = async (userId: string): Promise<boolean> => {
  if (!userId) {
    console.error('removeUserPushToken: userId is required');
    return false;
  }
  
  try {
    const userDocRef = doc(db, 'userProfiles', userId);
    
    // Check if user profile exists
    const userDoc = await getDoc(userDocRef);
    
    if (!userDoc.exists()) {
      // If user doesn't exist, nothing to remove
      console.log(`User ${userId} doesn't exist, no token to remove`);
      return true;
    }
    
    // Update existing document
    await updateDoc(userDocRef, {
      expoPushToken: null,
      pushTokenUpdatedAt: serverTimestamp()
    });
    
    console.log(`Push token removed for user ${userId}`);
    return true;
  } catch (error) {
    console.error('Error removing push token:', error);
    return false;
  }
};

export interface TokenRegistrationResult {
  success: boolean;
  token?: string;
  error?: string;
}

/**
 * Register a new push notification token and save it to AsyncStorage and Firestore
 */
export const registerForPushNotificationsAsync = async (): Promise<TokenRegistrationResult> => {
  let token;
  
  if (!Device.isDevice) {
    return {
      success: false,
      error: 'Must use physical device for Push Notifications'
    };
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    
    if (finalStatus !== 'granted') {
      return {
        success: false,
        error: 'Permission not granted for notifications'
      };
    }

    // Get push token
    token = (await Notifications.getExpoPushTokenAsync({
      projectId: "1528769c-60c6-4491-86d8-371ef5f52a8c", // Using the EAS project ID from app.json
    })).data;
    
    // Save token to local storage
    await AsyncStorage.setItem('expoPushToken', token);
    
    // Also save to Firestore if user is logged in
    const currentUser = auth.currentUser;
    if (currentUser) {
      const success = await saveUserPushTokenToFirestore(currentUser.uid, token);
      console.log(`Push token registration result: ${success ? 'Success' : 'Failed'}`);
      console.log(`Token saved for user ${currentUser.uid}: ${token}`);
    }
    
    // Configure notifications for Android
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }
    
    return {
      success: true,
      token
    };
  } catch (error) {
    console.error('Error registering for push notifications:', error);
    return {
      success: false,
      error: 'Failed to register for push notifications'
    };
  }
};

/**
 * Get the current push notification token
 */
export const getPushToken = async (): Promise<string | null> => {
  try {
    return await AsyncStorage.getItem('expoPushToken');
  } catch (error) {
    console.error('Error retrieving push token:', error);
    return null;
  }
};

/**
 * Remove the current push notification token from AsyncStorage and Firestore
 */
export const removePushToken = async (): Promise<boolean> => {
  try {
    await AsyncStorage.removeItem('expoPushToken');
    
    // Also remove from Firestore if user is logged in
    const currentUser = auth.currentUser;
    if (currentUser) {
      await removeUserPushToken(currentUser.uid);
    }
    
    return true;
  } catch (error) {
    console.error('Error removing push token:', error);
    return false;
  }
};
