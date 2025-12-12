// Import the TabItem interface from TabPreferencesTypes
import { db, auth } from './config';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp, 
  onSnapshot,
  setDoc,
  writeBatch,
  startAt,
  endAt,
  limit,
  DocumentData,
  QueryDocumentSnapshot,
  DocumentReference,
  DocumentSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { TabItem } from '../context/TabPreferencesTypes';

// TypeScript interfaces
export interface UserProfile {
  id: string;
  uid?: string; // Added to match Types.ts
  firstName?: string;
  lastName?: string;
  displayName?: string | null;
  email: string | null | undefined; // Make it match Types.ts exactly
  role?: 'employee' | 'manager' | 'admin';
  phone?: string;
  photoURL?: string | null;
  macAddress?: string;
  deviceName?: string;
  createdAt?: any;
  updatedAt?: any;
}

// TeamMember interface to match what's used in schedule-management
export interface TeamMember {
  id: string;
  displayName?: string;
  email?: string | null | undefined;
  role?: string;
}

/* Rest of the existing file content... */

/**
 * Retrieve user's tab preferences from Firestore
 * @param userId - User ID to get preferences for
 * @returns The tab preferences array or null if not found
 */
export const getTabPreferences = async (userId: string): Promise<TabItem[] | null> => {
  if (!userId) {
    console.error('getTabPreferences: userId is required');
    return null;
  }
  
  try {
    const userPrefsRef = doc(db, 'userPreferences', userId);
    const userPrefsDoc = await getDoc(userPrefsRef);
    
    if (userPrefsDoc.exists() && userPrefsDoc.data().tabs) {
      return userPrefsDoc.data().tabs as TabItem[];
    }
    
    return null;
  } catch (error) {
    console.error('Error retrieving tab preferences:', error);
    throw error;
  }
};

/**
 * Save user's tab preferences to Firestore
 * @param userId - User ID to save preferences for
 * @param tabsData - Tabs preferences array to save
 * @returns Success status
 */
export const saveTabPreferences = async (userId: string, tabsData: TabItem[]): Promise<boolean> => {
  if (!userId || !tabsData) {
    console.error('saveTabPreferences: userId and tabsData are required');
    return false;
  }
  
  try {
    const userPrefsRef = doc(db, 'userPreferences', userId);
    
    // Get existing preferences to merge if they exist
    const userPrefsDoc = await getDoc(userPrefsRef);
    
    if (userPrefsDoc.exists()) {
      // Update existing document with new tabs data
      await updateDoc(userPrefsRef, { 
        tabs: tabsData,
        updatedAt: serverTimestamp()
      });
    } else {
      // Create new preferences document
      await setDoc(userPrefsRef, {
        tabs: tabsData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    
    return true;
  } catch (error) {
    console.error('Error saving tab preferences:', error);
    throw error;
  }
};
