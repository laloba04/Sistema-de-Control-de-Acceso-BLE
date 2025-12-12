import React, { useState, useRef, useEffect } from 'react';
import { 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator, 
  View, 
  Alert, 
  Keyboard, 
  Platform, 
  FlatList,
  Image,
  StatusBar
} from 'react-native';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { searchUsersByEmail, sendFriendRequest, getPendingFriendRequests, getUserFriends } from '@/firebase/firestore';

interface SearchResult {
  id: string;
  email: string;
  displayName?: string;
  photoURL?: string;
}

interface User {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

export default function AddFriendsScreen() {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [searchLoading, setSearchLoading] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState<boolean>(false);
  const [sentRequests, setSentRequests] = useState<Record<string, boolean>>({});
  const [existingFriends, setExistingFriends] = useState<string[]>([]);
  const [sendingRequest, setSendingRequest] = useState<string | null>(null);
  const [pendingRequestsCount, setPendingRequestsCount] = useState<number>(0);
  
  const { user } = useAuth() as { user: User | null };
  const router = useRouter();
  const params = useLocalSearchParams();
  const searchInputRef = useRef<TextInput>(null);
  
  // Preset search term if provided via params
  useEffect(() => {
    if (params.email) {
      setSearchTerm(params.email as string);
      // Auto-search after a delay
      const timer = setTimeout(() => {
        handleSearch();
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [params]);

  // Auto-focus the input when the component mounts
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInputRef.current) {
        searchInputRef.current.focus();
      }
    }, 500);
    
    return () => clearTimeout(timer);
  }, []);

  // Load existing friends and pending requests when mounted
  useEffect(() => {
    if (user?.uid) {
      // Load user's current friends
      const loadUserFriends = async () => {
        try {
          const friendsList = await getUserFriends(user.uid);
          // Create a set of friend IDs for quick lookup
          setExistingFriends(friendsList.map(friend => friend.id));
        } catch (error) {
          console.error('Error loading friends:', error);
        }
      };
      
      // Load pending requests for the badge count
      const loadPendingRequests = async () => {
        try {
          const pendingRequests = await getPendingFriendRequests(user.uid);
          setPendingRequestsCount(pendingRequests.length);
        } catch (error) {
          console.error('Error loading pending requests:', error);
        }
      };
      
      loadUserFriends();
      loadPendingRequests();
    }
  }, [user]);

  const handleSearch = async () => {
    if (searchTerm.trim().length < 2) {
      Alert.alert('Input Required', 'Please enter at least 2 characters to search');
      return;
    }
    
    Keyboard.dismiss();
    setSearchLoading(true);
    setHasSearched(true);
    
    try {
      const results = await searchUsersByEmail(searchTerm);
      console.log(`Found ${results.length} users matching "${searchTerm}"`);
      setSearchResults(results);
    } catch (error) {
      console.error("Error searching for users:", error);
      Alert.alert("Error", "Failed to search for users. Please check your connection and try again.");
    } finally {
      setSearchLoading(false);
    }
  };

