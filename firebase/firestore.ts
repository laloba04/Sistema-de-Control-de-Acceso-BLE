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

// Define TabItem interface locally
interface TabItem {
  id: string;
  title: string;
  icon?: string;
  order?: number;
  visible?: boolean;
  [key: string]: any;
}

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
  phoneNumber?: string; // Added for edit-profile component
  bio?: string; // Added for edit-profile component
  position?: string; // Added for edit-profile component
  department?: string; // Added for department field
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

export interface WorkGroup {
  id: string;
  name: string;
  description?: string;
  members: string[]; // Array of user IDs
  admins: string[];  // Array of admin user IDs
  createdBy: string;
  createdAt: any;
  updatedAt: any;
}

export interface WorkSchedule {
  id: string;
  title: string;
  description?: string;
  groupId: string;
  startDate: any;
  endDate: any;
  days: string[];
  createdBy: string;
  createdAt: any;
  updatedAt: any;
}

export interface AccessLog {
  id: string;
  userId: string;
  userName?: string;
  scheduleId?: string;
  scheduleName?: string;
  timestamp: any;
  checkInTimestamp?: any;
  checkOutTimestamp?: any;
  checkInMethod?: string;
  checkOutMethod?: string;
  status: 'pending' | 'present' | 'absent' | 'late';
}

// Export Firestore instance for direct access if needed
// Export Firestore instance for direct access if needed
export { db, auth };

// User Profiles
export const createUserProfile = async (userId: string, userData: Partial<UserProfile>): Promise<boolean> => {
  try {
    const userDocRef = doc(db, 'userProfiles', userId);
    // Include timestamps and ensure role defaulting
    const dataToSave: Partial<UserProfile> & { updatedAt: any, createdAt?: any } = {
      ...userData,
      updatedAt: serverTimestamp(),
      role: userData.role || 'employee'
    };
    
    // For new users, add a createdAt field
    const userDoc = await getDoc(userDocRef);
    if (!userDoc.exists()) {
      dataToSave.createdAt = serverTimestamp();
    }
    
    await setDoc(userDocRef, dataToSave, { merge: true });
    return true;
  } catch (error) {
    console.error('Error creating/updating user profile:', error);
    throw error;
  }
};

/**
 * Updates the MAC address and Bluetooth device name of a user
 */
export const updateUserMacAddress = async (userId: string, macAddress: string, deviceName: string): Promise<boolean> => {
  try {
    const userDocRef = doc(db, 'userProfiles', userId);
    await updateDoc(userDocRef, {
      macAddress,
      deviceName,
      updatedAt: serverTimestamp()
    });
    return true;
  } catch (error) {
    console.error('Error updating user MAC address:', error);
    throw error;
  }
};

/**
 * Checks if a MAC address already exists in the database
 */
export const checkMacAddressExists = async (macAddress: string): Promise<boolean> => {
  try {
    const usersRef = collection(db, 'userProfiles');
    const q = query(usersRef, where('macAddress', '==', macAddress));
    const querySnapshot = await getDocs(q);
    return !querySnapshot.empty;
  } catch (error) {
    console.error('Error checking MAC address:', error);
    throw error;
  }
};

/**
 * Gets all work groups that a user is a member of
 */
export const getUserWorkGroups = async (userId: string): Promise<WorkGroup[]> => {
  try {
    const groupsRef = collection(db, 'workGroups');
    const memberQuery = query(groupsRef, where('members', 'array-contains', userId));
    const querySnapshot = await getDocs(memberQuery);
    
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as WorkGroup));
  } catch (error) {
    console.error('Error getting user work groups:', error);
    throw error;
  }
};

/**
 * Gets all active schedules for a user based on their work groups
 */
