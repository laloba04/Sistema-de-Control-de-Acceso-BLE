import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { AuthProvider } from '../context/AuthContext';
import { WorkProvider } from '@/context/WorkContext';
import { NotificationProvider } from '@/context/NotificationContext';
import { ChatProvider } from '@/context/ChatContext';
import { FriendProvider } from '@/context/FriendContext';
import { DeviceProvider } from '@/context/DeviceContext';
import { TabsVisibilityProvider } from '@/context/TabsVisibilityContext';
import { FinanceProvider } from '@/context/FinanceContext';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Notifications from 'expo-notifications';

import { useColorScheme } from '@/hooks/useColorScheme';

// Configure notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [loaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);



  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <FriendProvider>
          <WorkProvider>
            <NotificationProvider>
              <DeviceProvider>
                <ChatProvider>
                  <FinanceProvider>
                    <TabsVisibilityProvider>
                    <Stack screenOptions={{ headerShown: false }}>
                      <Stack.Screen name="index" />
                      <Stack.Screen name="login" />
                      <Stack.Screen name="(tabs)" />
                      <Stack.Screen name="register" options={{ title: 'Register', headerShown: true }} />
                    <Stack.Screen name="profile-edit" options={{ title: 'Edit Profile', headerShown: true }} />
                    <Stack.Screen name="chat" options={{ title: 'Chat', headerShown: true }} />
                    <Stack.Screen name="chat-new" options={{ title: 'New Chat', headerShown: true }} />
                    <Stack.Screen name="add-friends" options={{ title: 'Add Friends', headerShown: true }} />
                    <Stack.Screen name="schedule-detail" options={{ title: 'Schedule Details', headerShown: true }} />
                    <Stack.Screen name="friend-requests" options={{ title: 'Friend Requests', headerShown: true }} />
                    <Stack.Screen name="group-management" options={{ title: 'Group Management', headerShown: true }} />
                    <Stack.Screen name="edit-profile" options={{ title: 'Edit Profile', headerShown: true }} />
                    <Stack.Screen name="chat-info" options={{ title: 'Chat Info', headerShown: true }} />
                    <Stack.Screen name="device-registration" options={{ title: 'Device Registration', headerShown: true }} />
                    <Stack.Screen name="checkin-simulator" options={{ title: 'Check-in Simulator', headerShown: true }} />
                  </Stack>
                  <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
                  </TabsVisibilityProvider>
                  </FinanceProvider>
                </ChatProvider>
              </DeviceProvider>
            </NotificationProvider>
          </WorkProvider>
        </FriendProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
