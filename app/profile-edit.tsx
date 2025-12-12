import React, { useEffect } from 'react';
import { StyleSheet, View, ActivityIndicator } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';

// Define interfaces for our data types
interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  [key: string]: any;
}

export default function ProfileEditScreen() {
  const { user } = useAuth() as { user: User | null };
  const router = useRouter();
  
  // Redirigir automáticamente a la ruta principal de edición de perfil
  useEffect(() => {
    // Redirigir a la ruta unificada de edición de perfil
    router.replace('/edit-profile' as any);
  }, []);
  
  // Esto se muestra brevemente antes de la redirección
  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Redireccionando...', headerShown: true }} />
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={{ marginTop: 16 }}>Cargando editor de perfil...</ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  }
});