export const getUserActiveSchedules = async (userId: string): Promise<WorkSchedule[]> => {
  try {
    const userGroups = await getUserWorkGroups(userId);
    const groupIds = userGroups.map(group => group.id);
    
    if (groupIds.length === 0) {
      return [];
    }
    
    const schedulesRef = collection(db, 'workSchedules');
    let allSchedules: WorkSchedule[] = [];
    
    // Query schedules for each group (Firebase doesn't support 'in' operator for array fields)
    for (const groupId of groupIds) {
      const q = query(
        schedulesRef, 
        where('groupId', '==', groupId),
        where('endDate', '>=', new Date())
      );
      
      const querySnapshot = await getDocs(q);
      const groupSchedules = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as WorkSchedule));
      
      allSchedules = [...allSchedules, ...groupSchedules];
    }
    
    return allSchedules;
  } catch (error) {
    console.error('Error getting user active schedules:', error);
    throw error;
  }
};

/**
 * Subscribe to user access logs
 */
export const subscribeToUserAccessLogs = (userId: string, callback: (logs: AccessLog[]) => void): Unsubscribe => {
  try {
    const accessLogsRef = collection(db, 'accessLogs');
    const q = query(
      accessLogsRef,
      where('userId', '==', userId),
      orderBy('timestamp', 'desc'),
      limit(20)
    );
    
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const logs = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as AccessLog));
      
      callback(logs);
    }, (error) => {
      console.error("Error in subscribeToUserAccessLogs:", error);
    });
    
    return unsubscribe;
  } catch (error) {
    console.error('Error subscribing to user access logs:', error);
    throw error;
  }
};

/**
 * Get user profile by ID
 */
export const getUserProfile = async (userId: string): Promise<UserProfile | null> => {
  try {
    const userDocRef = doc(db, 'userProfiles', userId);
    const userDoc = await getDoc(userDocRef);
    
    if (userDoc.exists()) {
      const userData = userDoc.data();
      return {
        id: userDoc.id,
        ...userData,
      } as UserProfile;
    }
    
    return null;
  } catch (error) {
    console.error('Error getting user profile:', error);
    throw error;
  }
};

/**
 * Add a team member to a team
 */
export const addTeamMember = async (teamId: string, userId: string): Promise<{ success: boolean, alreadyMember?: boolean }> => {
  try {
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (!teamDoc.exists()) {
      throw new Error('Team not found');
    }
    
    const teamData = teamDoc.data();
    const members = teamData.members || [];
    
    // Check if user is already a member
    if (members.includes(userId)) {
      return { success: true, alreadyMember: true };
    }
    
    // Add the user to the team members
    await updateDoc(teamRef, {
      members: [...members, userId],
      memberCount: members.length + 1
    });
    
    return { success: true };
  } catch (error) {
    console.error('Error adding team member:', error);
    throw error;
  }
};

/**
 * Get team or work group members
 */
export const getTeamMembers = async (teamId: string): Promise<TeamMember[]> => {
  try {
    // Primero intentamos en la colección 'teams'
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    // Si no existe en 'teams', intentamos en 'workGroups'
    if (!teamDoc.exists()) {
      const workGroupRef = doc(db, 'workGroups', teamId);
      const workGroupDoc = await getDoc(workGroupRef);
      
      if (!workGroupDoc.exists()) {
        throw new Error('Team not found');
      }
      
      const workGroupData = workGroupDoc.data();
      const memberIds = workGroupData.members || [];
      return await fetchTeamMemberDetails(memberIds);
    }
    
    const teamData = teamDoc.data();
    const memberIds = teamData.members || [];
    return await fetchTeamMemberDetails(memberIds);
  } catch (error) {
    console.error('Error getting team members:', error);
    throw error;
  }
};

/**
 * Helper function to fetch member details from their IDs
 */
