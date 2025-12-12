import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  TouchableOpacity,
  View,
  FlatList,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import AntDesign from '@expo/vector-icons/AntDesign';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { useFriends } from '@/context/FriendContext';
import { useChat } from '@/context/ChatContext'; // Añadir esta importación

// Type definitions for the useFriends hook context
interface FriendsContextType {
  friends: Friend[];
  pendingRequests: FriendRequest[];
  refreshFriends: () => Promise<void>;
  refreshRequests: () => Promise<void>;
  acceptRequest: (requestId: string) => Promise<void>;
  declineRequest: (requestId: string) => Promise<void>;
}

// Type definitions for the useChat hook context
interface ChatContextType {
  startNewConversation: (
    participantIds: string[], 
    title: string, 
    isGroup: boolean, 
    avatar: string | null
  ) => Promise<Conversation | null>;
  selectConversation: (conversation: Conversation) => void;
}

interface Conversation {
  id: string;
  title?: string;
  isGroup?: boolean;
  participants: string[];
  photoURL?: string | null;
  [key: string]: any;
}

interface Friend {
  id: string;
  displayName?: string;
  email: string;
  photoURL?: string;
  [key: string]: any;
}

interface FriendRequest {
  id: string;
  senderId: string;
  sender: {
    displayName?: string;
    email: string;
    photoURL?: string;
  };
}

