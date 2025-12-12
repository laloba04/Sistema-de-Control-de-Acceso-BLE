import React, { useEffect, useState } from 'react';
import { 
  StyleSheet, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Modal, 
  TextInput,
  ActivityIndicator,
  Alert,
  FlatList
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useAuth } from '@/context/AuthContext';
import { 
  createTeam, 
  getUserProfile, 
  getUsersInDepartment,
  getUserTeams,
  addTeamMember, // Changed from addUserToTeam
  getTeamMembers,
  updateTeam
} from '@/firebase/firestore';

// Interfaces
interface User {
  uid: string;
  email: string | null;
  displayName?: string | null;
}

interface TeamMember {
  id: string;
  displayName?: string;
  email?: string | null | undefined;
  role?: string;
  uid?: string;
}

interface UserProfile {
  id: string;
  uid?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string | null;
  email: string | null | undefined;
  role?: 'employee' | 'manager' | 'admin';
  phone?: string;
  photoURL?: string | null;
  macAddress?: string;
  deviceName?: string;
  department?: string;
  createdAt?: any;
  updatedAt?: any;
}

interface WorkGroup {
  id: string;
  name: string;
  description: string;
  managerId: string;
  memberCount?: number;
  members: string[];
  createdBy?: string;
  createdAt?: any;
}

