// Adapters for converting between Firestore interfaces and local interfaces
import { 
  UserProfile as FirestoreUserProfile,
  WorkGroup as FirestoreWorkGroup, 
  WorkSchedule as FirestoreWorkSchedule,
  AccessLog as FirestoreAccessLog 
} from '../firebase/firestore';

// Local interfaces
export interface UserProfile {
  displayName?: string;
  email?: string;
  role?: string;
  department?: string;
  macAddress?: string;
  deviceName?: string;
}

export interface WorkGroup {
  id: string;
  name: string;
  description: string;
  managerId: string;
  members: string[];
  isManager?: boolean;
}

export interface WorkSchedule {
  id: string;
  groupId: string;
  groupName?: string;
  weekDays: number[];
  startTime: any;
  endTime: any;
  isRecurring: boolean;
  description: string;
}

// Adapter functions
export function adaptFirestoreUserProfile(firestoreProfile: FirestoreUserProfile | null): UserProfile | null {
  if (!firestoreProfile) return null;
  
  return {
    displayName: firestoreProfile.displayName || undefined,
    email: firestoreProfile.email || undefined,
    role: firestoreProfile.role || undefined,
    department: undefined, // Not in Firestore model
    macAddress: firestoreProfile.macAddress,
    deviceName: firestoreProfile.deviceName
  };
}

export function adaptFirestoreWorkGroup(firestoreGroup: FirestoreWorkGroup): WorkGroup {
  return {
    id: firestoreGroup.id,
    name: firestoreGroup.name,
    description: firestoreGroup.description || '',
    managerId: firestoreGroup.createdBy, // Using createdBy as managerId
    members: firestoreGroup.members,
    isManager: false // This will need to be set separately
  };
}

export function adaptFirestoreWorkSchedule(firestoreSchedule: FirestoreWorkSchedule): WorkSchedule {
  // Convert days from strings to numbers
  const weekDays = firestoreSchedule.days.map(day => {
    const dayMap: { [key: string]: number } = {
      'sunday': 0, 'monday': 1, 'tuesday': 2, 'wednesday': 3, 
      'thursday': 4, 'friday': 5, 'saturday': 6
    };
    return dayMap[day.toLowerCase()] || 0;
  });
  
  return {
    id: firestoreSchedule.id,
    groupId: firestoreSchedule.groupId,
    groupName: undefined, // Not in Firestore model
    weekDays,
    startTime: firestoreSchedule.startDate, // Using startDate as startTime
    endTime: firestoreSchedule.endDate, // Using endDate as endTime
    isRecurring: true, // Assuming all schedules are recurring
    description: firestoreSchedule.description || ''
  };
}