  const focusSearchInput = () => {
    if (searchInputRef.current) {
      searchInputRef.current.blur();
      setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.focus();
        }
      }, 100);
    }
  };
  
  const handleSendFriendRequest = async (userId: string) => {
    if (!user) {
      Alert.alert("Error", "You need to be signed in to send friend requests");
      return;
    }
    
    setSendingRequest(userId);
    
    try {
      await sendFriendRequest(user.uid, userId);
      
      // Update local state to show this request as sent
      setSentRequests(prev => ({
        ...prev,
        [userId]: true
      }));
      
      Alert.alert("Success", "Your friend request has been sent!");
    } catch (error) {
      console.error("Error sending friend request:", error);
      Alert.alert("Error", "Failed to send friend request. Please try again later.");
    } finally {
      setSendingRequest(null);
    }
  };

  const getUserStatus = (userId: string) => {
    if (existingFriends.includes(userId)) {
      return 'friend';
    } else if (sentRequests[userId]) {
      return 'requested';
    } else {
      return 'none';
    }
  };
  
  const renderUserItem = ({ item }: { item: SearchResult }) => {
    const userStatus = getUserStatus(item.id);
    return (
      <TouchableOpacity 
        style={styles.userItem}
        onPress={() => userStatus === 'none' && handleSendFriendRequest(item.id)}
        disabled={userStatus !== 'none' || sendingRequest === item.id}
      >
        <View style={styles.userAvatarContainer}>
          {item.photoURL ? (
            <Image source={{ uri: item.photoURL }} style={styles.userAvatar} />
          ) : (
            <View style={styles.userAvatarPlaceholder}>
              <ThemedText style={styles.userAvatarInitial}>
                {(item.displayName || item.email)[0].toUpperCase()}
              </ThemedText>
            </View>
          )}
        </View>
        
        <View style={styles.userInfo}>
          <ThemedText style={styles.userName}>
            {item.displayName || item.email.split('@')[0]}
          </ThemedText>
          <ThemedText style={styles.userEmail}>{item.email}</ThemedText>
        </View>
        
        {sendingRequest === item.id ? (
          <ActivityIndicator color="#007BFF" />
        ) : userStatus === 'friend' ? (
          <View style={[styles.statusButton, styles.friendButton]}>
            <FontAwesome name="check" size={14} color="#fff" />
            <ThemedText style={styles.statusButtonText}>Friend</ThemedText>
          </View>
        ) : userStatus === 'requested' ? (
          <View style={[styles.statusButton, styles.requestedButton]}>
            <FontAwesome name="clock-o" size={14} color="#fff" />
            <ThemedText style={styles.statusButtonText}>Sent</ThemedText>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => handleSendFriendRequest(item.id)}
          >
            <FontAwesome name="user-plus" size={14} color="#fff" />
            <ThemedText style={styles.addButtonText}>Add</ThemedText>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <Stack.Screen 
        options={{ 
          title: 'Add Friends', 
          headerShown: true,
          headerRight: () => (
            <TouchableOpacity 
              onPress={() => router.push('/friend-requests' as any)}
              style={styles.headerButton}
            >
              <View style={styles.notificationContainer}>
                <FontAwesome name="bell" size={22} color="#007BFF" />
                {pendingRequestsCount > 0 && (
                  <View style={styles.badge}>
                    <ThemedText style={styles.badgeText}>{pendingRequestsCount}</ThemedText>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          )
        }} 
      />
      <ThemedView style={styles.container}>
        <View style={styles.searchContainer}>
          <TextInput
            ref={searchInputRef}
            style={styles.searchInput}
            placeholder="Search by email or name"
            value={searchTerm}
            onChangeText={setSearchTerm}
            returnKeyType="search"
            onSubmitEditing={handleSearch}
            autoCapitalize="none"
            autoCorrect={false}
            editable={true}
            keyboardType="email-address"
            clearButtonMode="while-editing"
            spellCheck={false}
          />
          <TouchableOpacity 
            style={styles.searchButton}
            onPress={handleSearch}
            disabled={searchLoading}
          >
            {searchLoading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <FontAwesome name="search" size={20} color="#fff" />
            )}
          </TouchableOpacity>
        </View>

        {searchLoading ? (
          <ThemedView style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007BFF" />
            <ThemedText style={styles.loadingText}>Searching...</ThemedText>
          </ThemedView>
        ) : hasSearched ? (
          searchResults.length > 0 ? (
            <FlatList
              data={searchResults}
              renderItem={renderUserItem}
              keyExtractor={item => item.id}
              style={styles.resultsList}
              contentContainerStyle={styles.resultsContent}
            />
          ) : (
            <ThemedView style={styles.emptyContainer}>
              <FontAwesome name="search" size={50} color="#ccc" />
              <ThemedText style={styles.emptyText}>
                No users found matching "{searchTerm}"
              </ThemedText>
              <ThemedText style={styles.tipText}>
                Try searching with a different email address or check your spelling.
              </ThemedText>
              <TouchableOpacity 
                style={styles.searchTipsButton} 
                onPress={() => Alert.alert(
                  "Search Tips",
                  "• Try using a complete email address\n• Search by username\n• Make sure the person has registered in the app"
                )}
              >
                <FontAwesome name="lightbulb-o" size={16} color="#007BFF" />
                <ThemedText style={styles.searchTipsText}>Search Tips</ThemedText>
              </TouchableOpacity>
            </ThemedView>
          )
        ) : (
          <ThemedView style={styles.emptyContainer}>
            <FontAwesome name="users" size={50} color="#ccc" />
            <ThemedText style={styles.emptyText}>
              Search for people by their email or name.
            </ThemedText>
            <ThemedText style={styles.suggestionsTitle}>
              Suggestions:
            </ThemedText>
            <View style={styles.suggestionsList}>
              <TouchableOpacity 
                style={styles.suggestionItem}
                onPress={() => {
                  setSearchTerm("gmail.com");
                  handleSearch();
                }}
              >
                <FontAwesome name="envelope" size={16} color="#007BFF" />
                <ThemedText style={styles.suggestionText}>Gmail users</ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>
        )}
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
    marginBottom: 16,
    marginTop: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#f2f2f2',
    borderRadius: 8,
    padding: 15,
    paddingLeft: 15,
    fontSize: 16,
    marginRight: 10,
    height: 50,
    color: '#000',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  searchButton: {
    backgroundColor: '#007BFF',
    width: 50,
    height: 50,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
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
  resultsList: {
    flex: 1,
  },
  resultsContent: {
    paddingBottom: 20,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  userAvatarContainer: {
    marginRight: 15,
  },
  userAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  userAvatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userAvatarInitial: {
    fontSize: 22,
    fontWeight: 'bold',
    color: 'white',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontWeight: 'bold',
    fontSize: 16,
    marginBottom: 4,
  },
  userEmail: {
    color: '#666',
    fontSize: 14,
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
    fontSize: 14,
    fontWeight: '500',
  },
  statusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  friendButton: {
    backgroundColor: '#4CAF50',
  },
  requestedButton: {
    backgroundColor: '#FFA000',
  },
  statusButtonText: {
    color: '#fff',
    marginLeft: 6,
    fontSize: 14,
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  emptyText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 16,
  },
  tipText: {
    fontSize: 14,
    color: '#888',
    textAlign: 'center',
    marginBottom: 24,
  },
  searchTipsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  searchTipsText: {
    color: '#007BFF',
    marginLeft: 8,
    fontSize: 16,
  },
  headerButton: {
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  notificationContainer: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: 'red',
    borderRadius: 9,
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  suggestionsTitle: {
    fontWeight: 'bold',
    marginTop: 8,
    marginBottom: 12,
    fontSize: 16,
  },
  suggestionsList: {
    width: '100%',
    paddingHorizontal: 20,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    marginBottom: 8,
  },
  suggestionText: {
    marginLeft: 10,
    fontSize: 16,
    color: '#333',
  },
});