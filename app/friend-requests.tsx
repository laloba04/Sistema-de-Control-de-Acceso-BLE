import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  TouchableOpacity, 
  View, 
  FlatList, 
  ActivityIndicator, 
  Alert, 
  Image,
  RefreshControl
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { useFriends } from '@/context/FriendContext';

interface FriendRequest {
  id: string;
  senderId: string;
  sender: {
    displayName?: string;
    email: string;
    photoURL?: string;
  };
  createdAt: string | Date;
}

export default function FriendRequestsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { pendingRequests, refreshRequests, acceptRequest, declineRequest } = useFriends();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingRequests, setProcessingRequests] = useState<Record<string, boolean>>({});
  const [acceptingRequestId, setAcceptingRequestId] = useState<string | null>(null);
  const [rejectingRequestId, setRejectingRequestId] = useState<string | null>(null);

  useEffect(() => {
    loadRequests();
  }, []);

  const loadRequests = async () => {
    setLoading(true);
    try {
      await refreshRequests();
    } catch (error) {
      console.error('Error loading requests:', error);
      Alert.alert('Error', 'Failed to load friend requests. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshRequests();
    } catch (error) {
      console.error('Error refreshing requests:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    setAcceptingRequestId(requestId);
    try {
      console.log('Request screen: Accepting request with ID:', requestId);
      // Make sure requestId is passed to acceptRequest
      const result = await acceptRequest(requestId);
      
      if (result) {
        Alert.alert("Success", "Friend request accepted!");
        await refreshRequests();
      } else {
        Alert.alert("Error", "Failed to accept friend request. Please try again.");
      }
    } catch (error: any) {
      console.error('Error accepting request:', error);
      Alert.alert('Error', 'Failed to accept the friend request: ' + (error?.message || 'Unknown error'));
    } finally {
      setAcceptingRequestId(null);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    setRejectingRequestId(requestId);
    try {
      await declineRequest(requestId);
      Alert.alert("Success", "Friend request declined");
      await refreshRequests();
    } catch (error) {
      console.error('Error declining request:', error);
      Alert.alert('Error', 'Failed to decline the friend request');
    } finally {
      setRejectingRequestId(null);
    }
  };

  const renderRequestItem = ({ item }: { item: FriendRequest }) => {
    const isProcessing = acceptingRequestId === item.id || rejectingRequestId === item.id;
    const requestDate = item.createdAt 
      ? new Date(item.createdAt).toLocaleDateString() 
      : 'Unknown date';
      
    return (
      <ThemedView style={styles.requestItem}>
        <View style={styles.avatarContainer}>
          {item.sender.photoURL ? (
            <Image source={{ uri: item.sender.photoURL }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <ThemedText style={styles.avatarInitial}>
                {(item.sender.displayName || item.sender.email)[0].toUpperCase()}
              </ThemedText>
            </View>
          )}
        </View>
        
        <ThemedView style={styles.requestInfo}>
          <ThemedText style={styles.requestName}>
            {item.sender.displayName || item.sender.email.split('@')[0]}
          </ThemedText>
          <ThemedText style={styles.requestEmail}>{item.sender.email}</ThemedText>
          <ThemedText style={styles.requestDate}>Sent {requestDate}</ThemedText>
        </ThemedView>
        
        <ThemedView style={styles.actionButtons}>
          {isProcessing ? (
            <ActivityIndicator size="small" color="#007BFF" />
          ) : (
            <>
              <TouchableOpacity 
                style={[styles.actionButton, styles.acceptButton]}
                onPress={() => handleAcceptRequest(item.id)}
              >
                <FontAwesome name="check" size={16} color="#FFFFFF" />
                <ThemedText style={styles.actionButtonText}>Accept</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.actionButton, styles.declineButton]}
                onPress={() => handleRejectRequest(item.id)}
              >
                <FontAwesome name="times" size={16} color="#FFFFFF" />
                <ThemedText style={styles.actionButtonText}>Decline</ThemedText>
              </TouchableOpacity>
            </>
          )}
        </ThemedView>
      </ThemedView>
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Friend Requests', headerShown: true }} />
      <ThemedView style={styles.container}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007BFF" />
            <ThemedText style={styles.loadingText}>Loading friend requests...</ThemedText>
          </View>
        ) : (
          <>
            <ThemedText style={styles.headerText}>
              Friend Requests ({pendingRequests.length})
            </ThemedText>
            
            <FlatList
              data={pendingRequests}
              renderItem={renderRequestItem}
              keyExtractor={(item) => item.id}
              contentContainerStyle={pendingRequests.length === 0 ? styles.emptyListContent : null}
              ListEmptyComponent={
                <ThemedView style={styles.emptyContainer}>
                  <FontAwesome name="user-times" size={60} color="#ccc" />
                  <ThemedText style={styles.emptyText}>No friend requests</ThemedText>
                  <TouchableOpacity 
                    style={styles.findFriendsButton} 
                    onPress={() => router.push('add-friends' as any)}
                  >
                    <ThemedText style={styles.findFriendsText}>Find Friends</ThemedText>
                  </TouchableOpacity>
                </ThemedView>
              }
              refreshControl={
                <RefreshControl 
                  refreshing={refreshing} 
                  onRefresh={handleRefresh} 
                />
              }
            />
          </>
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
  headerText: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 16,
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
  requestItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f7ff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e0edff',
  },
  avatarContainer: {
    marginRight: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  avatarPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarInitial: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  requestInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  requestName: {
    fontWeight: 'bold',
    fontSize: 16,
    marginBottom: 4,
  },
  requestEmail: {
    color: '#666',
    fontSize: 14,
    marginBottom: 4,
  },
  requestDate: {
    color: '#888',
    fontSize: 12,
  },
  actionButtons: {
    alignItems: 'center',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 20,
    marginBottom: 8,
    justifyContent: 'center',
    minWidth: 100,
  },
  actionButtonText: {
    color: 'white',
    marginLeft: 6,
    fontWeight: 'bold',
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
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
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
});
