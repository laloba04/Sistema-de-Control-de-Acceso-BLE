import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert, 
  Modal, 
  TextInput,
  View,
  Animated,
  ScrollView
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import * as Haptics from 'expo-haptics';

// Esta función simula una API para gestionar roles
// En una implementación real, deberías conectarlo a Firebase
const mockRoles = [
  { id: '1', name: 'Administrador', permissions: ['all'] },
  { id: '2', name: 'Gerente', permissions: ['manage_members', 'view_finances', 'edit_schedules'] },
  { id: '3', name: 'Empleado', permissions: ['view_schedules', 'submit_reports'] },
  { id: '4', name: 'Contable', permissions: ['view_finances', 'edit_finances'] },
];

const availablePermissions = [
  { id: 'view_members', name: 'Ver miembros' },
  { id: 'manage_members', name: 'Gestionar miembros' },
  { id: 'view_finances', name: 'Ver finanzas' },
  { id: 'edit_finances', name: 'Editar finanzas' },
  { id: 'view_schedules', name: 'Ver horarios' },
  { id: 'edit_schedules', name: 'Editar horarios' },
  { id: 'submit_reports', name: 'Enviar informes' },
  { id: 'manage_reports', name: 'Gestionar informes' },
  { id: 'all', name: 'Todos los permisos' },
];

// Interfaces
interface Role {
  id: string;
  name: string;
  permissions: string[];
}

