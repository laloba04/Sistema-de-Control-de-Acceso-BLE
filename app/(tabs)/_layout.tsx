import { Tabs } from 'expo-router';
import { useColorScheme } from 'react-native';
import { Colors } from '@/constants/Colors';
import { FontAwesome } from '@expo/vector-icons';
import { AntDesign } from '@expo/vector-icons';
import { useAuth } from '@/context/AuthContext';
import { useState, useEffect } from 'react';
import { getUserProfile } from '@/firebase/firestore';
import { useTabsVisibility } from '@/context/TabsVisibilityContext';

// Define the User type to ensure TypeScript knows about the uid property
interface User {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

/**
 * You can explore the built-in icon families and icons on the web at https://icons.expo.fyi/
 */
function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>['name'];
  color: string;
}) {
  return <FontAwesome size={24} style={{ marginBottom: -3 }} {...props} />;
}

function AntTabBarIcon(props: {
  name: React.ComponentProps<typeof AntDesign>['name'];
  color: string;
}) {
  return <AntDesign size={24} style={{ marginBottom: -3 }} {...props} />;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();
  // Properly type the user object to fix the TypeScript errors
  const { user } = useAuth() as { user: User | null };
  const [userRole, setUserRole] = useState<string | null>(null);
  const { hiddenTabs } = useTabsVisibility();
  
  // Fetch user role from Firestore
  useEffect(() => {
    const fetchUserRole = async () => {
      if (user?.uid) {
        try {
          const userProfile = await getUserProfile(user.uid);
          setUserRole(userProfile?.role || 'employee');
        } catch (error) {
          console.error('Error fetching user role:', error);
          setUserRole('employee'); // Default to employee role on error
        }
      }
    };
    
    fetchUserRole();
  }, [user]);
  
  // Check if user is admin or manager
  const isAdminOrManager = userRole === 'admin' || userRole === 'manager';

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="home" color={color} />,
          href: hiddenTabs.includes('home') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: 'Schedule',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="calendar" color={color} />,
          href: hiddenTabs.includes('schedule') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: 'Attendance',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="clock-o" color={color} />,
          href: hiddenTabs.includes('attendance') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="admin-attendance"
        options={{
          title: 'Admin',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="bar-chart" color={color} />,
          href: (!isAdminOrManager || hiddenTabs.includes('admin')) ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="team"
        options={{
          title: 'Team',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="users" color={color} />,
          href: hiddenTabs.includes('team') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="contacts"
        options={{
          title: 'Contacts',
          tabBarIcon: ({ color }: { color: string }) => <AntTabBarIcon name="contacts" color={color} />,
          href: hiddenTabs.includes('contacts') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="comments" color={color} />,
          href: hiddenTabs.includes('chat') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Notifications',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="bell" color={color} />,
          href: hiddenTabs.includes('notifications') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="user" color={color} />,
          href: hiddenTabs.includes('profile') ? null : undefined,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color }: { color: string }) => <TabBarIcon name="gear" color={color} />,
          href: hiddenTabs.includes('settings') ? null : undefined,
        }}
      />
      {/* Hidden screens that should never appear in the tab bar */}
      <Tabs.Screen
        name="utils/adapters"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