export default function ContactsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { 
    friends, 
    pendingRequests, 
    refreshFriends, 
    refreshRequests, 
    acceptRequest, 
    declineRequest 
  } = useFriends() as FriendsContextType; // Type cast to our defined interface
  const { startNewConversation, selectConversation } = useChat() as ChatContextType; // Type cast to our defined interface
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'friends' | 'requests'>('friends');
  const [creatingChat, setCreatingChat] = useState<string | null>(null); // Añadir estado para creación de chat

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      await Promise.all([refreshFriends(), refreshRequests()]);
    } catch (error) {
      console.error('Error loading contacts data:', error);
      Alert.alert('Error', 'Failed to load contacts. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([refreshFriends(), refreshRequests()]);
    } catch (error) {
      console.error('Error refreshing contacts data:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [refreshFriends, refreshRequests]);

  const handleAcceptRequest = async (requestId: string) => {
    try {
      await acceptRequest(requestId);
      await Promise.all([refreshFriends(), refreshRequests()]);
      Alert.alert('Success', 'Friend request accepted!');
    } catch (error) {
      console.error('Error accepting request:', error);
      Alert.alert('Error', 'Failed to accept friend request. Please try again.');
    }
  };

  const handleDeclineRequest = async (requestId: string) => {
    try {
      await declineRequest(requestId);
      await refreshRequests();
      Alert.alert('Success', 'Friend request declined');
    } catch (error) {
      console.error('Error declining request:', error);
      Alert.alert('Error', 'Failed to decline friend request. Please try again.');
    }
  };

  const handleAddFriends = () => {
    router.push('/add-friends' as any);
  };

  // Modificar la función para iniciar chat directamente
  const handleStartChat = async (friend: Friend) => {
    // Mostrar indicador de carga en el contacto específico
    setCreatingChat(friend.id);
    
    try {
      // Crear conversación directamente con este usuario
      const conversation = await startNewConversation(
        [friend.id], // Array con solo el ID del amigo
        '', // Sin título (chat individual)
        false, // No es grupo
        null // Sin avatar
      );
      
      if (conversation) {
        // Seleccionar la conversación y navegar a ella
        selectConversation(conversation);
        router.push({
          pathname: '/chat' as any,
          params: { id: conversation.id }
        });
      } else {
        Alert.alert('Error', 'No se pudo crear la conversación');
      }
    } catch (error) {
      console.error('Error creating chat:', error);
      Alert.alert('Error', 'No se pudo iniciar el chat');
    } finally {
      setCreatingChat(null);
    }
  };

  // Modificar el renderizado del item de amigo para mostrar loader durante creación
  const renderFriendItem = ({ item }: { item: Friend }) => (
    <TouchableOpacity
      style={styles.contactItem}
      onPress={() => handleStartChat(item)}
      disabled={creatingChat !== null} // Desactivar mientras se crea algún chat
    >
      <View style={styles.avatarContainer}>
        {item.photoURL ? (
          <Image source={{ uri: item.photoURL }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <AntDesign name="user" size={24} color="#FFFFFF" />
          </View>
        )}
      </View>
      
      <View style={styles.contactInfo}>
        <ThemedText style={styles.contactName}>
          {item.displayName || item.email.split('@')[0]}
        </ThemedText>
        <ThemedText style={styles.contactEmail}>{item.email}</ThemedText>
      </View>
      
      <TouchableOpacity 
        style={styles.chatButton}
        onPress={() => handleStartChat(item)}
        disabled={creatingChat === item.id}
      >
        {creatingChat === item.id ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <AntDesign name="message1" size={18} color="#FFFFFF" />
        )}
      </TouchableOpacity>
    </TouchableOpacity>
  );

  const renderRequestItem = ({ item }: { item: FriendRequest }) => (
    <View style={styles.requestItem}>
      <View style={styles.avatarContainer}>
        {item.sender.photoURL ? (
          <Image source={{ uri: item.sender.photoURL }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <AntDesign name="user" size={24} color="#FFFFFF" />
          </View>
        )}
      </View>
      
      <View style={styles.contactInfo}>
        <ThemedText style={styles.contactName}>
          {item.sender.displayName || item.sender.email.split('@')[0]}
        </ThemedText>
        <ThemedText style={styles.contactEmail}>{item.sender.email}</ThemedText>
      </View>
      
      <View style={styles.actionButtons}>
        <TouchableOpacity 
          style={[styles.actionButton, styles.acceptButton]}
          onPress={() => handleAcceptRequest(item.id)}
        >
          <AntDesign name="check" size={16} color="#FFFFFF" />
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.actionButton, styles.declineButton]}
          onPress={() => handleDeclineRequest(item.id)}
        >
          <AntDesign name="close" size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderEmptyFriends = () => (
    <View style={styles.emptyContainer}>
      <AntDesign name="contacts" size={60} color="#ccc" />
      <ThemedText style={styles.emptyText}>No contacts yet</ThemedText>
      <TouchableOpacity 
        style={styles.findFriendsButton} 
        onPress={handleAddFriends}
      >
        <ThemedText style={styles.findFriendsText}>Find Friends</ThemedText>
      </TouchableOpacity>
    </View>
  );

  const renderEmptyRequests = () => (
    <View style={styles.emptyContainer}>
      <AntDesign name="bells" size={60} color="#ccc" />
      <ThemedText style={styles.emptyText}>No pending requests</ThemedText>
    </View>
  );

  return (
    <ThemedView style={styles.container}>
      <ThemedView style={styles.header}>
        <View style={styles.titleContainer}>
          <AntDesign name="contacts" size={24} color="#007BFF" />
          <ThemedText type="title" style={styles.headerTitle}>Contacts</ThemedText>
        </View>
        <TouchableOpacity 
          style={styles.addButton} 
          onPress={handleAddFriends} 
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <AntDesign name="adduser" size={20} color="#fff" />
          )}
        </TouchableOpacity>
      </ThemedView>

      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'friends' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('friends')}
        >
          <ThemedText style={[
            styles.tabText,
            activeTab === 'friends' && styles.activeTabText
          ]}>
            <AntDesign name="contacts" size={16} style={styles.tabIcon} /> Friends ({friends.length})
          </ThemedText>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'requests' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('requests')}
        >
          <View style={styles.badgeContainer}>
            <ThemedText style={[
              styles.tabText,
              activeTab === 'requests' && styles.activeTabText
            ]}>
              <AntDesign name="bells" size={16} style={styles.tabIcon} /> Requests
            </ThemedText>
            {pendingRequests.length > 0 && (
              <View style={styles.badge}>
                <ThemedText style={styles.badgeText}>{pendingRequests.length}</ThemedText>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007BFF" />
          <ThemedText style={styles.loadingText}>Loading contacts...</ThemedText>
        </View>
      ) : (
        activeTab === 'friends' ? (
          <FlatList
            data={friends}
            renderItem={renderFriendItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={friends.length === 0 ? { flex: 1 } : null}
            ListEmptyComponent={renderEmptyFriends}
            refreshControl={
              <RefreshControl 
                refreshing={isRefreshing} 
                onRefresh={handleRefresh}
              />
            }
          />
        ) : (
          <FlatList
            data={pendingRequests}
            renderItem={renderRequestItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={pendingRequests.length === 0 ? { flex: 1 } : null}
            ListEmptyComponent={renderEmptyRequests}
            refreshControl={
              <RefreshControl 
                refreshing={isRefreshing} 
                onRefresh={handleRefresh} 
              />
            }
          />
        )
      )}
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
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    marginLeft: 10,
  },
  addButton: {
    backgroundColor: '#007BFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3.84,
    elevation: 5,
  },
  tabContainer: {
    flexDirection: 'row',
    marginBottom: 16,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#f0f0f0',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTabButton: {
    backgroundColor: '#007BFF',
  },
  tabText: {
    fontWeight: '500',
    fontSize: 15,
    color: '#555',
  },
  activeTabText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  tabIcon: {
    marginRight: 5,
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  badge: {
    backgroundColor: '#FF3B30',
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 5,
    paddingHorizontal: 5,
  },
  badgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  requestItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f7ff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e0edff',
  },
  avatarContainer: {
    marginRight: 14,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  avatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontWeight: 'bold',
    fontSize: 16,
    marginBottom: 4,
  },
  contactEmail: {
    color: '#666',
    fontSize: 14,
  },
  chatButton: {
    backgroundColor: '#007BFF',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionButtons: {
    flexDirection: 'row',
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  acceptButton: {
    backgroundColor: '#4CAF50',
  },
  declineButton: {
    backgroundColor: '#FF3B30',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  findFriendsButton: {
    backgroundColor: '#007BFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 25,
  },
  findFriendsText: {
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
});