export default function TeamRolesScreen() {
  const { teamId } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleName, setRoleName] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [saveAnimation] = useState(new Animated.Value(0));
  const [successMessage, setSuccessMessage] = useState('');
  
  useEffect(() => {
    loadRoles();
  }, []);
  
  const loadRoles = async () => {
    try {
      setLoading(true);
      // Aquí deberías cargar los roles desde Firebase
      // Por ahora usamos datos de ejemplo
      setRoles(mockRoles);
    } catch (error) {
      console.error('Error loading roles:', error);
      Alert.alert('Error', 'No se pudieron cargar los roles');
    } finally {
      setLoading(false);
    }
  };
  
  const handleCreateRole = () => {
    setEditingRole(null);
    setRoleName('');
    setSelectedPermissions([]);
    setModalVisible(true);
  };
  
  const handleEditRole = (role: Role) => {
    setEditingRole(role);
    setRoleName(role.name);
    setSelectedPermissions([...role.permissions]);
    setModalVisible(true);
  };
  
  const togglePermission = (permissionId: string) => {
    setSelectedPermissions(prev => {
      if (permissionId === 'all') {
        // Si se selecciona 'all', eliminamos todos los demás
        return ['all'];
      }
      
      // Si ya tenemos 'all' seleccionado y se selecciona otro permiso, eliminamos 'all'
      if (prev.includes('all') && permissionId !== 'all') {
        const filtered = prev.filter(p => p !== 'all');
        if (filtered.includes(permissionId)) {
          return filtered.filter(p => p !== permissionId);
        } else {
          return [...filtered, permissionId];
        }
      }
      
      // Comportamiento normal de toggle
      if (prev.includes(permissionId)) {
        return prev.filter(p => p !== permissionId);
      } else {
        return [...prev, permissionId];
      }
    });
  };
  
  const handleSaveRole = () => {
    if (!roleName.trim()) {
      Alert.alert('Error', 'El nombre del rol es obligatorio');
      return;
    }
    
    if (selectedPermissions.length === 0) {
      Alert.alert('Error', 'Selecciona al menos un permiso');
      return;
    }
    
    try {
      if (editingRole) {
        // Actualizar rol existente
        const updatedRoles = roles.map(role => 
          role.id === editingRole.id 
            ? { ...role, name: roleName, permissions: selectedPermissions }
            : role
        );
        setRoles(updatedRoles);
        setSuccessMessage('Rol actualizado correctamente');
      } else {
        // Crear nuevo rol
        const newRole: Role = {
          id: Date.now().toString(), // En una implementación real, esto vendría de Firebase
          name: roleName,
          permissions: selectedPermissions
        };
        setRoles([...roles, newRole]);
        setSuccessMessage('Rol creado correctamente');
      }
      
      setModalVisible(false);
      
      // Mostrar animación de éxito
      Animated.timing(saveAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true
      }).start(() => {
        setTimeout(() => {
          Animated.timing(saveAnimation, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true
          }).start(() => {
            setSuccessMessage('');
          });
        }, 2000);
      });
      
    } catch (error) {
      console.error('Error saving role:', error);
      Alert.alert('Error', 'No se pudo guardar el rol');
    }
  };
  
  const handleDeleteRole = (roleId: string) => {
    Alert.alert(
      'Confirmar eliminación',
      '¿Estás seguro de que quieres eliminar este rol?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            setRoles(roles.filter(role => role.id !== roleId));
            setSuccessMessage('Rol eliminado correctamente');
            
            Animated.timing(saveAnimation, {
              toValue: 1,
              duration: 300,
              useNativeDriver: true
            }).start(() => {
              setTimeout(() => {
                Animated.timing(saveAnimation, {
                  toValue: 0,
                  duration: 300,
                  useNativeDriver: true
                }).start(() => {
                  setSuccessMessage('');
                });
              }, 2000);
            });
          }
        }
      ]
    );
  };
  
  const renderRole = ({ item }: { item: Role }) => {
    return (
      <ThemedView style={styles.roleItem}>
        <View style={styles.roleHeader}>
          <ThemedText style={styles.roleName}>{item.name}</ThemedText>
          
          <View style={styles.roleActions}>
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => handleEditRole(item)}
            >
              <FontAwesome name="pencil" size={16} color="#007BFF" />
            </TouchableOpacity>
            
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => handleDeleteRole(item.id)}
            >
              <FontAwesome name="trash" size={16} color="#FF3B30" />
            </TouchableOpacity>
          </View>
        </View>
        
        <View style={styles.permissionsList}>
          {item.permissions.includes('all') ? (
            <View style={styles.permissionTag}>
              <ThemedText style={styles.permissionText}>Todos los permisos</ThemedText>
            </View>
          ) : (
            item.permissions.map(permission => {
              const permInfo = availablePermissions.find(p => p.id === permission);
              return (
                <View key={permission} style={styles.permissionTag}>
                  <ThemedText style={styles.permissionText}>{permInfo?.name || permission}</ThemedText>
                </View>
              );
            })
          )}
        </View>
      </ThemedView>
    );
  };
  
  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={styles.loadingText}>Cargando roles...</ThemedText>
      </ThemedView>
    );
  }
  
  return (
    <>
      <Stack.Screen options={{ title: 'Roles de Equipo' }} />
      <ThemedView style={styles.container}>
        {successMessage ? (
          <Animated.View 
            style={[
              styles.successMessage, 
              { opacity: saveAnimation }
            ]}
          >
            <FontAwesome name="check-circle" size={20} color="#4CAF50" />
            <ThemedText style={styles.successText}>{successMessage}</ThemedText>
          </Animated.View>
        ) : null}
        
        <ThemedView style={styles.header}>
          <ThemedText type="subtitle">Roles y Permisos</ThemedText>
          
          <TouchableOpacity 
            style={styles.addButton}
            onPress={handleCreateRole}
          >
            <FontAwesome name="plus" size={16} color="#fff" />
            <ThemedText style={styles.addButtonText}>Nuevo rol</ThemedText>
          </TouchableOpacity>
        </ThemedView>
        
        <ThemedView style={styles.infoMessage}>
          <FontAwesome name="info-circle" size={16} color="#007BFF" />
          <ThemedText style={styles.infoText}>
            Los roles definen los permisos de los miembros del equipo
          </ThemedText>
        </ThemedView>
        
        <FlatList
          data={roles}
          renderItem={renderRole}
          keyExtractor={item => item.id}
          style={styles.rolesList}
          contentContainerStyle={styles.rolesListContent}
        />
        
        {/* Modal for creating/editing roles */}
        <Modal
          visible={modalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setModalVisible(false)}
        >
          <ThemedView style={styles.modalContainer}>
            <ThemedView style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <ThemedText type="subtitle">
                  {editingRole ? 'Editar Rol' : 'Nuevo Rol'}
                </ThemedText>
                
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setModalVisible(false)}
                >
                  <FontAwesome name="times" size={20} color="#666" />
                </TouchableOpacity>
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Nombre del rol *</ThemedText>
                <TextInput 
                  style={styles.input}
                  value={roleName}
                  onChangeText={setRoleName}
                  placeholder="Ej: Gerente de Finanzas"
                  placeholderTextColor="#999"
                />
              </View>
              
              <ThemedText style={styles.label}>Permisos *</ThemedText>
              <ScrollView style={styles.permissionsContainer}>
                {availablePermissions.map(permission => (
                  <TouchableOpacity
                    key={permission.id}
                    style={styles.checkboxRow}
                    onPress={() => togglePermission(permission.id)}
                  >
                    <View style={[
                      styles.checkbox,
                      selectedPermissions.includes(permission.id) && styles.checkboxSelected
                    ]}>
                      {selectedPermissions.includes(permission.id) && (
                        <FontAwesome name="check" size={12} color="#fff" />
                      )}
                    </View>
                    <ThemedText style={styles.checkboxLabel}>{permission.name}</ThemedText>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              
              <View style={styles.modalFooter}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setModalVisible(false)}
                >
                  <ThemedText>Cancelar</ThemedText>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[styles.saveButton, (!roleName.trim() || selectedPermissions.length === 0) && styles.disabledButton]}
                  onPress={handleSaveRole}
                  disabled={!roleName.trim() || selectedPermissions.length === 0}
                >
                  <ThemedText style={styles.saveButtonText}>Guardar</ThemedText>
                </TouchableOpacity>
              </View>
            </ThemedView>
          </ThemedView>
        </Modal>
      </ThemedView>
    </>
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
  loadingText: {
    marginTop: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  addButton: {
    backgroundColor: '#007BFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  addButtonText: {
    color: '#fff',
    marginLeft: 6,
    fontWeight: '500',
  },
  infoMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  infoText: {
    marginLeft: 8,
    color: '#0D47A1',
    flex: 1,
  },
  rolesList: {
    flex: 1,
  },
  rolesListContent: {
    paddingBottom: 20,
  },
  roleItem: {
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#007BFF',
  },
  roleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  roleName: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  roleActions: {
    flexDirection: 'row',
  },
  editButton: {
    padding: 8,
    marginRight: 8,
  },
  deleteButton: {
    padding: 8,
  },
  permissionsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  permissionTag: {
    backgroundColor: '#E3F2FD',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 16,
    marginRight: 6,
    marginBottom: 6,
  },
  permissionText: {
    color: '#0D47A1',
    fontSize: 12,
  },
  successMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  successText: {
    color: '#4CAF50',
    marginLeft: 8,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  closeButton: {
    padding: 6,
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  permissionsContainer: {
    maxHeight: 300,
    marginBottom: 16,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#ccc',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  checkboxSelected: {
    backgroundColor: '#007BFF',
    borderColor: '#007BFF',
  },
  checkboxLabel: {
    fontSize: 16,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
  },
  cancelButton: {
    padding: 10,
    marginRight: 10,
  },
  saveButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  disabledButton: {
    backgroundColor: '#ccc',
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
