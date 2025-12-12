import React, { createContext, useState, useEffect, useContext, ReactNode } from 'react';
import { 
  subscribeToNotifications
} from '../firebase/firestore';
import { updateDoc, doc, addDoc, collection, serverTimestamp } from 'firebase/firestore'; 
import { db } from '../firebase/config';
import { markNotificationAsRead as markNotificationAsReadInGlobalState } from '../utils/globalState';
import { useAuth } from './AuthContext';

// Define interfaces for TypeScript
interface User {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}

interface Notification {
  id: string;
  type?: string;
  title?: string;
  message?: string;
  read: boolean;
  recipientId?: string;
  senderId?: string;
  createdAt: Date | any;
  sender?: {
    displayName?: string;
    email?: string;
    photoURL?: string;
  } | null;
  metadata?: Record<string, any>;
}

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  sendNotification: (recipientId: string, title: string, message: string, type?: string) => Promise<boolean>;
  markAsRead: (notificationId: string) => Promise<boolean>;
  markAllAsRead: () => Promise<boolean>;
}

interface NotificationProviderProps {
  children: ReactNode;
}

// Create context with default values to prevent undefined errors
const NotificationContext = createContext<NotificationContextType>({
  notifications: [],
  unreadCount: 0,
  loading: true,
  sendNotification: () => Promise.resolve(false),
  markAsRead: () => Promise.resolve(false),
  markAllAsRead: () => Promise.resolve(false)
});

export const NotificationProvider = ({ children }: NotificationProviderProps) => {
  const { user } = useAuth() as { user: User | null };
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  
  // Local implementation of markNotificationAsReadInFirestore to avoid import issues
  const markNotificationAsReadInFirestore = async (notificationId: string): Promise<boolean> => {
    try {
      console.log(`Marking notification ${notificationId} as read in Firestore`);
      const notificationRef = doc(db, 'notifications', notificationId);
      await updateDoc(notificationRef, {
        read: true,
      });
      return true;
    } catch (error) {
      console.error('Error in markNotificationAsReadInFirestore:', error);
      throw error;
    }
  };

  useEffect(() => {
    let unsubscribe = () => {};
    
    if (user) {
      unsubscribe = subscribeToNotifications(user.uid, (notificationData: Notification[]) => {
        setNotifications(notificationData);
        
        // Count unread notifications
        const unread = notificationData.filter(n => !n.read).length;
        setUnreadCount(unread);
        
        setLoading(false);
      });
    } else {
      // Reset state when user is not authenticated
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user]);

  // Local implementation of sendNotification
  const sendNotificationToFirestore = async (notificationData: any) => {
    try {
      const notificationRef = await addDoc(collection(db, 'notifications'), {
        ...notificationData,
        read: false,
        createdAt: serverTimestamp()
      });
      return notificationRef.id;
    } catch (error) {
      console.error('Error sending notification:', error);
      throw error;
    }
  };

  const sendNewNotification = async (recipientId: string, title: string, message: string, type: string = 'general'): Promise<boolean> => {
    try {
      await sendNotificationToFirestore({
        senderId: user?.uid,
        recipientId,
        title,
        message,
        type
      });
      return true;
    } catch (error) {
      console.error("Error sending notification: ", error);
      return false;
    }
  };

  const markAsRead = async (notificationId: string): Promise<boolean> => {
    try {
      // Actualizar en Firestore primero
      await markNotificationAsReadInFirestore(notificationId);
      
      // También actualizar en globalState
      await markNotificationAsReadInGlobalState(notificationId);
      
      // Actualizar el estado local inmediatamente para mejorar la UX
      setNotifications(prev => 
        prev.map(n => n.id === notificationId ? { ...n, read: true } : n)
      );
      
      // Actualizar el contador de no leídas
      setUnreadCount(prev => Math.max(0, prev - 1));
      
      return true;
    } catch (error) {
      console.error("Error marking notification as read: ", error);
      return false;
    }
  };

  const markAllAsRead = async () => {
    try {
      const unreadNotifications = notifications.filter(n => !n.read);
      
      // No hacer nada si no hay notificaciones sin leer
      if (unreadNotifications.length === 0) return true;
      
      console.log(`Marcando ${unreadNotifications.length} notificaciones como leídas...`);
      
      // Primero actualizar el estado local inmediatamente para mejorar la UX
      setNotifications(prev => 
        prev.map(n => ({ ...n, read: true }))
      );
      
      // Actualizar el contador de no leídas a cero
      setUnreadCount(0);
      
      // Crear promesas para actualizaciones en Firestore
      const firestorePromises = unreadNotifications.map(notification => {
        console.log(`Marcando notificación ${notification.id} como leída en Firestore`);
        return markNotificationAsReadInFirestore(notification.id);
      });
      
      // Crear promesas para actualizaciones en globalState
      const globalStatePromises = unreadNotifications.map(notification => {
        console.log(`Marcando notificación ${notification.id} como leída en globalState`);
        return markNotificationAsReadInGlobalState(notification.id);
      });
      
      // Ejecutar todas las promesas
      await Promise.all([...firestorePromises, ...globalStatePromises]);
      
      console.log("Todas las notificaciones han sido marcadas como leídas");
      return true;
    } catch (error) {
      console.error("Error marking all notifications as read: ", error);
      return false;
    }
  };

  return (
    <NotificationContext.Provider value={{ 
      notifications, 
      unreadCount,
      loading, 
      sendNotification: sendNewNotification,
      markAsRead,
      markAllAsRead
    }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
