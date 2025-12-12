import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert,
  View,
  TextInput
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { addTeamMember, searchUsersByEmail, getUserFriends } from '@/firebase/firestore';
import * as Haptics from 'expo-haptics';

// Interfaces
interface User {
  uid: string;
  displayName?: string | null;
  email: string | null;
}

interface Friend {
  id: string;
  displayName?: string;
  email: string;
  role?: string;
}

export default function AddTeamMemberScreen() {
  const { teamId } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  
  const [friends, setFriends] = useState<Friend[]>([]);
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<Friend[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  
  useEffect(() => {
    loadFriends();
  }, [user]);
  
  const loadFriends = async () => {
    if (!user?.uid) return;
    
    try {
      setLoading(true);
      const friendsList = await getUserFriends(user.uid);
      setFriends(friendsList);
    } catch (error) {
      console.error('Error loading friends:', error);
      Alert.alert('Error', 'No se pudieron cargar los contactos');
    } finally {
      setLoading(false);
    }
  };
  
  const handleSearch = async () => {
    if (!searchText.trim()) {
      setSearchResults([]);
      return;
    }
    
    try {
      setSearching(true);
      const results = await searchUsersByEmail(searchText.trim());
      
      // Filter out current user and already added friends
      const filteredResults = results.filter(result => 
        result.id !== user?.uid && !friends.some(friend => friend.id === result.id)
      );
      
      setSearchResults(filteredResults);
    } catch (error) {
      console.error('Error searching users:', error);
      Alert.alert('Error', 'Error al buscar usuarios');
    } finally {
      setSearching(false);
    }
  };
  
  const handleAddMember = async (memberId: string) => {
    try {
      setLoading(true);
      const result = await addTeamMember(teamId as string, memberId);
      
      if (result.success) {
        if (result.alreadyMember) {
          Alert.alert('Info', 'Este usuario ya es miembro del equipo');
        } else {
          Alert.alert('Éxito', 'Miembro añadido al equipo');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.back();
        }
      } else {
        Alert.alert('Error', 'No se pudo añadir al miembro');
      }
    } catch (error) {
      console.error('Error adding team member:', error);
      Alert.alert('Error', 'No se pudo añadir al miembro');
    } finally {
      setLoading(false);
    }
  };
  
  const renderFriendItem = ({ item }: { item: Friend }) => {
    return (
      <TouchableOpacity 
        style={styles.friendItem}
        onPress={() => handleAddMember(item.id)}
        activeOpacity={0.7}
      >
        <View style={styles.friendAvatar}>
          <FontAwesome name="user-circle" size={40} color="#7c7c7c" />
        </View>
        <View style={styles.friendInfo}>
          <ThemedText style={styles.friendName}>
            {item.displayName || (item.email ? item.email.split('@')[0] : 'Usuario')}
          </ThemedText>
          <ThemedText style={styles.friendEmail}>{item.email}</ThemedText>
        </View>
        <FontAwesome name="plus-circle" size={24} color="#007BFF" />
      </TouchableOpacity>
    );
  };
  
  return (
    <>
      <Stack.Screen options={{ title: 'Añadir Miembro' }} />
      <ThemedView style={styles.container}>
        {/* Search Box */}
        <View style={styles.searchContainer}>
          <FontAwesome name="search" size={16} color="#999" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar por email..."
            value={searchText}
            onChangeText={setSearchText}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="search"
            onSubmitEditing={handleSearch}
          />
          {searching ? (
            <ActivityIndicator size="small" color="#007BFF" style={styles.searchButton} />
          ) : searchText ? (
            <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
              <FontAwesome name="arrow-right" size={16} color="#007BFF" />
            </TouchableOpacity>
          ) : null}
        </View>
        
        {/* Search Results */}
        {searchText && searchResults.length > 0 && (
          <View style={styles.section}>
            <ThemedText style={styles.sectionTitle}>Resultados de búsqueda</ThemedText>
            <FlatList
              data={searchResults}
              renderItem={renderFriendItem}
              keyExtractor={item => item.id}
              style={styles.list}
            />
          </View>
        )}
        
        {/* Search Message */}
        {searchText && !searching && searchResults.length === 0 && (
          <ThemedView style={styles.messageContainer}>
            <FontAwesome name="info-circle" size={20} color="#666" />
            <ThemedText style={styles.messageText}>No se encontraron usuarios con ese email</ThemedText>
          </ThemedView>
        )}
        
        {/* Friends List */}
        <View style={[styles.section, styles.friendsSection]}>
          <ThemedText style={styles.sectionTitle}>
            Tus contactos ({loading ? '...' : friends.length})
          </ThemedText>
          
          {loading ? (
            <ActivityIndicator size="large" color="#007BFF" style={styles.loadingIndicator} />
          ) : friends.length > 0 ? (
            <FlatList
              data={friends}
              renderItem={renderFriendItem}
              keyExtractor={item => item.id}
              style={styles.list}
            />
          ) : (
            <ThemedView style={styles.emptyContainer}>
              <FontAwesome name="address-book" size={50} color="#ccc" />
              <ThemedText style={styles.emptyText}>No tienes contactos</ThemedText>
              <TouchableOpacity 
                style={styles.addFriendsButton}
                onPress={() => router.push('/add-friends' as any)}
              >
                <ThemedText style={styles.addFriendsText}>Añadir contactos</ThemedText>
              </TouchableOpacity>
            </ThemedView>
          )}
        </View>
      </ThemedView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 25,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: 16,
  },
  searchButton: {
    padding: 8,
  },
  section: {
    marginBottom: 16,
  },
  friendsSection: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  list: {
    flex: 1,
  },
  friendItem: {
    flexDirection: 'row',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    alignItems: 'center',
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
  loadingIndicator: {
    marginTop: 20,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 30,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    marginTop: 16,
    marginBottom: 16,
  },
  addFriendsButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
  },
  addFriendsText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  messageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  messageText: {
    marginLeft: 8,
    flex: 1,
    color: '#666',
  }
});
