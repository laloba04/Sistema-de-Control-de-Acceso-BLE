import React, { useState, useEffect } from 'react';
import { StyleSheet, TouchableOpacity, ActivityIndicator, View, ScrollView, Alert, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { useDevice } from '@/context/DeviceContext';
import { getUserProfile } from '@/firebase/firestore';

// Define interfaces for our data types
interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  [key: string]: any;
}

interface UserProfile {
  displayName?: string;
  email?: string;
  role?: string;
  department?: string;
  phone?: string;
  bio?: string;
  position?: string;
  photoURL?: string;
  [key: string]: any;
}

export default function ProfileScreen() {
  const { user, logout } = useAuth() as { user: User | null; logout: () => Promise<void> };
  const { deviceId, isRegistered } = useDevice();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const fetchProfile = async () => {
      if (user?.uid) {
        try {
          const userProfile = await getUserProfile(user.uid);
          setProfile(userProfile as UserProfile);
        } catch (error) {
          console.error('Error fetching user profile:', error);
        } finally {
          setLoading(false);
        }
      } else {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [user]);

  const handleLogout = async () => {
    try {
      await logout();
      router.replace('/login' as any);
    } catch (error) {
      Alert.alert('Error', 'Failed to log out');
    }
  };

  const handleEditProfile = () => {
    // Usar la misma ruta que se usa desde settings.tsx para evitar inconsistencias
    router.push('/edit-profile' as any);
  };

  const handleDeviceRegistration = () => {
    router.push('/device-registration' as any);
  };

  const handleCheckinSimulator = () => {
    router.push('/checkin-simulator' as any);
  };

  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
      </ThemedView>
    );
  }

  // Get user role
  const userRole = profile?.role || 'employee';
  const isAdminOrManager = userRole === 'admin' || userRole === 'manager';

  return (
    <ThemedView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            {user?.photoURL ? (
              <Image source={{ uri: user.photoURL }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <FontAwesome name="user" size={60} color="#FFFFFF" />
              </View>
            )}
          </View>
          <ThemedText style={styles.headerText}>
            {profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'User'}
          </ThemedText>
          <ThemedText style={styles.email}>
            {user?.email || ''}
          </ThemedText>
          <TouchableOpacity
            style={styles.editButton}
            onPress={handleEditProfile}
          >
            <FontAwesome name="pencil" size={16} color="#fff" style={styles.editIcon} />
            <ThemedText style={styles.editButtonText}>Edit Profile</ThemedText>
          </TouchableOpacity>
        </View>

        {/* Work Information */}
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Work Information</ThemedText>
          <ThemedView style={styles.detailRow}>
            <ThemedText style={styles.detailLabel}>Department</ThemedText>
            <ThemedText style={styles.detailValue}>{profile?.department || 'Not set'}</ThemedText>
          </ThemedView>
          <ThemedView style={styles.detailRow}>
            <ThemedText style={styles.detailLabel}>Position</ThemedText>
            <ThemedText style={styles.detailValue}>{profile?.position || 'Not set'}</ThemedText>
          </ThemedView>
          <ThemedView style={styles.detailRow}>
            <ThemedText style={styles.detailLabel}>Role</ThemedText>
            <ThemedText style={styles.detailValue}>{userRole}</ThemedText>
          </ThemedView>
          <ThemedView style={styles.detailRow}>
            <ThemedText style={styles.detailLabel}>Phone</ThemedText>
            <ThemedText style={styles.detailValue}>{profile?.phone || 'Not set'}</ThemedText>
          </ThemedView>
        </ThemedView>

        {/* Attendance System */}
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Attendance System</ThemedText>
          
          <ThemedView style={styles.detailRow}>
            <ThemedText style={styles.detailLabel}>BLE Device</ThemedText>
            <ThemedText style={styles.detailValue}>
              {isRegistered ? 'Registered' : 'Not Registered'}
            </ThemedText>
          </ThemedView>
          
          <TouchableOpacity
            style={[styles.actionButton, isRegistered ? styles.updateButton : styles.setupButton]}
            onPress={handleDeviceRegistration}
          >
            <FontAwesome 
              name={isRegistered ? "bluetooth" : "bluetooth-b"} 
              size={16} 
              color="#fff" 
              style={styles.actionIcon} 
            />
            <ThemedText style={styles.actionButtonText}>
              {isRegistered ? 'Update Device Registration' : 'Register Device for BLE Check-in'}
            </ThemedText>
          </TouchableOpacity>
          
          {isAdminOrManager && (
            <TouchableOpacity
              style={[styles.actionButton, styles.simulatorButton]}
              onPress={handleCheckinSimulator}
            >
              <FontAwesome name="desktop" size={16} color="#fff" style={styles.actionIcon} />
              <ThemedText style={styles.actionButtonText}>
                Check-in Simulator (Admin)
              </ThemedText>
            </TouchableOpacity>
          )}
        </ThemedView>

        {/* Account Management */}
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Account Management</ThemedText>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.logoutButton]} 
            onPress={handleLogout}
          >
            <FontAwesome name="sign-out" size={16} color="#fff" style={styles.actionIcon} />
            <ThemedText style={styles.actionButtonText}>Log Out</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  avatarPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerText: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  email: {
    color: '#666',
    marginTop: 4,
  },
  editButton: {
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#007BFF',
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  editIcon: {
    marginRight: 8,
  },
  editButtonText: {
    color: '#fff',
  },
  section: {
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    padding: 16,
    marginBottom: 24,
  },
  sectionTitle: {
    fontWeight: 'bold',
    marginBottom: 8,
    fontSize: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
  detailLabel: {
    color: '#666',
    flex: 1,
  },
  detailValue: {
    flex: 2,
    textAlign: 'right',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 12,
  },
  setupButton: {
    backgroundColor: '#28a745',
  },
  updateButton: {
    backgroundColor: '#17a2b8',
  },
  simulatorButton: {
    backgroundColor: '#6c757d',
    marginTop: 8,
  },
  logoutButton: {
    backgroundColor: '#dc3545',
  },
  actionIcon: {
    marginRight: 8,
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: '500',
  },
});
