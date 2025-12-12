import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert, 
  ScrollView, 
  View,
  Keyboard,
  Platform,
  KeyboardAvoidingView
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { getUserProfile, createUserProfile } from '@/firebase/firestore';

// Define interfaces for TypeScript
interface User {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

interface ProfileData {
  displayName: string;
  phoneNumber: string;
  department: string;
  role: 'employee' | 'manager' | 'admin';
  bio: string;
  position: string;
  [key: string]: string | 'employee' | 'manager' | 'admin';
}

interface ProfileEditorProps {
  user: User | null;
  onComplete?: () => void;
  onCancel?: () => void;
}

export default function ProfileEditor({ user, onComplete, onCancel }: ProfileEditorProps) {
  const [profile, setProfile] = useState<ProfileData>({
    displayName: '',
    phoneNumber: '',
    department: '',
    role: 'employee',
    bio: '',
    position: ''
  });
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  
  // Referencias para los campos de texto
  const displayNameRef = useRef<TextInput>(null);
  const phoneNumberRef = useRef<TextInput>(null);
  const departmentRef = useRef<TextInput>(null);
  const roleRef = useRef<TextInput>(null);
  const bioRef = useRef<TextInput>(null);
  const positionRef = useRef<TextInput>(null);
  
  // Monitor keyboard state
  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    
    const keyboardDidHideListener = Keyboard.addListener(
      'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    
    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, []);
  
  // Load profile data when component mounts
  useEffect(() => {
    if (user && user.uid) {
      loadUserProfile();
    }
  }, [user]);
  
  const loadUserProfile = async () => {
    if (!user?.uid) return;
    
    try {
      setLoading(true);
      const userProfile = await getUserProfile(user.uid);
      
      if (userProfile) {
        setProfile({
          displayName: userProfile.displayName || user.displayName || '',
          phoneNumber: userProfile.phoneNumber || '',
          department: userProfile.department || '',
          role: userProfile.role || 'employee',
          bio: userProfile.bio || '',
          position: userProfile.position || ''
        });
      } else {
        // If no profile exists yet, default to user's basic info
        setProfile({
          ...profile,
          displayName: user.displayName || user.email?.split('@')[0] || '',
        });
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      setError('Failed to load profile data. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  
  const handleInputChange = (field: keyof ProfileData, value: string) => {
    setProfile(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Force focus on specific input with improved handling for all platforms
  const focusInput = (inputRef: React.RefObject<TextInput>) => {
    if (inputRef.current) {
      // Asegurarse de que el teclado permanezca visible
      Keyboard.dismiss();

      // Pequeño retraso para asegurar que cualquier operación pendiente del teclado haya terminado
      setTimeout(() => {
        if (inputRef.current) {
          inputRef.current.focus();
        }
      }, 100);
    }
  };
  
  const handleSave = async () => {
    if (!user?.uid) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }
    
    if (!profile.displayName.trim()) {
      Alert.alert('Error', 'Display name is required');
      focusInput(displayNameRef);
      return;
    }
    
    setSaving(true);
    try {
      await createUserProfile(user.uid, {
        ...profile,
        displayName: profile.displayName.trim(),
        updatedAt: new Date()
      });
      
      Alert.alert(
        'Success', 
        'Profile updated successfully', 
        [{ text: 'OK', onPress: onComplete }]
      );
    } catch (error) {
      console.error('Save profile error:', error);
      setError('Failed to save profile. Please try again.');
      Alert.alert('Error', 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };
  
  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
      </ThemedView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView 
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="none"
      >
        <View style={styles.helpBanner}>
          <FontAwesome name="info-circle" size={18} color="#007BFF" />
          <ThemedText style={styles.helpText}>
            Toca los campos o los iconos de edición para modificar tu perfil
          </ThemedText>
        </View>

        {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
        
        {/* Display Name */}
        <View style={styles.fieldContainer}>
          <ThemedText style={styles.label}>Nombre completo</ThemedText>
          <View style={styles.inputWrapper}>
            <TextInput
              ref={displayNameRef}
              style={styles.input}
              placeholder="Ingresa tu nombre completo"
              value={profile.displayName}
              onChangeText={(value) => handleInputChange('displayName', value)}
              placeholderTextColor="#888"
              autoCorrect={false}
              underlineColorAndroid="transparent"
            />
            <TouchableOpacity 
              style={styles.focusButton}
              onPress={() => focusInput(displayNameRef)}
            >
              <FontAwesome name="edit" size={14} color="#007BFF" />
            </TouchableOpacity>
          </View>
        </View>
        
        {/* Phone */}
        <View style={styles.fieldContainer}>
          <ThemedText style={styles.label}>Teléfono</ThemedText>
          <View style={styles.inputWrapper}>
            <TextInput
              ref={phoneNumberRef}
              style={styles.input}
              placeholder="Ingresa tu número de teléfono"
              value={profile.phoneNumber}
              onChangeText={(value) => handleInputChange('phoneNumber', value)}
              placeholderTextColor="#888"
              keyboardType="phone-pad"
              underlineColorAndroid="transparent"
            />
            <TouchableOpacity 
              style={styles.focusButton}
              onPress={() => focusInput(phoneNumberRef)}
            >
              <FontAwesome name="edit" size={14} color="#007BFF" />
            </TouchableOpacity>
          </View>
        </View>
        
        {/* Department */}
        <View style={styles.fieldContainer}>
          <ThemedText style={styles.label}>Departamento</ThemedText>
          <View style={styles.inputWrapper}>
            <TextInput
              ref={departmentRef}
              style={styles.input}
              placeholder="Ingresa tu departamento"
              value={profile.department}
              onChangeText={(value) => handleInputChange('department', value)}
              placeholderTextColor="#888"
              autoCorrect={false}
              underlineColorAndroid="transparent"
            />
            <TouchableOpacity 
              style={styles.focusButton}
              onPress={() => focusInput(departmentRef)}
            >
              <FontAwesome name="edit" size={14} color="#007BFF" />
            </TouchableOpacity>
          </View>
        </View>
        
        {/* Position */}
        <View style={styles.fieldContainer}>
          <ThemedText style={styles.label}>Cargo/Posición</ThemedText>
          <View style={styles.inputWrapper}>
            <TextInput
              ref={positionRef}
              style={styles.input}
              placeholder="Ej: Desarrollador, Diseñador"
              value={profile.position}
              onChangeText={(value) => handleInputChange('position', value)}
              placeholderTextColor="#888"
              autoCorrect={false}
              underlineColorAndroid="transparent"
            />
            <TouchableOpacity 
              style={styles.focusButton}
              onPress={() => focusInput(positionRef)}
            >
              <FontAwesome name="edit" size={14} color="#007BFF" />
            </TouchableOpacity>
          </View>
        </View>
        
        {/* Bio */}
        <View style={styles.fieldContainer}>
          <ThemedText style={styles.label}>Biografía</ThemedText>
          <View style={[styles.inputWrapper, styles.textAreaWrapper]}>
            <TextInput
              ref={bioRef}
              style={[styles.input, styles.textArea]}
              placeholder="Cuéntanos sobre ti"
              value={profile.bio}
              onChangeText={(value) => handleInputChange('bio', value)}
              placeholderTextColor="#888"
              multiline={true}
              numberOfLines={4}
              textAlignVertical="top"
              underlineColorAndroid="transparent"
            />
            <TouchableOpacity 
              style={[styles.focusButton, styles.textAreaButton]}
              onPress={() => focusInput(bioRef)}
            >
              <FontAwesome name="edit" size={14} color="#007BFF" />
            </TouchableOpacity>
          </View>
        </View>
        
        <View style={styles.buttonRow}>
          {onCancel && (
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={onCancel}
              disabled={saving}
              activeOpacity={0.7}
            >
              <ThemedText style={styles.cancelButtonText}>Cancelar</ThemedText>
            </TouchableOpacity>
          )}
          
          <TouchableOpacity
            style={[styles.saveButton, onCancel ? { flex: 1 } : { width: '100%' }]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.7}
          >
            {saving ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <ThemedText style={styles.saveButtonText}>Guardar Perfil</ThemedText>
            )}
          </TouchableOpacity>
        </View>
        
        {/* Keyboard status indicator (helpful for debugging) */}
        {__DEV__ && (
          <View style={styles.debugContainer}>
            <ThemedText style={styles.debugText}>
              Keyboard: {keyboardVisible ? 'Visible' : 'Hidden'}
            </ThemedText>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    padding: 20,
    paddingBottom: 30,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: 'red',
    marginBottom: 15,
    textAlign: 'center',
  },
  helpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e6f2ff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#cce5ff',
  },
  helpText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: '#0056b3',
  },
  fieldContainer: {
    marginBottom: 20,
  },
  label: {
    marginBottom: 8,
    fontWeight: '500',
    fontSize: 16,
  },
  inputWrapper: {
    backgroundColor: '#f2f2f2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#000000',
    height: '100%',
  },
  textAreaWrapper: {
    height: 120,
    alignItems: 'flex-start',
  },
  textArea: {
    height: '100%',
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  textAreaButton: {
    alignSelf: 'flex-start',
    marginTop: 12,
  },
  focusButton: {
    padding: 10,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  saveButton: {
    backgroundColor: '#007BFF',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  cancelButton: {
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    marginRight: 10,
    flex: 1,
  },
  cancelButtonText: {
    color: '#666',
    fontWeight: '500',
    fontSize: 16,
  },
  debugContainer: {
    marginTop: 20,
    padding: 10,
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
  },
  debugText: {
    fontSize: 14,
    color: '#666',
  },
});