const fetchTeamMemberDetails = async (memberIds: string[]): Promise<TeamMember[]> => {
  try {
    if (memberIds.length === 0) {
      return [];
    }
    
    const members: TeamMember[] = [];
    
    // Get user profiles for each member
    for (const memberId of memberIds) {
      const userProfile = await getUserProfile(memberId);
      if (userProfile) {
        members.push({
          id: userProfile.id,
          displayName: userProfile.displayName || `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim(),
          email: userProfile.email,
          role: userProfile.role
        });
      }
    }
    
    return members;
  } catch (error) {
    console.error('Error getting team members:', error);
    throw error;
  }
};

/**
 * Get teams or work groups directly
 */
export const getTeamDirectly = async (teamId: string): Promise<WorkGroup | null> => {
  try {
    // Primero intentamos buscar en la colección 'teams'
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (teamDoc.exists()) {
      return {
        id: teamDoc.id,
        ...teamDoc.data()
      } as WorkGroup;
    }
    
    // Si no se encuentra, intentamos en 'workGroups' para compatibilidad con código antiguo
    const workGroupRef = doc(db, 'workGroups', teamId);
    const workGroupDoc = await getDoc(workGroupRef);
    
    if (workGroupDoc.exists()) {
      return {
        id: workGroupDoc.id,
        ...workGroupDoc.data()
      } as WorkGroup;
    }
    
    return null;
  } catch (error) {
    console.error('Error getting team:', error);
    throw error;
  }
};

/**
 * Get work group schedules
 */
export const getWorkGroupSchedules = async (groupId: string): Promise<WorkSchedule[]> => {
  try {
    const schedulesRef = collection(db, 'workSchedules');
    const q = query(schedulesRef, where('groupId', '==', groupId));
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as WorkSchedule));
  } catch (error) {
    console.error('Error getting work group schedules:', error);
    throw error;
  }
};

/**
 * Create a work schedule
 */
export const createWorkSchedule = async (scheduleData: Partial<WorkSchedule>): Promise<string> => {
  try {
    const schedulesRef = collection(db, 'workSchedules');
    const dataToSave = {
      ...scheduleData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(schedulesRef, dataToSave);
    return docRef.id;
  } catch (error) {
    console.error('Error creating work schedule:', error);
    throw error;
  }
};

/**
 * Delete a work group schedule
 */
export const deleteWorkGroupSchedule = async (scheduleId: string): Promise<boolean> => {
  try {
    const scheduleRef = doc(db, 'workSchedules', scheduleId);
    await deleteDoc(scheduleRef);
    return true;
  } catch (error) {
    console.error('Error deleting work schedule:', error);
    throw error;
  }
};

/**
 * Interface for conversation data
 */
export interface Conversation {
  id: string;
  participants: string[];
  lastMessage?: {
    text: string;
    sender: string;
    timestamp: any;
  };
  createdAt: any;
  updatedAt: any;
  readBy?: string[];
  archived?: boolean;
  name?: string;
  isGroupChat?: boolean;
}

/**
 * Get user conversations
 */
export const getUserConversations = async (userId: string): Promise<Conversation[]> => {
  try {
    const q = query(
      collection(db, 'conversations'), 
      where('participants', 'array-contains', userId)
    );
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Conversation));
  } catch (error) {
    console.error('Error getting user conversations:', error);
    throw error;
  }
};

/**
 * Subscribe to user conversations
 */
export const subscribeToConversations = (userId: string, callback: (conversations: Conversation[]) => void): Unsubscribe => {
  try {
    const q = query(
      collection(db, 'conversations'), 
      where('participants', 'array-contains', userId),
      orderBy('updatedAt', 'desc')
    );
    
    return onSnapshot(q, (querySnapshot) => {
      const conversations = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Conversation));
      
      callback(conversations);
    }, (error) => {
      console.error('Error in conversation subscription:', error);
    });
  } catch (error) {
    console.error('Error subscribing to conversations:', error);
    return () => {}; // Return a dummy unsubscribe function on error
  }
};

// Schedule subscription
export const subscribeToSchedules = (userId: string, callback: (schedules: any[]) => void): Unsubscribe => {
  try {
    const q = query(
      collection(db, 'workSchedules'), 
      where('userId', '==', userId),
      orderBy('startTime', 'asc')
    );
    
    return onSnapshot(q, (snapshot) => {
      try {
        const schedules = snapshot.docs.map(doc => {
          // Get the document data
          const data = doc.data();
          
          // Create a safe version of the data with the id added
          return {
            id: doc.id,
            title: data.title || '',
            description: data.description || '',
            location: data.location || '',
            startTime: data.startTime || '',
            endTime: data.endTime || '',
            isRecurring: Boolean(data.isRecurring),
            weekDays: Array.isArray(data.weekDays) ? data.weekDays : [],
            groupId: data.groupId || undefined,
            groupName: data.groupName || undefined,
            ...data // Include any other fields
          };
        });
        
        // Log the result for debugging
        console.log(`Subscribed to ${schedules.length} schedules for user ${userId}`);
        
        callback(schedules);
      } catch (err) {
        console.error('Error processing schedule documents:', err);
        callback([]);
      }
    }, (error) => {
      console.error('Error in schedules subscription:', error);
      callback([]);
    });
  } catch (error) {
    console.error('Failed to set up schedules subscription:', error);
    callback([]);
    // Return a dummy unsubscribe function
    return () => {};
  }
};

// Notifications subscription
export const subscribeToNotifications = (userId: string, callback: (notifications: any[]) => void): Unsubscribe => {
  const q = query(
    collection(db, 'notifications'), 
    where('recipientId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snapshot) => {
    const notifications = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    callback(notifications);
  }, (error) => {
    console.error('Error in notifications subscription:', error);
    callback([]);
  });
};

// Get user friends
export const getUserFriends = async (userId: string): Promise<any[]> => {
  try {
    const friendsQuery = query(
      collection(db, 'userFriends'),
      where('userId', '==', userId)
    );
    
    const snapshot = await getDocs(friendsQuery);
    const friendIds = snapshot.docs.map(doc => doc.data().friendId);
    
    // Get the user profiles for these friends
    const friendProfiles = [];
    for (const friendId of friendIds) {
      const profile = await getUserProfile(friendId);
      if (profile) {
        // Don't add duplicate id property, as profile already has id
        friendProfiles.push(profile);
      }
    }
    
    return friendProfiles;
  } catch (error) {
    console.error('Error getting user friends:', error);
    return [];
  }
};

// Get pending friend requests
export const getPendingFriendRequests = async (userId: string): Promise<any[]> => {
  try {
    const requestsQuery = query(
      collection(db, 'friendRequests'),
      where('recipientId', '==', userId),
      where('status', '==', 'pending')
    );
    
    const snapshot = await getDocs(requestsQuery);
    const requests = [];
    
    for (const requestDoc of snapshot.docs) {
      const request = requestDoc.data();
      const senderProfile = await getUserProfile(request.senderId);
      
      requests.push({
        id: requestDoc.id,
        ...request,
        sender: senderProfile || null
      });
    }
    
    return requests;
  } catch (error) {
    console.error('Error getting pending friend requests:', error);
    return [];
  }
};

// New functions for the schedule-detail.tsx component
export interface Schedule {
  id?: string;
  title: string;
  description?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  status?: string;
  userId?: string;
  groupId?: string;
  groupName?: string;
  isRecurring?: boolean;
  weekDays?: number[];
}

export const getScheduleDetails = async (scheduleId: string): Promise<Schedule | null> => {
  try {
    const scheduleRef = doc(db, 'workSchedules', scheduleId);
    const scheduleDoc = await getDoc(scheduleRef);
    
    if (scheduleDoc.exists()) {
      return {
        id: scheduleDoc.id,
        ...scheduleDoc.data()
      } as Schedule;
    }
    
    return null;
  } catch (error) {
    console.error('Error getting schedule details:', error);
    throw error;
  }
};

export const addWorkSchedule = async (scheduleData: Schedule): Promise<string> => {
  try {
    const schedulesRef = collection(db, 'workSchedules');
    const dataToSave = {
      ...scheduleData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(schedulesRef, dataToSave);
    return docRef.id;
  } catch (error) {
    console.error('Error adding work schedule:', error);
    throw error;
  }
};

export const updateWorkSchedule = async (scheduleId: string, scheduleData: Partial<Schedule>): Promise<boolean> => {
  try {
    const scheduleRef = doc(db, 'workSchedules', scheduleId);
    const dataToUpdate = {
      ...scheduleData,
      updatedAt: serverTimestamp()
    };
    
    await updateDoc(scheduleRef, dataToUpdate);
    return true;
  } catch (error) {
    console.error('Error updating work schedule:', error);
    throw error;
  }
};

export const deleteWorkSchedule = async (scheduleId: string): Promise<boolean> => {
  try {
    const scheduleRef = doc(db, 'workSchedules', scheduleId);
    await deleteDoc(scheduleRef);
    return true;
  } catch (error) {
    console.error('Error deleting work schedule:', error);
    throw error;
  }
};

// Function to get all schedules for a specific date
export const getSchedulesForDate = async (date: string, userId: string): Promise<Schedule[]> => {
  try {
    const schedulesRef = collection(db, 'workSchedules');
    
    // Query for single-day events on this date
    const singleDayQuery = query(
      schedulesRef,
      where('date', '==', date),
      where('userId', '==', userId)
    );
    
    const singleDaySnapshot = await getDocs(singleDayQuery);
    const singleDaySchedules = singleDaySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Schedule));
    
    // Query for recurring events
    const recurringQuery = query(
      schedulesRef,
      where('isRecurring', '==', true),
      where('userId', '==', userId)
    );
    
    const recurringSnapshot = await getDocs(recurringQuery);
    const recurringSchedules = recurringSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Schedule));
    
    // Filter recurring events for this date
    // We need to check if the day of week is in the weekDays array
    const dateObj = new Date(date);
    const dayOfWeek = dateObj.getDay(); // 0-6, Sunday is 0
    
    const matchingRecurringSchedules = recurringSchedules.filter(schedule => 
      schedule.weekDays?.includes(dayOfWeek)
    );
    
    return [...singleDaySchedules, ...matchingRecurringSchedules];
  } catch (error) {
    console.error('Error getting schedules for date:', error);
    return [];
  }
};

// Function to get all schedules for a date range
export const getSchedulesForDateRange = async (startDate: string, endDate: string, userId: string): Promise<Schedule[]> => {
  try {
    const schedulesRef = collection(db, 'workSchedules');
    
    // Query for single-day events in this date range
    const singleDayQuery = query(
      schedulesRef,
      where('date', '>=', startDate),
      where('date', '<=', endDate),
      where('userId', '==', userId)
    );
    
    const singleDaySnapshot = await getDocs(singleDayQuery);
    const singleDaySchedules = singleDaySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Schedule));
    
    // Query for recurring events
    const recurringQuery = query(
      schedulesRef,
      where('isRecurring', '==', true),
      where('userId', '==', userId)
    );
    
    const recurringSnapshot = await getDocs(recurringQuery);
    const recurringSchedules = recurringSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Schedule));
    
    return [...singleDaySchedules, ...recurringSchedules];
  } catch (error) {
    console.error('Error getting schedules for date range:', error);
    return [];
  }
};

// Team creation function
export const createTeam = async (teamData: {
  name: string;
  description?: string;
  managerId: string;
  members?: string[];
  [key: string]: any; // Allow additional properties
}): Promise<string> => {
  try {
    const teamsRef = collection(db, 'teams');
    const members = teamData.members || [teamData.managerId];
    
    // Make sure the manager is in the members list
    if (!members.includes(teamData.managerId)) {
      members.push(teamData.managerId);
    }
    
    // Create clean data object with null instead of undefined
    const cleanData: Record<string, any> = {};
    
    // First add required fields with fallbacks
    cleanData.name = teamData.name || 'Unnamed Team';
    cleanData.description = teamData.description || '';
    cleanData.members = members;
    cleanData.admins = [teamData.managerId];
    cleanData.createdBy = teamData.managerId;
    cleanData.createdAt = serverTimestamp();
    cleanData.updatedAt = serverTimestamp();
    
    // Then add any other fields that aren't undefined
    Object.entries(teamData).forEach(([key, value]) => {
      // Skip fields we've already handled and skip undefined values
      if (['name', 'description', 'members', 'managerId'].includes(key)) {
        return;
      }
      
      if (value !== undefined) {
        cleanData[key] = value;
      }
    });
    
    console.log('Creating team with cleaned data:', JSON.stringify(cleanData, null, 2));
    
    const docRef = await addDoc(teamsRef, cleanData);
    console.log('Team created successfully with ID:', docRef.id);
    return docRef.id;
  } catch (error) {
    console.error('Error creating team:', error);
    throw error;
  }
};

// Function to get teams for a user (alias to make existing code work)
export const getUserTeams = async (userId: string): Promise<any[]> => {
  try {
    const teamsRef = collection(db, 'teams');
    const q = query(teamsRef, where('members', 'array-contains', userId));
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error getting user teams:', error);
    return [];
  }
};

// Function to update a team
export const updateTeam = async (teamId: string, teamData: any): Promise<boolean> => {
  try {
    const teamRef = doc(db, 'teams', teamId);
    await updateDoc(teamRef, {
      ...teamData,
      updatedAt: serverTimestamp()
    });
    return true;
  } catch (error) {
    console.error('Error updating team:', error);
    return false;
  }
};

// Function to get users in a department
export const getUsersInDepartment = async (department: string): Promise<any[]> => {
  try {
    const usersRef = collection(db, 'userProfiles');
    const q = query(usersRef, where('department', '==', department));
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error getting users in department:', error);
    return [];
  }
};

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

// Search users by email
export const searchUsersByEmail = async (searchTerm: string): Promise<any[]> => {
  try {
    // Convert to lowercase for case-insensitive search
    const searchLower = searchTerm.toLowerCase();
    
    // Get a reference to the user profiles collection
    const usersRef = collection(db, 'userProfiles');
    
    // We'll use a simple query for email prefix
    // For a more sophisticated search, you might want to use Firebase extensions or a third-party search service
    const usersQuery = query(
      usersRef,
      orderBy('email'),
      startAt(searchLower),
      endAt(searchLower + '\uf8ff'),
      limit(20)
    );
    
    const snapshot = await getDocs(usersQuery);
    
    // Filter out the current user and format results
    return snapshot.docs
      .map(doc => ({
        id: doc.id,
        ...doc.data()
      } as UserProfile))
      .filter(user => user.email && user.email.toString().toLowerCase().includes(searchLower));
  } catch (error) {
    console.error('Error searching users by email:', error);
    return [];
  }
};

// Send a friend request
export const sendFriendRequest = async (senderId: string, recipientId: string): Promise<boolean> => {
  try {
    // Check if request already exists
    const existingQuery = query(
      collection(db, 'friendRequests'),
      where('senderId', '==', senderId),
      where('recipientId', '==', recipientId)
    );
    
    const existingSnapshot = await getDocs(existingQuery);
    
    if (!existingSnapshot.empty) {
      console.log('Friend request already exists');
      return true; // Request already exists, consider it sent
    }
    
    // Create a new friend request
    await addDoc(collection(db, 'friendRequests'), {
      senderId,
      recipientId,
      status: 'pending',
      createdAt: serverTimestamp()
    });
    
    return true;
  } catch (error) {
    console.error('Error sending friend request:', error);
    throw error;
  }
};
