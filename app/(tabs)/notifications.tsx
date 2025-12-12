import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator, 
  View, 
  Alert, 
  ScrollView, 
  TextInput,
  Pressable,
  Modal,
  RefreshControl 
} from 'react-native';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useNotifications } from '@/context/NotificationContext';
import { useAuth } from '@/context/AuthContext';
import { getUserProfile } from '../../firebase/firestore';
import { FontAwesome } from '@expo/vector-icons';
import { DocumentData } from 'firebase/firestore';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db } from '@/firebase/config';
import { doc, updateDoc, serverTimestamp, getDoc, setDoc } from 'firebase/firestore';

// Configure notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Define interfaces for our data types
interface User {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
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
  sendNotification: (notification: any) => Promise<boolean>;
  markAsRead: (notificationId: string) => Promise<boolean>;
  markAllAsRead: () => Promise<boolean>;
  addNotification?: (notification: Notification) => void;
}

interface TokenRegistrationResult {
  success: boolean;
  token?: string;
  error?: string;
}

export default function NotificationsScreen() {
  const { user } = useAuth() as { user: User | null };
  const { notifications, loading, markAsRead, markAllAsRead } = useNotifications() as NotificationContextType;
  const [processedNotifications, setProcessedNotifications] = useState<Notification[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [showDebugModal, setShowDebugModal] = useState(false);
  const [debugResults, setDebugResults] = useState<any>(null);
  const [debugLoading, setDebugLoading] = useState(false);
  const [localToken, setLocalToken] = useState<string | null>(null);
  const [firestoreToken, setFirestoreToken] = useState<string | null>(null);
  const router = useRouter();
  
  // Load tokens when component mounts
  useEffect(() => {
    loadTokens();
  }, [user?.uid]);

  // Process notifications to include sender information
  useEffect(() => {
    const fetchSenderInfo = async () => {
      if (!user?.uid) return;
      
      const notificationsWithSenders = await Promise.all(notifications.map(async (notification) => {
        const senderInfo = notification.senderId ? await getUserProfile(notification.senderId) : null;
        const mappedSender = senderInfo ? {
          displayName: senderInfo.displayName || `${senderInfo.firstName || ''} ${senderInfo.lastName || ''}`.trim() || undefined,
          email: senderInfo.email || undefined,
          photoURL: senderInfo.photoURL || undefined
        } : null;
        
        return { ...notification, sender: mappedSender, id: notification.id };
      }));
      
      setProcessedNotifications(notificationsWithSenders);
    };
    
    if (notifications.length > 0) {
      fetchSenderInfo();
    } else {
      setProcessedNotifications([]);
    }
  }, [notifications, user?.uid]);

  // =============== NOTIFICATION TOKEN MANAGEMENT ===============
  
  const loadTokens = async () => {
    try {
      // Load from AsyncStorage
      const storedToken = await AsyncStorage.getItem('expoPushToken');
      setLocalToken(storedToken);
      
      // Load from Firestore
      if (user?.uid) {
        const userDocRef = doc(db, 'userProfiles', user.uid);
        const userDocSnap = await getDoc(userDocRef);
        
        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          setFirestoreToken(userData.expoPushToken || null);
        }
      }
    } catch (error) {
      console.error('Error loading tokens:', error);
    }
  };

  const saveUserPushTokenToFirestore = async (userId: string, expoPushToken: string): Promise<boolean> => {
    if (!userId || !expoPushToken) {
      console.error('saveUserPushTokenToFirestore: userId and expoPushToken are required');
      return false;
    }
    
    try {
      const userDocRef = doc(db, 'userProfiles', userId);
      const userDoc = await getDoc(userDocRef);
      
      if (userDoc.exists()) {
        await updateDoc(userDocRef, {
          expoPushToken,
          pushTokenUpdatedAt: serverTimestamp()
        });
      } else {
        await setDoc(userDocRef, {
          expoPushToken,
          createdAt: serverTimestamp(),
          pushTokenUpdatedAt: serverTimestamp(),
          role: 'employee'
        }, { merge: true });
      }
      
      console.log(`Push token saved for user ${userId}: ${expoPushToken}`);
      return true;
    } catch (error) {
      console.error('Error saving push token:', error);
      return false;
    }
  };

  const registerForPushNotificationsAsync = async (): Promise<TokenRegistrationResult> => {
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
      const token = (await Notifications.getExpoPushTokenAsync({
        projectId: "1528769c-60c6-4491-86d8-371ef5f52a8c",
      })).data;
      
      // Save token to local storage
      await AsyncStorage.setItem('expoPushToken', token);
      
      // Also save to Firestore if user is logged in
      if (user) {
        await saveUserPushTokenToFirestore(user.uid, token);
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
      
      await loadTokens(); // Reload tokens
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

  const triggerTestNotification = async (title = 'Test Notification', body = 'This is a test notification') => {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: { type: 'test' },
        },
        trigger: null, // Show immediately
      });
      console.log('Test notification triggered successfully');
      return true;
    } catch (error) {
      console.error('Error triggering test notification:', error);
      return false;
    }
  };

  // =============== DEBUG AND TESTING FUNCTIONS ===============

  const runNotificationDiagnostics = async () => {
    setDebugLoading(true);
    
    try {
      const deviceInfo = {
        isDevice: Device.isDevice,
        brand: Device.brand,
        manufacturer: Device.manufacturer,
        modelName: Device.modelName,
        osName: Device.osName,
        osVersion: Device.osVersion,
      };

      const { status } = await Notifications.getPermissionsAsync();
      const storedToken = await AsyncStorage.getItem('expoPushToken');

      const results = {
        device: deviceInfo,
        user: user ? {
          uid: user.uid,
          email: user.email,
          isLoggedIn: true
        } : { isLoggedIn: false },
        tokens: {
          localToken: localToken || 'Not found',
          firestoreToken: firestoreToken || 'Not found',
          tokensMatch: localToken === firestoreToken
        },
        permissions: {
          status,
          isGranted: status === 'granted'
        },
        timestamp: new Date().toISOString()
      };

      setDebugResults(results);
    } catch (error) {
      setDebugResults({ error: error instanceof Error ? error.message : 'Unknown error' });
    } finally {
      setDebugLoading(false);
    }
  };

  const testLocalNotification = async () => {
    setDebugLoading(true);
    try {
      const success = await triggerTestNotification('Test Local Notification', 'If you see this, local notifications work!');
      Alert.alert(
        success ? 'Success' : 'Error',
        success ? 'Test notification sent!' : 'Failed to send test notification'
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to send test notification');
    } finally {
      setDebugLoading(false);
    }
  };

  const registerNotifications = async () => {
    setDebugLoading(true);
    try {
      const result = await registerForPushNotificationsAsync();
      Alert.alert(
        result.success ? 'Success' : 'Error',
        result.success ? `Token registered: ${result.token?.slice(0, 20)}...` : result.error || 'Failed to register'
      );
    } catch (error) {
      Alert.alert('Error', 'Failed to register for notifications');
    } finally {
      setDebugLoading(false);
    }
  };

  // =============== UI EVENT HANDLERS ===============

  const handleMarkAsRead = (notification: Notification) => {
    try {
      markAsRead(notification.id);

      // Navigate based on notification type
      if (notification.type === 'friend_request') {
        router.push('/friend-requests' as any);
      } else if (notification.type === 'message' && notification.metadata?.chatId) {
        router.push({
          pathname: `/chat/${notification.metadata.chatId}` as any
        });
      } else if (notification.type === 'schedule' && notification.metadata?.scheduleId) {
        router.push({
          pathname: '/schedule-detail' as any,
          params: { id: notification.metadata.scheduleId }
        });
      } else if (notification.type === 'team' && notification.metadata?.teamId) {
        router.push({
          pathname: '/team' as any,
          params: { teamId: notification.metadata.teamId }
        });
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
      Alert.alert('Error', 'Could not mark notification as read');
    }
  };

  const handleMarkAllAsRead = () => {
    try {
      markAllAsRead();
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      Alert.alert('Error', 'Could not mark all notifications as read');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadTokens();
    setRefreshing(false);
  };

  // =============== RENDER FUNCTIONS ===============

  const renderNotification = ({ item }: { item: Notification }) => {
    const formatDate = (date: Date | any) => {
      if (!date) return '';
      
      const notificationDate = date instanceof Date ? date : new Date(date.seconds ? date.seconds * 1000 : date);
      const now = new Date();
      const diffTime = Math.abs(now.getTime() - notificationDate.getTime());
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays === 0) {
        return notificationDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } else if (diffDays === 1) {
        return 'Yesterday';
      } else if (diffDays < 7) {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return days[notificationDate.getDay()];
      } else {
        return notificationDate.toLocaleDateString();
      }
    };

    const getNotificationIcon = (type: string = 'default') => {
      switch (type) {
        case 'friend_request': return 'user-plus';
        case 'message': return 'envelope';
        case 'reminder': return 'bell';
        case 'alert': return 'exclamation-circle';
        default: return 'bell';
      }
    };

    return (
      <TouchableOpacity
        style={[
          styles.notificationItem,
          !item.read && styles.unreadNotification
        ]}
        onPress={() => handleMarkAsRead(item)}
      >
        <View style={styles.notificationIcon}>
          <FontAwesome 
            name={getNotificationIcon(item.type)} 
            size={20} 
            color={!item.read ? '#007BFF' : '#999'}
          />
        </View>
        
        <View style={styles.notificationContent}>
          <ThemedText style={styles.notificationTitle}>
            {item.sender?.displayName || item.sender?.email || 'System'}
          </ThemedText>
          <ThemedText style={styles.notificationMessage}>
            {item.message || 'You have a new notification'}
          </ThemedText>
          <ThemedText style={styles.notificationTime}>
            {formatDate(item.createdAt)}
          </ThemedText>
        </View>
        
        {!item.read && (
          <View style={styles.unreadIndicator} />
        )}
      </TouchableOpacity>
    );
  };

  const renderDebugModal = () => (
    <Modal visible={showDebugModal} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <ThemedText type="title">Notification Debug & Testing</ThemedText>
          <TouchableOpacity onPress={() => setShowDebugModal(false)}>
            <FontAwesome name="times" size={24} color="#666" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.modalContent}>
          {/* Token Status */}
          <View style={styles.debugSection}>
            <ThemedText style={styles.debugSectionTitle}>Token Status</ThemedText>
            <ThemedText>Local Token: {localToken ? 'Present' : 'Missing'}</ThemedText>
            <ThemedText>Firestore Token: {firestoreToken ? 'Present' : 'Missing'}</ThemedText>
            <ThemedText>Tokens Match: {localToken === firestoreToken ? 'Yes' : 'No'}</ThemedText>
          </View>

          {/* Quick Actions */}
          <View style={styles.debugSection}>
            <ThemedText style={styles.debugSectionTitle}>Quick Actions</ThemedText>
            <Pressable style={styles.debugButton} onPress={testLocalNotification} disabled={debugLoading}>
              <ThemedText style={styles.debugButtonText}>Test Local Notification</ThemedText>
            </Pressable>
            <Pressable style={styles.debugButton} onPress={registerNotifications} disabled={debugLoading}>
              <ThemedText style={styles.debugButtonText}>Register Push Notifications</ThemedText>
            </Pressable>
            <Pressable style={styles.debugButton} onPress={runNotificationDiagnostics} disabled={debugLoading}>
              <ThemedText style={styles.debugButtonText}>Run Full Diagnostics</ThemedText>
            </Pressable>
          </View>

          {/* Diagnostic Results */}
          {debugResults && (
            <View style={styles.debugSection}>
              <ThemedText style={styles.debugSectionTitle}>Diagnostic Results</ThemedText>
              <ScrollView style={styles.debugResults}>
                <ThemedText style={styles.debugResultsText} selectable>
                  {JSON.stringify(debugResults, null, 2)}
                </ThemedText>
              </ScrollView>
            </View>
          )}

          {debugLoading && (
            <View style={styles.debugLoading}>
              <ActivityIndicator size="large" color="#007BFF" />
              <ThemedText>Running diagnostics...</ThemedText>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );

  return (
    <ThemedView style={styles.container}>
      <ThemedView style={styles.header}>
        <ThemedText type="title">Notifications</ThemedText>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={() => setShowDebugModal(true)} style={styles.debugButton}>
            <FontAwesome name="cog" size={20} color="#007BFF" />
          </TouchableOpacity>
          {processedNotifications.length > 0 && (
            <TouchableOpacity onPress={handleMarkAllAsRead} style={styles.markAllRead}>
              <ThemedText style={styles.markAllReadText}>Mark all read</ThemedText>
            </TouchableOpacity>
          )}
        </View>
      </ThemedView>
      
      {loading ? (
        <ThemedView style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007BFF" />
        </ThemedView>
      ) : processedNotifications.length > 0 ? (
        <FlatList
          data={processedNotifications}
          renderItem={renderNotification}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.notificationsList}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      ) : (
        <ThemedView style={styles.emptyContainer}>
          <FontAwesome name="bell-slash" size={60} color="#ccc" />
          <ThemedText style={styles.emptyText}>No notifications</ThemedText>
          <ThemedText style={styles.emptySubtext}>
            You'll see notifications about friend requests, messages, and more here.
          </ThemedText>
        </ThemedView>
      )}

      {renderDebugModal()}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  markAllRead: {
    padding: 8,
  },
  markAllReadText: {
    color: '#007BFF',
  },
  notificationsList: {
    flex: 1,
  },
  notificationItem: {
    borderRadius: 8,
    marginBottom: 12,
    overflow: 'hidden',
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f9f9f9',
  },
  unreadNotification: {
    backgroundColor: '#e6f2ff',
  },
  notificationIcon: {
    marginRight: 16,
  },
  notificationContent: {
    flex: 1,
  },
  notificationTitle: {
    fontWeight: 'bold',
  },
  notificationMessage: {
    marginTop: 4,
  },
  notificationTime: {
    fontSize: 12,
    color: '#888',
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  unreadIndicator: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#007BFF',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 16,
    fontSize: 18,
    color: '#666',
    textAlign: 'center',
  },
  emptySubtext: {
    marginTop: 8,
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  // Modal styles
  modalContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  modalContent: {
    flex: 1,
    padding: 16,
  },
  debugSection: {
    marginBottom: 24,
    padding: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
  },
  debugSectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  debugButton: {
    backgroundColor: '#007BFF',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  debugButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  debugResults: {
    backgroundColor: '#f0f0f0',
    padding: 12,
    borderRadius: 8,
    maxHeight: 300,
  },
  debugResultsText: {
    fontFamily: 'monospace',
    fontSize: 12,
  },
  debugLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
});
