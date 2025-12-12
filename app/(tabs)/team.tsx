import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator, 
  Modal, 
  TextInput, 
  Alert,
  View,
  Animated,
  Easing
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useWork } from '@/context/WorkContext';
import { createTeam, addTeamMember } from '@/firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { useFriends } from '@/context/FriendContext';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';

// Define interfaces for proper typing
interface User {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}

interface Team {
  id: string;
  name: string;
  description?: string;
  members: string[];
  createdBy: string;
  createdByName?: string;
  memberCount?: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
}

// Define types for context results
interface WorkContextType {
  teams: Team[];
  loading: boolean;
  refreshTeams: () => Promise<Team[]>;
  createDirectTeam: (name: string) => Promise<Team | null>;
}

interface Friend {
  id: string;
  displayName?: string;
  email: string;
  [key: string]: any;
}

export default function TeamScreen() {
  const { teams, loading, refreshTeams } = useWork() as WorkContextType;
  const { user } = useAuth() as { user: User | null };
  const { friends } = useFriends() as { friends: Friend[] };
  const router = useRouter();
  
  const [modalVisible, setModalVisible] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDescription, setNewTeamDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [successAnimation] = useState(new Animated.Value(0));
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);

  useEffect(() => {
    // Immediate refresh when component mounts
    if (user?.uid) {
      refreshTeams();
    }
  }, [user?.uid]);

  const handleCreateTeam = async () => {
    if (!user || newTeamName.trim() === '') {
      Alert.alert('Error', 'Por favor, introduce un nombre para el equipo');
      return;
    }
    
    setIsCreating(true);
    try {
      // Create the team in Firebase with all required fields
      const teamData = {
        name: newTeamName.trim() || 'Unnamed Team',
        description: newTeamDescription.trim() || '',
        managerId: user.uid, // Required field for createTeam function
        members: [user.uid],
        createdBy: user.uid,
        createdByName: user.displayName || (user.email ? user.email.split('@')[0] : 'Usuario'),
        memberCount: 1
      };
      
      console.log('Creating team with data:', JSON.stringify(teamData, null, 2));
      
      // Get the created team ID
      const createdTeamId = await createTeam(teamData);
      console.log('Team created with ID:', createdTeamId);
      
      setNewTeamName('');
      setNewTeamDescription('');
      setModalVisible(false);
      
      // Show success message with animation
      setSuccessMessage('¡Equipo creado con éxito!');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      
      Animated.timing(successAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
        easing: Easing.out(Easing.ease)
      }).start(() => {
        setTimeout(() => {
          Animated.timing(successAnimation, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
            easing: Easing.in(Easing.ease)
          }).start(() => setSuccessMessage(''));
        }, 2000);
      });
      
      // Force refresh teams to include the new one
      refreshTeams();
    } catch (error) {
      console.error('Error creating team:', error);
      Alert.alert('Error', 'No se pudo crear el equipo. Por favor, inténtalo de nuevo.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRefresh = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRefreshing(true);
    try {
      await refreshTeams();
    } catch (error) {
      console.error("Error refreshing teams:", error);
    } finally {
      setTimeout(() => {
        setRefreshing(false);
      }, 1000);
    }
  };

  const renderTeamItem = ({ item }: { item: Team }) => {
    return (
      <TouchableOpacity
        style={styles.teamItem}
        onPress={() => {
          // Navegar a la página de detalles del equipo
          router.push(`/team-detail/${item.id}` as any);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }}
      >
        <View style={styles.teamIconContainer}>
          <FontAwesome name="users" size={24} color="#007BFF" />
        </View>
        <ThemedView style={styles.teamContent}>
          <ThemedText type="subtitle">{item.name}</ThemedText>
          {item.description && (
            <ThemedText style={styles.descriptionText}>{item.description}</ThemedText>
          )}
          <View style={styles.teamFooter}>
            <ThemedText style={styles.memberCount}>
              <FontAwesome name="user" size={14} color="#666" /> {item.memberCount || item.members?.length || 1} {(item.memberCount || item.members?.length || 1) === 1 ? 'miembro' : 'miembros'}
            </ThemedText>
            <ThemedText style={styles.teamCreator}>
              Creado por: {item.createdByName || 'Unknown'}
            </ThemedText>
          </View>
        </ThemedView>
        
        <View style={styles.teamActions}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={(e) => {
              e.stopPropagation();
              router.push({
                pathname: '/team-finances/[teamId]',
                params: { teamId: item.id }
              } as any);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            }}
          >
            <FontAwesome name="money" size={16} color="#fff" />
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.invoiceButton]}
            onPress={(e) => {
              e.stopPropagation();
              router.push({
                pathname: '/team-invoices/[teamId]',
                params: { teamId: item.id }
              } as any);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            }}
          >
            <FontAwesome name="file-text-o" size={16} color="#fff" />
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.addMemberButton]}
            onPress={(e) => {
              // Evitar que se propague el evento al TouchableOpacity padre
              e.stopPropagation();
              setSelectedTeam(item);
              setShowAddMemberModal(true);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            }}
          >
            <FontAwesome name="user-plus" size={16} color="#fff" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  // Add this function to handle adding a friend to the selected team
  const handleAddMember = async (friendId: string) => {
    if (!selectedTeam || !friendId) return;
    
    try {
      setIsCreating(true);
      const result = await addTeamMember(selectedTeam.id, friendId);
      
      if (result.success) {
        if (result.alreadyMember) {
          Alert.alert('Info', 'Este usuario ya es miembro del equipo');
        } else {
          Alert.alert('Éxito', 'Miembro añadido al equipo');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          // Refresh teams to get updated member count
          refreshTeams();
        }
      }
    } catch (error) {
      console.error("Error adding team member:", error);
      Alert.alert('Error', 'No se pudo añadir el miembro al equipo');
    } finally {
      setIsCreating(false);
      setShowAddMemberModal(false);
    }
  };

  // Add this function for rendering the friend selection modal
  const renderAddMemberModal = () => {
    if (!selectedTeam) return null;
    
    return (
      <Modal
        animationType="slide"
        transparent={true}
        visible={showAddMemberModal}
        onRequestClose={() => setShowAddMemberModal(false)}
      >
        <ThemedView style={styles.modalContainer}>
          <ThemedView style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <ThemedText type="subtitle">Añadir miembro a {selectedTeam.name}</ThemedText>
              <TouchableOpacity 
                onPress={() => setShowAddMemberModal(false)}
                style={styles.closeButton}
              >
                <FontAwesome name="times" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            
            {friends.length === 0 ? (
              <ThemedView style={styles.emptyFriendsContainer}>
                <FontAwesome name="users" size={40} color="#ccc" />
                <ThemedText style={styles.emptyFriendsText}>No tienes contactos para añadir</ThemedText>
                <TouchableOpacity 
                  style={styles.addFriendsButton}
                  onPress={() => {
                    setShowAddMemberModal(false);
                    router.push('/add-friends' as any); // Type cast to avoid router type issues
                  }}
                >
                  <ThemedText style={styles.addFriendsButtonText}>Añadir Contactos</ThemedText>
                </TouchableOpacity>
              </ThemedView>
            ) : (
              <FlatList
                data={friends}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity 
                    style={styles.friendItem}
                    onPress={() => handleAddMember(item.id)}
                  >
                    <View style={styles.friendAvatar}>
                      <FontAwesome name="user-circle" size={30} color="#7c7c7c" />
                    </View>
                    <View style={styles.friendInfo}>
                      <ThemedText style={styles.friendName}>
                        {item.displayName || item.email.split('@')[0]}
                      </ThemedText>
                      <ThemedText style={styles.friendEmail}>{item.email}</ThemedText>
                    </View>
                    <FontAwesome name="plus-circle" size={24} color="#007BFF" />
                  </TouchableOpacity>
                )}
              />
            )}
          </ThemedView>
        </ThemedView>
      </Modal>
    );
  };

  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={styles.loadingText}>Cargando equipos...</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ThemedView style={styles.header}>
        <ThemedText type="title">Equipos de Trabajo</ThemedText>
        <View style={styles.headerButtons}>
          <TouchableOpacity 
            style={[styles.refreshButton, refreshing && styles.refreshingButton]} 
            onPress={handleRefresh}
            disabled={refreshing}
          >
            <FontAwesome name="refresh" size={20} color="#fff" />
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.addButton} 
            onPress={() => {
              setModalVisible(true);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            }}
            activeOpacity={0.7}
          >
            <FontAwesome name="plus" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </ThemedView>

      {successMessage ? (
        <Animated.View style={[
          styles.successMessage,
          { opacity: successAnimation }
        ]}>
          <FontAwesome name="check-circle" size={20} color="#4CAF50" />
          <ThemedText style={styles.successText}>{successMessage}</ThemedText>
        </Animated.View>
      ) : null}

      {teams.length === 0 ? (
        <ThemedView style={styles.emptyContainer}>
          <FontAwesome name="users" size={80} color="#ccc" style={styles.emptyIcon} />
          <ThemedText style={styles.emptyText}>No hay equipos todavía</ThemedText>
          <ThemedText style={styles.emptySubtext}>
            Crea un equipo para gestionar tus proyectos y colaboradores
          </ThemedText>
          <TouchableOpacity 
            style={styles.createTeamButton} 
            onPress={() => {
              setModalVisible(true);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            }}
            activeOpacity={0.7}
          >
            <FontAwesome name="plus" size={16} color="#fff" style={styles.buttonIcon} />
            <ThemedText style={styles.createTeamText}>Crear equipo</ThemedText>
          </TouchableOpacity>
        </ThemedView>
      ) : (
        <FlatList
          data={teams}
          renderItem={renderTeamItem}
          keyExtractor={item => item.id}
          style={styles.teamList}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={handleRefresh}
        />
      )}

      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <ThemedView style={styles.modalContainer}>
          <ThemedView style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <ThemedText type="subtitle">Crear Nuevo Equipo</ThemedText>
              <TouchableOpacity 
                onPress={() => setModalVisible(false)}
                style={styles.closeButton}
              >
                <FontAwesome name="times" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            
            <View style={styles.inputContainer}>
              <ThemedText style={styles.inputLabel}>Nombre del equipo</ThemedText>
              <TextInput
                style={styles.input}
                placeholder="Ej: Equipo de desarrollo"
                placeholderTextColor="#999"
                value={newTeamName}
                onChangeText={setNewTeamName}
                maxLength={40}
              />
            </View>
            
            <View style={styles.inputContainer}>
              <ThemedText style={styles.inputLabel}>Descripción (opcional)</ThemedText>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Describe el propósito del equipo"
                placeholderTextColor="#999"
                value={newTeamDescription}
                onChangeText={setNewTeamDescription}
                multiline
                numberOfLines={3}
                maxLength={200}
                textAlignVertical="top"
              />
            </View>
            
            <ThemedText style={styles.noteText}>
              <FontAwesome name="info-circle" size={14} color="#666" /> Inicialmente, serás el único miembro de este equipo. Podrás añadir más miembros después.
            </ThemedText>
            
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={styles.cancelButton} 
                onPress={() => setModalVisible(false)}
                activeOpacity={0.7}
              >
                <ThemedText>Cancelar</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[
                  styles.createButton,
                  !newTeamName.trim() && styles.disabledButton
                ]}
                onPress={handleCreateTeam}
                disabled={isCreating || newTeamName.trim() === ''}
                activeOpacity={0.7}
              >
                {isCreating ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <FontAwesome name="users" size={16} color="#fff" style={styles.buttonIcon} />
                    <ThemedText style={styles.createText}>Crear Equipo</ThemedText>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ThemedView>
        </ThemedView>
      </Modal>
      {renderAddMemberModal()}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerButtons: {
    flexDirection: 'row',
  },
  addButton: {
    backgroundColor: '#007BFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
  },
  refreshButton: {
    backgroundColor: '#4CAF50', // Verde para diferenciarlo del botón de añadir
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
  },
  refreshingButton: {
    backgroundColor: '#888', // Gris cuando está refrescando
  },
  teamList: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 20,
  },
  teamItem: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    marginBottom: 16,
    overflow: 'hidden',
    flexDirection: 'row',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
  },
  teamIconContainer: {
    backgroundColor: '#e6f2ff',
    width: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  teamContent: {
    flex: 1,
    padding: 16,
  },
  teamFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    flexWrap: 'wrap',
  },
  memberCount: {
    fontSize: 12,
    color: '#666',
  },
  teamCreator: {
    fontSize: 12,
    color: '#666',
  },
  descriptionText: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  emptyIcon: {
    marginBottom: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  emptySubtext: {
    textAlign: 'center',
    marginBottom: 24,
    color: '#666',
  },
  createTeamButton: {
    backgroundColor: '#007BFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
  },
  buttonIcon: {
    marginRight: 8,
  },
  createTeamText: {
    color: '#fff',
    fontWeight: 'bold',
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
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    width: '85%',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  closeButton: {
    padding: 4,
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f2f2f2',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  textArea: {
    minHeight: 80,
  },
  noteText: {
    fontSize: 13,
    color: '#666',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  cancelButton: {
    padding: 12,
  },
  createButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#b3d9ff',
  },
  createText: {
    color: '#fff',
    fontWeight: 'bold',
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
  teamActions: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
  },
  actionButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    backgroundColor: '#007BFF',
  },
  addMemberButton: {
    backgroundColor: '#4CAF50',
  },
  invoiceButton: {
    backgroundColor: '#FF9800',
  },
  friendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  friendAvatar: {
    marginRight: 12,
  },
  friendInfo: {
    flex: 1,
  },
  friendName: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  friendEmail: {
    color: '#666',
    fontSize: 14,
  },
  emptyFriendsContainer: {
    padding: 20,
    alignItems: 'center',
  },
  emptyFriendsText: {
    marginVertical: 10,
    color: '#666',
  },
  addFriendsButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginTop: 10,
  },
  addFriendsButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  }
});
