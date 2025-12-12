import React, { useState, useEffect } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, ActivityIndicator, Alert, View, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { createUserProfile } from '@/firebase/firestore';
// Import Picker component conditionally to avoid the ViewManagerResolver error
import { FontAwesome } from '@expo/vector-icons';

// Import alternative UI for Android
// We're going to use a simple button dropdown instead of the native Picker on Android
// which should avoid the RNCAndroidDialogPicker error

export default function RegisterScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('employee');
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('');
  const [position, setPosition] = useState('');
  const [managerCode, setManagerCode] = useState('');
  const [adminCode, setAdminCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showRolePicker, setShowRolePicker] = useState(false);
  
  const { register } = useAuth();
  const router = useRouter();

  // Auto-generate display name from email when email changes
  useEffect(() => {
    if (email && !displayName) {
      const autoName = email.split('@')[0];
      setDisplayName(autoName);
    }
  }, [email]);

  // Role selection options
  const roles = [
    { label: 'Employee', value: 'employee' },
    { label: 'Manager', value: 'manager' },
    { label: 'Administrator', value: 'admin' }
  ];

  // Safer role selection function
  const selectRole = (selectedRole: string) => {
    setRole(selectedRole);
    setShowRolePicker(false);
  };

  const validateForm = () => {
    if (!email || !password || !confirmPassword || !displayName) {
      Alert.alert('Error', 'Please fill in all required fields');
      return false;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return false;
    }

    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return false;
    }

    if (!department && role !== 'admin') {
      Alert.alert('Error', 'Department is required');
      return false;
    }

    // Role specific validations
    if (role === 'manager' && !managerCode) {
      Alert.alert('Error', 'Manager authorization code is required');
      return false;
    }

    if (role === 'admin' && !adminCode) {
      Alert.alert('Error', 'Admin authorization code is required');
      return false;
    }

    // Validate authorization codes (in a real app, these would be checked against a database)
    if (role === 'manager' && managerCode !== 'MGR2023') {
      Alert.alert('Error', 'Invalid manager authorization code');
      return false;
    }

    if (role === 'admin' && adminCode !== 'ADMIN2023') {
      Alert.alert('Error', 'Invalid admin authorization code');
      return false;
    }

    return true;
  };

  const handleRegister = async () => {
    if (!validateForm()) {
      return;
    }

    setIsLoading(true);
    try {
      // Type safety for register function - use any to bypass TypeScript errors temporarily
      // This is a workaround for the type mismatch between JS and TS
      const registerFn = register as any;
      const user = await registerFn(email, password);
      
      // Create a profile with the selected role and additional info
      if (user && user.uid) {
        const userProfile = {
          email: user.email,
          displayName: displayName,
          role: role,
          createdAt: new Date(),
          department: department || null,
          position: position || null,
          // Add role-specific fields
          ...(role === 'manager' && { isManager: true }),
          ...(role === 'admin' && { isAdmin: true }),
        };
        
        await createUserProfile(user.uid, userProfile);
      }
      
      Alert.alert(
        'Registration Successful', 
        `Welcome ${displayName}! You have registered as a ${role}.`,
        [{ text: 'OK', onPress: () => router.replace('/(tabs)') }]
      );
    } catch (error: any) {
      Alert.alert('Registration Failed', error?.message || 'An unknown error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  // Custom role selector component to avoid using the native Picker component
  const renderRoleSelector = () => {
    return (
      <View style={styles.pickerContainer}>
        <ThemedText style={styles.pickerLabel}>Select your role:</ThemedText>
        
        <TouchableOpacity 
          style={styles.roleSelector}
          onPress={() => setShowRolePicker(!showRolePicker)}
        >
          <ThemedText style={styles.roleSelectorText}>
            {roles.find(r => r.value === role)?.label || 'Select role'}
          </ThemedText>
          <FontAwesome name={showRolePicker ? "chevron-up" : "chevron-down"} size={16} color="#666" />
        </TouchableOpacity>
        
        {showRolePicker && (
          <View style={styles.roleOptions}>
            {roles.map((r) => (
              <TouchableOpacity 
                key={r.value} 
                style={[
                  styles.roleOption,
                  role === r.value ? styles.roleOptionSelected : null
                ]}
                onPress={() => selectRole(r.value)}
              >
                <ThemedText style={role === r.value ? styles.roleOptionTextSelected : styles.roleOptionText}>
                  {r.label}
                </ThemedText>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  // Rest of your component implementation...

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ flex: 1 }}
    >
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <ThemedView style={styles.container}>
          <View style={styles.header}>
            <FontAwesome name="user-plus" size={40} color="#007BFF" style={styles.headerIcon} />
            <ThemedText type="title" style={styles.title}>Create Account</ThemedText>
          </View>
          
          <View style={styles.fieldContainer}>
            <FontAwesome name="user" size={20} color="#666" style={styles.fieldIcon} />
            <TextInput
              style={[styles.input, styles.fieldInput]}
              placeholder="Display Name"
              value={displayName}
              onChangeText={setDisplayName}
            />
          </View>
          
          <View style={styles.fieldContainer}>
            <FontAwesome name="envelope" size={20} color="#666" style={styles.fieldIcon} />
            <TextInput
              style={[styles.input, styles.fieldInput]}
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
          
          <View style={styles.fieldContainer}>
            <FontAwesome name="lock" size={20} color="#666" style={styles.fieldIcon} />
            <TextInput
              style={[styles.input, styles.fieldInput]}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>
          
          <View style={styles.fieldContainer}>
            <FontAwesome name="check-circle" size={20} color="#666" style={styles.fieldIcon} />
            <TextInput
              style={[styles.input, styles.fieldInput]}
              placeholder="Confirm Password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
            />
          </View>
          
          {/* Custom role selector to avoid using the native Picker component */}
          {renderRoleSelector()}
          
          {/* Show department field for employees and managers */}
          {role !== 'admin' && (
            <View style={styles.fieldContainer}>
              <FontAwesome name="building" size={20} color="#666" style={styles.fieldIcon} />
              <TextInput
                style={[styles.input, styles.fieldInput]}
                placeholder="Department"
                value={department}
                onChangeText={setDepartment}
              />
            </View>
          )}
          
          {/* Show position field for everyone */}
          <View style={styles.fieldContainer}>
            <FontAwesome name="id-badge" size={20} color="#666" style={styles.fieldIcon} />
            <TextInput
              style={[styles.input, styles.fieldInput]}
              placeholder="Position/Title"
              value={position}
              onChangeText={setPosition}
            />
          </View>
          
          {/* Render additional fields based on role */}
          {role === 'manager' && (
            <>
              <View style={styles.fieldContainer}>
                <FontAwesome name="key" size={20} color="#666" style={styles.fieldIcon} />
                <TextInput
                  style={[styles.input, styles.fieldInput]}
                  placeholder="Manager Authorization Code"
                  value={managerCode}
                  onChangeText={setManagerCode}
                  secureTextEntry
                />
              </View>
              <ThemedText style={styles.helperText}>
                Managers can view attendance records for their department.
              </ThemedText>
            </>
          )}
          
          {role === 'admin' && (
            <>
              <View style={styles.fieldContainer}>
                <FontAwesome name="lock" size={20} color="#666" style={styles.fieldIcon} />
                <TextInput
                  style={[styles.input, styles.fieldInput]}
                  placeholder="Admin Authorization Code"
                  value={adminCode}
                  onChangeText={setAdminCode}
                  secureTextEntry
                />
              </View>
              <ThemedText style={styles.helperText}>
                Administrators have full access to all attendance records and system settings.
              </ThemedText>
            </>
          )}
          
          {role === 'employee' && (
            <ThemedText style={styles.helperText}>
              Employees can log their own attendance and view their personal statistics.
            </ThemedText>
          )}
          
          <TouchableOpacity 
            style={styles.button}
            onPress={handleRegister}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <FontAwesome name="user-plus" size={18} color="#fff" style={styles.buttonIcon} />
                <ThemedText style={styles.buttonText}>Register</ThemedText>
              </>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity onPress={() => router.back()} style={styles.loginLink}>
            <FontAwesome name="sign-in" size={16} color="#007BFF" style={styles.loginIcon} />
            <ThemedText style={styles.loginText}>
              Already have an account? Login here
            </ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  headerIcon: {
    marginBottom: 10,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  fieldContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 15,
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  fieldIcon: {
    padding: 10,
  },
  fieldInput: {
    flex: 1,
    marginBottom: 0,
    borderWidth: 0,
  },
  input: {
    width: '100%',
    padding: 15,
    borderRadius: 8,
    backgroundColor: '#f9f9f9',
    marginBottom: 15,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  pickerContainer: {
    width: '100%',
    marginBottom: 15,
  },
  pickerLabel: {
    marginBottom: 5,
    fontSize: 16,
    fontWeight: '500',
  },
  roleSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    backgroundColor: '#f9f9f9',
  },
  roleSelectorText: {
    fontSize: 16,
  },
  roleOptions: {
    marginTop: 5,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  roleOption: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  roleOptionSelected: {
    backgroundColor: '#f0f8ff',
  },
  roleOptionText: {
    fontSize: 16,
  },
  roleOptionTextSelected: {
    fontSize: 16,
    color: '#007BFF',
    fontWeight: '500',
  },
  button: {
    backgroundColor: '#007BFF',
    padding: 15,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    flexDirection: 'row',
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
  buttonIcon: {
    marginRight: 8,
  },
  loginLink: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  loginIcon: {
    marginRight: 8,
  },
  loginText: {
    color: '#007BFF',
    marginTop: 15,
    fontWeight: '500',
  },
  helperText: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    marginBottom: 15,
    paddingHorizontal: 10,
  },
});