export default function GroupManagementScreen() {
  const { user } = useAuth() as { user: User | null };
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [workGroups, setWorkGroups] = useState<WorkGroup[]>([]);
  const [departmentUsers, setDepartmentUsers] = useState<UserProfile[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<WorkGroup | null>(null);
  const [groupMembers, setGroupMembers] = useState<TeamMember[]>([]);
  
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  
  // Form states
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  
  useEffect(() => {
    const loadData = async () => {
      if (!user?.uid) return;
      
      try {
        // Load user profile to check permissions
        const profile = await getUserProfile(user.uid);
        setUserProfile(profile);
        
        // Only managers and admins can access this page
        if (profile?.role !== 'manager' && profile?.role !== 'admin') {
          Alert.alert(
            'Acceso denegado', 
            'No tienes permiso para acceder a esta sección.',
            [{ text: 'OK', onPress: () => router.replace('/' as any) }]
          );
          return;
        }
        
        // Load groups managed by this user
        const groups = await getUserTeams(user.uid);
        setWorkGroups(groups);
        
        // Load available users in the same department (for adding to groups)
        if (profile && 'department' in profile) {
          const users = await getUsersInDepartment(profile.department as string);
          setDepartmentUsers(users);
        }
        
        setLoading(false);
      } catch (error) {
        console.error('Error loading data:', error);
        setLoading(false);
        Alert.alert('Error', 'No se pudieron cargar los datos de grupos');
      }
    };
    
    loadData();
  }, [user, router]);
  
  // Create a new work group
  const handleCreateGroup = async () => {
    if (!user?.uid || !groupName.trim()) {
      Alert.alert('Error', 'Por favor ingresa un nombre para el grupo');
      return;
    }
    
    try {
      setLoading(true);
      
      // Ensure we have valid values for all fields, preventing undefined
      const createdByName = userProfile?.displayName || 
                           user.displayName || 
                           (user.email ? user.email : 'Usuario sin nombre');
      
      const newGroup = {
        name: groupName.trim() || 'Grupo sin nombre',
        description: groupDescription.trim() || '',
        managerId: user.uid,
        members: [user.uid], // Manager is automatically a member
        createdBy: user.uid,
        createdByName: createdByName
      };
      
      console.log('Creating group with data:', JSON.stringify(newGroup, null, 2));
      
      const createdGroupId = await createTeam(newGroup);
      
      // Update local state
      setWorkGroups(prev => [...prev, { ...newGroup, id: createdGroupId }]);
      
      // Reset form
      setGroupName('');
      setGroupDescription('');
      setShowCreateModal(false);
      setLoading(false);
      
      Alert.alert('Éxito', 'Grupo de trabajo creado correctamente');
    } catch (error) {
      console.error('Error creating group:', error);
      setLoading(false);
      Alert.alert('Error', 'No se pudo crear el grupo de trabajo');
    }
  };
  
  // Open group details and load members
  const handleSelectGroup = async (group: WorkGroup) => {
    setSelectedGroup(group);
    
    try {
      // Load members of this group
      const members = await getTeamMembers(group.id);
      setGroupMembers(members);
    } catch (error) {
      console.error('Error loading group members:', error);
    }
    
    setShowEditModal(true);
  };
  
  // Update an existing group
  const handleUpdateGroup = async () => {
    if (!selectedGroup?.id) return;
    
    try {
      setLoading(true);
      
      const updatedGroup = {
        ...selectedGroup,
        name: groupName.trim(),
        description: groupDescription.trim(),
      };
      
      await updateTeam(selectedGroup.id, updatedGroup);
      
      // Update local state
      setWorkGroups(prev => prev.map(g => 
        g.id === selectedGroup.id ? updatedGroup : g
      ));
      
      setShowEditModal(false);
      setLoading(false);
      Alert.alert('Éxito', 'Grupo actualizado correctamente');
    } catch (error) {
      console.error('Error updating group:', error);
      setLoading(false);
      Alert.alert('Error', 'No se pudo actualizar el grupo');
    }
  };
  
  // Add a user to the selected group
  const handleAddMember = async (memberUid: string) => {
    if (!selectedGroup?.id || !memberUid) return;
    
    try {
      await addTeamMember(selectedGroup.id, memberUid);
      
      // Reload members
      const members = await getTeamMembers(selectedGroup.id);
      setGroupMembers(members);
      
      // Update group in local state
      setSelectedGroup(prev => {
        if (!prev) return null;
        
        const updatedMembers = [...prev.members];
        if (!updatedMembers.includes(memberUid)) {
          updatedMembers.push(memberUid);
        }
        
        return {
          ...prev,
          members: updatedMembers,
          memberCount: updatedMembers.length
        };
      });
      
      setWorkGroups(prev => prev.map(g => 
        g.id === selectedGroup.id 
          ? { ...g, memberCount: (g.members.length + 1) } 
          : g
      ));
      
      setShowAddMemberModal(false);
    } catch (error) {
      console.error('Error adding member:', error);
      Alert.alert('Error', 'No se pudo añadir el miembro al grupo');
    }
  };
  
  // Remove a user from the selected group
  const handleRemoveMember = async (memberUid: string) => {
    if (!selectedGroup?.id || !memberUid) return;
    
    // Cannot remove the manager (creator)
    if (memberUid === selectedGroup.managerId || memberUid === selectedGroup.createdBy) {
      Alert.alert('Error', 'No puedes eliminar al administrador del grupo');
      return;
    }
    
    try {
      // Since removeUserFromTeam doesn't exist, use updateTeam to remove the member
      const updatedMembers = selectedGroup.members.filter(id => id !== memberUid);
      
      await updateTeam(selectedGroup.id, {
        members: updatedMembers,
        memberCount: updatedMembers.length
      });
      
      // Update local state
      setGroupMembers(prev => prev.filter(m => m.uid !== memberUid && m.id !== memberUid));
      
      setSelectedGroup(prev => {
        if (!prev) return null;
        return {
          ...prev,
          members: prev.members.filter(id => id !== memberUid),
          memberCount: prev.members.filter(id => id !== memberUid).length
        };
      });
      
      setWorkGroups(prev => prev.map(g => 
        g.id === selectedGroup.id 
          ? { 
              ...g, 
              members: g.members.filter(id => id !== memberUid),
              memberCount: g.members.filter(id => id !== memberUid).length
            } 
          : g
      ));
    } catch (error) {
      console.error('Error removing member:', error);
      Alert.alert('Error', 'No se pudo eliminar al miembro del grupo');
    }
  };
  
  // Filter users that are not already in the group
  const getAvailableUsers = () => {
    if (!selectedGroup) return [];
    
    return departmentUsers.filter(user => 
      !selectedGroup.members.includes(user.uid || '')
    );
  };

  // Render a work group item
  const renderGroupItem = ({ item }: { item: WorkGroup }) => (
    <TouchableOpacity 
      style={styles.groupItem}
      onPress={() => handleSelectGroup(item)}
    >
      <View style={styles.groupHeader}>
        <ThemedText style={styles.groupName}>{item.name}</ThemedText>
        <View style={styles.memberCount}>
          <FontAwesome name="users" size={16} color="#007BFF" />
          <ThemedText style={styles.memberCountText}>
            {item.memberCount || item.members?.length || 0}
          </ThemedText>
        </View>
      </View>
      
      {item.description && (
        <ThemedText style={styles.groupDescription}>
          {item.description}
        </ThemedText>
      )}
      
      <View style={styles.groupActions}>
        <TouchableOpacity 
          style={[styles.actionButton, styles.editButton]}
          onPress={() => handleSelectGroup(item)}
        >
          <FontAwesome name="edit" size={16} color="#FFFFFF" />
          <ThemedText style={styles.actionButtonText}>Editar</ThemedText>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.actionButton, styles.scheduleButton]}
          onPress={() => router.push(`/schedule-management/${item.id}` as any)}
        >
          <FontAwesome name="calendar" size={16} color="#FFFFFF" />
          <ThemedText style={styles.actionButtonText}>Horarios</ThemedText>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
  
  // Render a user item in member selection
  const renderUserItem = ({ item }: { item: UserProfile }) => (
    <TouchableOpacity
      style={styles.userItem}
      onPress={() => handleAddMember(item.uid || '')}
    >
      <FontAwesome name="user-circle" size={36} color="#007BFF" />
      <View style={styles.userInfo}>
        <ThemedText style={styles.userName}>
          {item.displayName || 'Usuario'}
        </ThemedText>
        <ThemedText style={styles.userEmail}>
          {item.email}
        </ThemedText>
        <ThemedText style={styles.userRole}>
          {item.role === 'admin' ? 'Administrador' : 
           item.role === 'manager' ? 'Encargado' : 'Empleado'}
        </ThemedText>
      </View>
    </TouchableOpacity>
  );
  
  // Render a member item with remove option
  const renderMemberItem = ({ item }: { item: TeamMember }) => {
    const isManager = selectedGroup && 
      (item.uid === selectedGroup.managerId || item.id === selectedGroup.managerId || 
       item.uid === selectedGroup.createdBy || item.id === selectedGroup.createdBy);
    
    return (
      <View style={styles.memberItem}>
        <View style={styles.memberInfo}>
          <FontAwesome
            name={isManager ? "user-circle" : "user"}
            size={36}
            color={isManager ? "#4CAF50" : "#007BFF"} 
          />
          <View style={styles.userInfo}>
            <ThemedText style={styles.userName}>
              {item.displayName || 'Usuario'}
              {isManager && " (Administrador)"}
            </ThemedText>
            <ThemedText style={styles.userEmail}>
              {item.email || 'Sin correo'}
            </ThemedText>
          </View>
        </View>
        
        {!isManager && (
          <TouchableOpacity
            style={styles.removeButton}
            onPress={() => handleRemoveMember(item.uid || item.id || '')}
          >
            <FontAwesome name="trash" size={20} color="#F44336" />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <>
      <Stack.Screen 
        options={{ 
          title: 'Gestión de Grupos',
          headerLargeTitle: true,
        }} 
      />
      
      <View style={styles.container}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007BFF" />
            <ThemedText style={styles.loadingText}>Cargando datos...</ThemedText>
          </View>
        ) : (
          <>
            <View style={styles.header}>
              <ThemedText type="subtitle">Tus Grupos de Trabajo</ThemedText>
              <TouchableOpacity 
                style={styles.createButton}
                onPress={() => setShowCreateModal(true)}
              >
                <FontAwesome name="plus" size={16} color="#FFFFFF" />
                <ThemedText style={styles.createButtonText}>Crear Grupo</ThemedText>
              </TouchableOpacity>
            </View>
            
            {workGroups.length === 0 ? (
              <ThemedView style={styles.emptyState}>
                <FontAwesome name="users" size={48} color="#CCCCCC" />
                <ThemedText style={styles.emptyStateText}>
                  No tienes grupos de trabajo
                </ThemedText>
                <ThemedText style={styles.emptyStateSubtext}>
                  Crea un nuevo grupo para gestionar empleados y horarios
                </ThemedText>
                <TouchableOpacity 
                  style={styles.emptyStateButton}
                  onPress={() => setShowCreateModal(true)}
                >
                  <FontAwesome name="plus" size={16} color="#FFFFFF" />
                  <ThemedText style={styles.createButtonText}>
                    Crear mi primer grupo
                  </ThemedText>
                </TouchableOpacity>
              </ThemedView>
            ) : (
              <FlatList
                data={workGroups}
                renderItem={renderGroupItem}
                keyExtractor={item => item.id}
                contentContainerStyle={styles.groupsList}
              />
            )}
          </>
        )}
      </View>
      
      {/* Modal para crear un nuevo grupo */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showCreateModal}
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView style={styles.modalContent}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              Crear Nuevo Grupo de Trabajo
            </ThemedText>
            
            <View style={styles.inputContainer}>
              <ThemedText>Nombre del grupo</ThemedText>
              <TextInput
                style={styles.textInput}
                value={groupName}
                onChangeText={setGroupName}
                placeholder="Ej: Departamento de Marketing"
              />
            </View>
            
            <View style={styles.inputContainer}>
              <ThemedText>Descripción (opcional)</ThemedText>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={groupDescription}
                onChangeText={setGroupDescription}
                multiline
                numberOfLines={4}
                placeholder="Describe el propósito del grupo"
              />
            </View>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowCreateModal(false)}
              >
                <ThemedText style={styles.buttonText}>Cancelar</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton]}
                onPress={handleCreateGroup}
              >
                <ThemedText style={styles.buttonText}>Crear Grupo</ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>
        </View>
      </Modal>
      
      {/* Modal para editar grupo */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showEditModal && selectedGroup !== null}
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView style={styles.modalContent}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              Editar Grupo
            </ThemedText>
            
            <View style={styles.inputContainer}>
              <ThemedText>Nombre del grupo</ThemedText>
              <TextInput
                style={styles.textInput}
                value={groupName}
                onChangeText={setGroupName}
                placeholder="Nombre del grupo"
              />
            </View>
            
            <View style={styles.inputContainer}>
              <ThemedText>Descripción</ThemedText>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={groupDescription}
                onChangeText={setGroupDescription}
                multiline
                numberOfLines={4}
                placeholder="Descripción del grupo"
              />
            </View>
            
            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={styles.actionLink}
                onPress={() => {
                  setShowEditModal(false);
                  setShowMembersModal(true);
                }}
              >
                <FontAwesome name="users" size={16} color="#007BFF" />
                <ThemedText style={styles.actionLinkText}>
                  Gestionar Miembros ({selectedGroup?.members?.length || 0})
                </ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.actionLink}
                onPress={() => {
                  if (selectedGroup) {
                    setShowEditModal(false);
                    router.push(`/schedule-management/${selectedGroup.id}` as any);
                  }
                }}
              >
                <FontAwesome name="calendar" size={16} color="#007BFF" />
                <ThemedText style={styles.actionLinkText}>
                  Gestionar Horarios
                </ThemedText>
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowEditModal(false)}
              >
                <ThemedText style={styles.buttonText}>Cancelar</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton]}
                onPress={handleUpdateGroup}
              >
                <ThemedText style={styles.buttonText}>Guardar</ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>
        </View>
      </Modal>
      
      {/* Modal para gestionar miembros */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showMembersModal && selectedGroup !== null}
        onRequestClose={() => setShowMembersModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView style={styles.modalContent}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              Miembros del Grupo
            </ThemedText>
            
            <View style={styles.memberHeader}>
              <ThemedText style={styles.groupName}>{selectedGroup?.name}</ThemedText>
              <TouchableOpacity
                style={styles.addMemberButton}
                onPress={() => {
                  setShowMembersModal(false);
                  setShowAddMemberModal(true);
                }}
              >
                <FontAwesome name="plus" size={16} color="#FFFFFF" />
                <ThemedText style={styles.addMemberText}>Añadir</ThemedText>
              </TouchableOpacity>
            </View>
            
            {groupMembers.length === 0 ? (
              <ThemedText style={styles.noMembersText}>
                Este grupo no tiene miembros
              </ThemedText>
            ) : (
              <FlatList<TeamMember>
                data={groupMembers}
                renderItem={renderMemberItem}
                keyExtractor={item => item.uid || item.id}
                style={styles.membersList}
              />
            )}
            
            <TouchableOpacity
              style={styles.doneButton}
              onPress={() => setShowMembersModal(false)}
            >
              <ThemedText style={styles.buttonText}>Volver</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </View>
      </Modal>
      
      {/* Modal para añadir miembros */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showAddMemberModal && selectedGroup !== null}
        onRequestClose={() => setShowAddMemberModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ThemedView style={styles.modalContent}>
            <ThemedText type="subtitle" style={styles.modalTitle}>
              Añadir Miembros
            </ThemedText>
            
            <ThemedText style={styles.modalSubtitle}>
              Selecciona usuarios para añadir a "{selectedGroup?.name}"
            </ThemedText>
            
            {getAvailableUsers().length === 0 ? (
              <ThemedText style={styles.noUsersText}>
                No hay más usuarios disponibles para añadir
              </ThemedText>
            ) : (
              <FlatList
                data={getAvailableUsers()}
                renderItem={renderUserItem}
                keyExtractor={item => item.uid || ''}
                style={styles.usersList}
              />
            )}
            
            <TouchableOpacity
              style={styles.doneButton}
              onPress={() => setShowAddMemberModal(false)}
            >
              <ThemedText style={styles.buttonText}>Volver</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </View>
      </Modal>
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
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  createButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 16,
  },
  emptyStateSubtext: {
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 24,
    color: '#666',
  },
  emptyStateButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  groupsList: {
    paddingBottom: 32,
  },
  groupItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  groupName: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  memberCount: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberCountText: {
    marginLeft: 4,
    fontWeight: 'bold',
  },
  groupDescription: {
    marginBottom: 12,
    color: '#666',
  },
  groupActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginLeft: 8,
  },
  editButton: {
    backgroundColor: '#007BFF',
  },
  scheduleButton: {
    backgroundColor: '#FF9800',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginLeft: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContent: {
    width: '90%',
    maxHeight: '80%',
    borderRadius: 12,
    padding: 20,
  },
  modalTitle: {
    textAlign: 'center',
    marginBottom: 20,
  },
  modalSubtitle: {
    textAlign: 'center',
    marginBottom: 16,
    color: '#666',
  },
  inputContainer: {
    marginBottom: 16,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    backgroundColor: '#FFFFFF',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  modalButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#9E9E9E',
    marginRight: 8,
  },
  saveButton: {
    backgroundColor: '#4CAF50',
    marginLeft: 8,
  },
  doneButton: {
    backgroundColor: '#007BFF',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  modalActions: {
    marginVertical: 16,
  },
  actionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    marginBottom: 8,
  },
  actionLinkText: {
    color: '#007BFF',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  memberHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  addMemberButton: {
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  addMemberText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginLeft: 4,
  },
  membersList: {
    maxHeight: '60%',
  },
  memberItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    marginBottom: 8,
  },
  memberInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  userInfo: {
    marginLeft: 12,
    flex: 1,
  },
  userName: {
    fontWeight: 'bold',
  },
  userEmail: {
    color: '#666',
    fontSize: 13,
  },
  userRole: {
    color: '#007BFF',
    fontSize: 12,
    marginTop: 2,
  },
  removeButton: {
    padding: 8,
  },
  noMembersText: {
    textAlign: 'center',
    color: '#666',
    fontStyle: 'italic',
    marginVertical: 24,
  },
  usersList: {
    maxHeight: '60%',
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    marginBottom: 8,
  },
  noUsersText: {
    textAlign: 'center',
    color: '#666',
    fontStyle: 'italic',
    marginVertical: 24,
  },
});