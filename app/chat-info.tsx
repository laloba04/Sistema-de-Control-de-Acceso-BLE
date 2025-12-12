import React, { useState, useEffect } from 'react';
import { StyleSheet, TouchableOpacity, View, FlatList, Image, Alert, ScrollView, ActivityIndicator, Switch } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'; // Fix: Replace useSearchParams with useLocalSearchParams
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { getUserProfile } from '@/firebase/firestore';

interface User {
  uid: string;
  email: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

interface Participant {
  id: string;
  name: string;
  email: string;
  isAdmin: boolean;
  photoURL: string | null;
}

interface ChatInfo {
  id: string;
  title: string;
  isGroup: boolean;
  createdAt: Date;
  createdBy: string;
  description: string;
  participants: Participant[];
  photoURL?: string | null;
}

export default function ChatInfoScreen() {
  const { id } = useLocalSearchParams();
  const [chatInfo, setChatInfo] = useState<ChatInfo | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [muteNotifications, setMuteNotifications] = useState(false);
  const [blockUser, setBlockUser] = useState(false);
  const router = useRouter();
  const { user } = useAuth() as { user: User | null };
  //simulacion de datos de usuario
  useEffect(() => {
    const loadChatInfo = async () => {
      setLoading(true);
      try {
        
        await new Promise((resolve) => setTimeout(resolve, 1000));
        
        const mockParticipants: Participant[] = [
          {
            id: 'user1',
            name: 'John Doe',
            email: 'john@example.com',
            isAdmin: true,
            photoURL: null
          },
          {
            id: 'user2',
            name: 'Jane Smith',
            email: 'jane@example.com',
            isAdmin: false,
            photoURL: null
          },

          {
            id: 'user3',
            name: 'Alice Johnson',
            email: 'alice@example.com',
            isAdmin: false,
            photoURL: null
          }
        ];
        
        setChatInfo({
          id: id as string,
          title: 'Project Team',
          isGroup: true,
          createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          createdBy: 'user1',
          description: 'Team chat for the new project',
          participants: mockParticipants
        });
        
        setParticipants(mockParticipants);
      } catch (error) {
        console.error("Error loading chat info:", error);
        Alert.alert("Error", "Failed to load chat information");
      } finally {
        setLoading(false);
      }
    };
    
    loadChatInfo();
  }, [id]);

  const handleLeaveChat = () => {
    Alert.alert(
      "Leave Chat",
      "Are you sure you want to leave this chat?",
      [
        {
          text: "Cancel",
          style: "cancel"
        },
        { 
          text: "Leave", 
          style: "destructive",
          onPress: () => {
            router.back();
          }
        }
      ]
    );
  };

  const handleAddParticipants = () => {
    if (chatInfo) { 
      router.push({
        pathname: "/add-friends" as any,
        params: { chatId: chatInfo.id }
      });
    }
  };

  const renderParticipant = ({ item }: { item: Participant }) => {
    const isCurrentUser = item.id === user?.uid;
    
    return (
      <View style={styles.participantItem}>
        <View style={styles.userInfo}>
          {item.photoURL ? (
            <Image source={{ uri: item.photoURL }} style={styles.participantPhoto} />
          ) : (
            <View style={styles.photoPlaceholder}>
              <ThemedText style={styles.placeholderText}>
                {item.name[0].toUpperCase()}
              </ThemedText>
            </View>
          )}
          
          <View style={styles.participantDetails}>
            <ThemedText style={styles.participantName}>
              {item.name} {isCurrentUser && "(You)"}
            </ThemedText>
            
            <ThemedText style={styles.participantEmail}>
              {item.email}
            </ThemedText>
            
            {item.isAdmin && (
              <View style={styles.adminBadge}>
                <ThemedText style={styles.adminText}>Admin</ThemedText>
              </View>
            )}
          </View>
        </View>
        
        <TouchableOpacity style={styles.userActions}>
          <FontAwesome name="ellipsis-v" size={18} color="#666" />
        </TouchableOpacity>
      </View>
    );
  };

  const renderMedia = () => {
    const mediaItems = Array(6).fill(null).map((_, index) => ({
      id: `media_${index}`,
      type: index % 3 === 0 ? 'document' : 'image',
      url: 'https://via.placeholder.com/100',
      name: index % 3 === 0 ? `Document_${index}.pdf` : `Image_${index}.jpg`
    }));
    
    return (
      <ThemedView style={styles.mediaGrid}>
        {mediaItems.slice(0, 6).map(item => (
          <View key={item.id} style={styles.mediaItem}>
            {item.type === 'image' ? (
              <Image source={{ uri: item.url }} style={styles.mediaImage} />
            ) : (
              <View style={styles.documentPreview}>
                <FontAwesome name="file-pdf-o" size={24} color="#FF5722" />
                <ThemedText style={styles.documentName} numberOfLines={1}>
                  {item.name}
                </ThemedText>
              </View>
            )}
          </View>
        ))}
        
        <TouchableOpacity style={styles.seeAllMedia}>
          <ThemedText style={styles.seeAllText}>See All</ThemedText>
          <FontAwesome name="angle-right" size={16} color="#007BFF" />
        </TouchableOpacity>
      </ThemedView>
    );
  };

  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
      </ThemedView>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: chatInfo?.isGroup ? "Group Info" : "Chat Info",
          headerTitleStyle: { fontSize: 18 }
        }}
      />
      <ScrollView>
        <ThemedView style={styles.container}>
          {/* Header with chat photo and title */}
          <ThemedView style={styles.header}>
            <View style={styles.chatPhotoContainer}>
              {chatInfo?.photoURL ? (
                <Image source={{ uri: chatInfo.photoURL }} style={styles.chatPhoto} />
              ) : (
                <View style={styles.photoPlaceholderLarge}>
                  <ThemedText style={styles.photoPlaceholderTextLarge}>
                    {chatInfo?.title ? chatInfo.title[0].toUpperCase() : "?"}
                  </ThemedText>
                </View>
              )}
              
              {chatInfo?.isGroup && (
                <TouchableOpacity 
                  style={styles.editPhotoButton}
                  onPress={() => Alert.alert("Edit Photo", "This would allow changing the group photo")}
                >
                  <FontAwesome name="camera" size={18} color="#fff" />
                </TouchableOpacity>
              )}
            </View>
            
            <ThemedText style={styles.chatTitle}>
              {chatInfo?.title || "Chat"}
            </ThemedText>
            
            {chatInfo?.isGroup && chatInfo.description && (
              <ThemedText style={styles.chatDescription}>
                {chatInfo.description}
              </ThemedText>
            )}
            
            <View style={styles.chatMeta}>
              <ThemedText style={styles.createdText}>
                Created {chatInfo?.createdAt.toLocaleDateString()}
              </ThemedText>
            </View>
          </ThemedView>
          
          {/* Quick actions */}
          <ThemedView style={styles.quickActions}>
            <TouchableOpacity style={styles.actionButton}>
              <View style={[styles.actionIcon, styles.searchAction]}>
                <FontAwesome name="search" size={18} color="#fff" />
              </View>
              <ThemedText style={styles.actionText}>Search</ThemedText>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.actionButton}>
              <View style={[styles.actionIcon, styles.notificationAction]}>
                <FontAwesome name="bell" size={18} color="#fff" />
              </View>
              <ThemedText style={styles.actionText}>Notifications</ThemedText>
            </TouchableOpacity>
            
            {chatInfo?.isGroup && (
              <TouchableOpacity style={styles.actionButton} onPress={handleAddParticipants}>
                <View style={[styles.actionIcon, styles.addUserAction]}>
                  <FontAwesome name="user-plus" size={18} color="#fff" />
                </View>
                <ThemedText style={styles.actionText}>Add People</ThemedText>
              </TouchableOpacity>
            )}
          </ThemedView>
          
          {/* Shared media */}
          <ThemedView style={styles.section}>
            <ThemedText style={styles.sectionTitle}>Media, Links, and Docs</ThemedText>
            {renderMedia()}
          </ThemedView>
          
          {/* Participants section for groups */}
          {chatInfo?.isGroup && (
            <ThemedView style={styles.section}>
              <View style={styles.sectionHeader}>
                <ThemedText style={styles.sectionTitle}>
                  {participants.length} Members
                </ThemedText>
                
                <TouchableOpacity onPress={handleAddParticipants}>
                  <ThemedText style={styles.addParticipantsText}>Add</ThemedText>
                </TouchableOpacity>
              </View>
              
              <FlatList
                data={participants}
                renderItem={renderParticipant}
                keyExtractor={(item) => item.id}
                scrollEnabled={false}
              />
            </ThemedView>
          )}
          
          {/* Settings */}
          <ThemedView style={styles.section}>
            <ThemedText style={styles.sectionTitle}>Settings</ThemedText>
            
            <View style={styles.settingItem}>
              <View style={styles.settingInfo}>
                <FontAwesome name="bell-slash" size={20} color="#666" style={styles.settingIcon} />
                <ThemedText style={styles.settingLabel}>Mute notifications</ThemedText>
              </View>
              <Switch
                value={muteNotifications}
                onValueChange={setMuteNotifications}
                trackColor={{ false: '#ddd', true: '#007BFF80' }}
                thumbColor={muteNotifications ? '#007BFF' : '#f4f3f4'}
              />
            </View>
            
            {!chatInfo?.isGroup && (
              <View style={styles.settingItem}>
                <View style={styles.settingInfo}>
                  <FontAwesome name="ban" size={20} color="#FF3B30" style={styles.settingIcon} />
                  <ThemedText style={[styles.settingLabel, { color: '#FF3B30' }]}>Block user</ThemedText>
                </View>
                <Switch
                  value={blockUser}
                  onValueChange={setBlockUser}
                  trackColor={{ false: '#ddd', true: '#FF3B3080' }}
                  thumbColor={blockUser ? '#FF3B30' : '#f4f3f4'}
                />
              </View>
            )}
          </ThemedView>
          
          {/* Danger zone */}
          <ThemedView style={styles.dangerSection}>
            <TouchableOpacity 
              style={styles.dangerButton}
              onPress={handleLeaveChat}
            >
              <FontAwesome name="sign-out" size={20} color="#FF3B30" style={styles.dangerButtonIcon} />
              <ThemedText style={styles.dangerButtonText}>
                {chatInfo?.isGroup ? "Leave Group" : "Delete Chat"}
              </ThemedText>
            </TouchableOpacity>
            
            {chatInfo?.isGroup && user?.uid === chatInfo.createdBy && (
              <TouchableOpacity 
                style={[styles.dangerButton, styles.deleteGroupButton]}
                onPress={() => Alert.alert(
                  "Delete Group", 
                  "Are you sure? This action cannot be undone.",
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Delete", style: "destructive" }
                  ]
                )}
              >
                <FontAwesome name="trash" size={20} color="#FF3B30" style={styles.dangerButtonIcon} />
                <ThemedText style={styles.dangerButtonText}>Delete Group</ThemedText>
              </TouchableOpacity>
            )}
          </ThemedView>
        </ThemedView>
      </ScrollView>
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
  header: {
    alignItems: 'center',
    padding: 16,
    marginBottom: 16,
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
  },
  chatPhotoContainer: {
    position: 'relative',
    marginBottom: 16,
  },
  chatPhoto: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  photoPlaceholderLarge: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoPlaceholderTextLarge: {
    fontSize: 36,
    color: '#fff',
    fontWeight: 'bold',
  },
  editPhotoButton: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#007BFF',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#f8f8f8',
  },
  chatTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  chatDescription: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 16,
  },
  chatMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createdText: {
    fontSize: 14,
    color: '#999',
  },
  section: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  addParticipantsText: {
    color: '#007BFF',
    fontWeight: '500',
  },
  participantItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  participantPhoto: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  photoPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  placeholderText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: 'bold',
  },
  participantDetails: {
    flex: 1,
  },
  participantName: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  participantEmail: {
    fontSize: 14,
    color: '#666',
  },
  adminBadge: {
    backgroundColor: '#4CAF50',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  adminText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  userActions: {
    padding: 8,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  actionButton: {
    alignItems: 'center',
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  searchAction: {
    backgroundColor: '#FF9800',
  },
  notificationAction: {
    backgroundColor: '#4CAF50',
  },
  addUserAction: {
    backgroundColor: '#007BFF',
  },
  actionText: {
    fontSize: 12,
  },
  mediaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  mediaItem: {
    width: '32%',
    aspectRatio: 1,
    marginBottom: 8,
    borderRadius: 8,
    overflow: 'hidden',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  documentPreview: {
    width: '100%',
    height: '100%',
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  documentName: {
    fontSize: 10,
    marginTop: 4,
    textAlign: 'center',
  },
  seeAllMedia: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  seeAllText: {
    color: '#007BFF',
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingIcon: {
    marginRight: 12,
  },
  settingLabel: {
    fontSize: 16,
  },
  dangerSection: {
    backgroundColor: '#fff5f5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 32,
  },
  dangerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  deleteGroupButton: {
    borderTopWidth: 1,
    borderTopColor: '#ffcccc',
    marginTop: 12,
    paddingTop: 12,
  },
  dangerButtonIcon: {
    marginRight: 12,
  },
  dangerButtonText: {
    color: '#FF3B30',
    fontSize: 16,
    fontWeight: '500',
  },
});
