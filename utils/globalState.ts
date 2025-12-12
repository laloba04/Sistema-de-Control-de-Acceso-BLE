import AsyncStorage from '@react-native-async-storage/async-storage';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timestamp: number;
  read: boolean;
}

// Get notification history
export const getNotificationHistory = async (): Promise<NotificationItem[]> => {
  try {
    const notificationsJson = await AsyncStorage.getItem('notifications');
    if (notificationsJson) {
      return JSON.parse(notificationsJson);
    }
    return [];
  } catch (error) {
    console.error('Error getting notification history:', error);
    return [];
  }
};

// Save notification to history
export const saveNotification = async (notification: NotificationItem): Promise<void> => {
  try {
    const notifications = await getNotificationHistory();
    notifications.unshift(notification);
    await AsyncStorage.setItem('notifications', JSON.stringify(notifications));
  } catch (error) {
    console.error('Error saving notification:', error);
  }
};

// Mark notification as read
export const markNotificationAsRead = async (notificationId: string): Promise<void> => {
  try {
    const notifications = await getNotificationHistory();
    const updatedNotifications = notifications.map(notification => 
      notification.id === notificationId ? { ...notification, read: true } : notification
    );
    await AsyncStorage.setItem('notifications', JSON.stringify(updatedNotifications));
  } catch (error) {
    console.error('Error marking notification as read:', error);
  }
};

// Clear all notifications
export const clearNotifications = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem('notifications');
  } catch (error) {
    console.error('Error clearing notifications:', error);
  }
};
