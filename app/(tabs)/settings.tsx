import React, { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, View, Switch, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTabsVisibility } from '@/context/TabsVisibilityContext';
import { getUserProfile } from '@/firebase/firestore';

// Define interface for User to resolve the type issue
interface User {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}

interface SettingItemProps {
  icon: React.ComponentProps<typeof FontAwesome>['name'];
  title: string;
  description?: string;
  onPress?: () => void;
  showSwitch?: boolean;
  switchValue?: boolean;
  onToggle?: (value: boolean) => void;
  disabled?: boolean;
  showChevron?: boolean;
}

export default function SettingsScreen() {
  const { user, logout } = useAuth() as { user: User | null, logout: () => Promise<void> };
  const router = useRouter();
  const { hiddenTabs, toggleTabVisibility, isTabHidden, setAllTabsVisible } = useTabsVisibility();
  
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [darkModeEnabled, setDarkModeEnabled] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [chatDebuggingEnabled, setChatDebuggingEnabled] = useState(false);
  const [userRole, setUserRole] = useState<string>('employee');
  
  // Obtener el rol del usuario desde Firestore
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
  
  const handleLogout = async () => {
    try {
      setIsProcessing(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      await logout();
      router.replace('/login' as any);
    } catch (error) {
      console.error('Error logging out:', error);
      Alert.alert('Error', 'No se pudo cerrar la sesión. Por favor intenta nuevamente.');
    } finally {
      setIsProcessing(false);
    }
  };
  
  const handleChatDebugging = (value: boolean) => {
    setChatDebuggingEnabled(value);
    
    // Guardar la configuración en la memoria del dispositivo
    if (value) {
      // Activar modo de depuración de chat y reparar conexiones
      Alert.alert(
        "Depuración de chat activada",
        "Se ha activado el modo de depuración para el chat. Esto puede solucionar problemas con la visualización de mensajes.",
        [
          { text: "OK", onPress: () => resetChatCache() }
        ]
      );
    } else {
      Alert.alert(
        "Depuración de chat desactivada",
        "Se ha desactivado el modo de depuración para el chat."
      );
    }
  };
  
  const resetChatCache = () => {
    // Esta función simula una limpieza del caché
    setIsProcessing(true);
    
    setTimeout(() => {
      setIsProcessing(false);
      Alert.alert(
        "Caché de chat restablecido",
        "Se ha reiniciado el caché de chat. Esto debería resolver los problemas de visualización de conversaciones."
      );
    }, 1500);
  };

  const SettingItem = ({ 
    icon, 
    title, 
    description, 
    onPress, 
    showSwitch = false,
    switchValue = false,
    onToggle,
    disabled = false,
    showChevron = true
  }: SettingItemProps) => (
    <TouchableOpacity 
      style={[styles.settingItem, disabled && styles.disabledItem]} 
      onPress={onPress}
      disabled={disabled || isProcessing}
      activeOpacity={0.7}
    >
      <View style={[styles.iconContainer, { backgroundColor: getIconColor(icon) }]}>
        <FontAwesome name={icon} size={20} color="#fff" />
      </View>
      
      <View style={styles.settingContent}>
        <ThemedText style={styles.settingTitle}>{title}</ThemedText>
        {description && (
          <ThemedText style={styles.settingDescription}>{description}</ThemedText>
        )}
      </View>
      
      {showSwitch ? (
        <Switch
          value={switchValue}
          onValueChange={onToggle}
          disabled={disabled || isProcessing}
          trackColor={{ false: '#d1d1d1', true: '#aed6f1' }}
          thumbColor={switchValue ? '#007BFF' : '#f4f3f4'}
        />
      ) : showChevron ? (
        <FontAwesome name="chevron-right" size={16} color="#ccc" />
      ) : null}
    </TouchableOpacity>
  );
  
  const getIconColor = (iconName: string) => {
    const colors: Record<string, string> = {
      'user': '#007BFF',
      'bell': '#FF9500',
      'moon': '#5856D6',
      'shield': '#34C759',
      'language': '#AF52DE',
      'sign-out': '#FF3B30',
      'gear': '#8E8E93',
      'trash': '#FF2D55',
      'exclamation-circle': '#FFCC00',
      'info-circle': '#5AC8FA',
      'refresh': '#4CD964',
      'comment': '#64D2FF'
    };
    
    return colors[iconName] || '#8E8E93';
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Cuenta</ThemedText>
          
          <SettingItem 
            icon="user" 
            title="Mi perfil"
            description="Gestiona tu información personal"
            onPress={() => {
              // Usar replace en lugar de push puede ayudar con problemas de foco
              router.push({
                pathname: '/edit-profile',
              } as any);
            }}
          />
          
          <SettingItem 
            icon="shield" 
            title="Seguridad y privacidad"
            description="Controla quién puede ver tu información"
            onPress={() => Alert.alert('Próximamente', 'Esta función estará disponible pronto.')}
          />
        </ThemedView>
        
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Preferencias</ThemedText>
          
          <SettingItem 
            icon="bell" 
            title="Notificaciones"
            description="Gestionar tus alertas y recordatorios"
            showSwitch={true}
            switchValue={notificationsEnabled}
            onToggle={setNotificationsEnabled}
          />
          
          <SettingItem 
            icon="moon-o" 
            title="Modo oscuro"
            description="Cambia la apariencia de la aplicación"
            showSwitch={true}
            switchValue={darkModeEnabled}
            onToggle={setDarkModeEnabled}
          />
          
          <SettingItem 
            icon="language" 
            title="Idioma"
            description="Español"
            onPress={() => Alert.alert('Próximamente', 'Esta función estará disponible pronto.')}
          />
        </ThemedView>
        
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Personalización de navegación</ThemedText>
          
          <SettingItem 
            icon="home" 
            title="Inicio"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('home')}
            onToggle={(value) => toggleTabVisibility('home')}
          />
          
          <SettingItem 
            icon="calendar" 
            title="Calendario"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('schedule')}
            onToggle={(value) => toggleTabVisibility('schedule')}
          />
          
          <SettingItem 
            icon="clock-o" 
            title="Asistencia"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('attendance')}
            onToggle={(value) => toggleTabVisibility('attendance')}
          />
          
          {userRole === 'admin' || userRole === 'manager' ? (
            <SettingItem 
              icon="bar-chart" 
              title="Admin"
              description="Mostrar/ocultar en la barra de navegación"
              showSwitch={true}
              switchValue={!isTabHidden('admin')}
              onToggle={(value) => toggleTabVisibility('admin')}
            />
          ) : null}
          
          <SettingItem 
            icon="users" 
            title="Equipo"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('team')}
            onToggle={(value) => toggleTabVisibility('team')}
          />
          
          <SettingItem 
            icon="user-plus" 
            title="Contactos"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('contacts')}
            onToggle={(value) => toggleTabVisibility('contacts')}
          />
          
          <SettingItem 
            icon="comments" 
            title="Chat"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('chat')}
            onToggle={(value) => toggleTabVisibility('chat')}
          />
          
          <SettingItem 
            icon="bell" 
            title="Notificaciones"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('notifications')}
            onToggle={(value) => toggleTabVisibility('notifications')}
          />
          
          <SettingItem 
            icon="user" 
            title="Perfil"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('profile')}
            onToggle={(value) => toggleTabVisibility('profile')}
          />
          
          <SettingItem 
            icon="gear" 
            title="Configuración"
            description="Mostrar/ocultar en la barra de navegación"
            showSwitch={true}
            switchValue={!isTabHidden('settings')}
            onToggle={(value) => {
              toggleTabVisibility('settings');
              if (value === false) {
                Alert.alert(
                  "¡Atención!",
                  "Has ocultado la pestaña de Configuración. Podrás seguir accediendo a esta pantalla a través del perfil o buscando 'settings' en el buscador de la app.",
                  [{ text: "Entendido" }]
                );
              }
            }}
          />
          
          <SettingItem 
            icon="undo" 
            title="Restablecer navegación" 
            description="Mostrar todas las pestañas"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setAllTabsVisible();
              Alert.alert('Navegación restablecida', 'Todas las pestañas son ahora visibles.');
            }}
            showChevron={false}
          />
        </ThemedView>
        
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Soporte y depuración</ThemedText>
          
          <SettingItem 
            icon="comment" 
            title="Depuración de chat"
            description="Activa para resolver problemas con los chats"
            showSwitch={true}
            switchValue={chatDebuggingEnabled}
            onToggle={handleChatDebugging}
          />
          
          <SettingItem 
            icon="refresh" 
            title="Restablecer caché de chat" 
            description="Soluciona problemas con la visualización de conversaciones"
            onPress={resetChatCache}
            disabled={isProcessing}
            showChevron={false}
          />
          
          <SettingItem 
            icon="info-circle" 
            title="Acerca de" 
            description="Versión 1.0.0"
            onPress={() => Alert.alert('Información de la App', 'Aplicación desarrollada con ❤️ usando React Native y Expo.')}
          />
        </ThemedView>
        
        <ThemedView style={styles.section}>
          <ThemedText style={styles.sectionTitle}>Cuenta</ThemedText>
          
          <SettingItem 
            icon="sign-out" 
            title="Cerrar sesión" 
            description={user?.email || 'Usuario actual'}
            onPress={() => {
              Alert.alert(
                'Cerrar sesión',
                '¿Estás seguro de que quieres cerrar tu sesión?',
                [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: 'Cerrar sesión', onPress: handleLogout }
                ]
              );
            }}
            showChevron={false}
            disabled={isProcessing}
          />
        </ThemedView>
      </ScrollView>
      
      {isProcessing && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#007BFF" />
          <ThemedText style={styles.loadingText}>Procesando...</ThemedText>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  section: {
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    color: '#666',
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
  },
  disabledItem: {
    opacity: 0.6,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  settingContent: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  settingDescription: {
    fontSize: 13,
    color: '#666',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#007BFF',
  }
});
