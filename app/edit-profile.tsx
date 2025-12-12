import React from 'react';
import { StyleSheet } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { ThemedView } from '@/components/ThemedView';
import { useAuth } from '@/context/AuthContext';
import ProfileEditor from '@/components/ProfileEditor';

// Define interfaces for our data types
interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  [key: string]: any;
}

export default function EditProfileScreen() {
  const { user } = useAuth() as { user: User | null };
  const router = useRouter();
  
  const handleComplete = () => {
    router.back();
  };
  
  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Editar Perfil', headerShown: true }} />
      <ProfileEditor
        user={user}
        onComplete={handleComplete}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  }
});
