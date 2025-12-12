import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  FlatList, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator, 
  View,
  Image,
  KeyboardAvoidingView,
  Platform,
  Animated,
  RefreshControl,
  Pressable,
  Modal,
  TouchableWithoutFeedback,
  Alert,
  ScrollView,
  Keyboard,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, Stack, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
// Add proper type for User
interface User {
  uid: string; 
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

// Create empty BottomSheet component for now
const BottomSheet: React.FC<BottomSheetProps> = ({ visible, onClose, children }) => {
  if (!visible) return null;
  
  return (
    <TouchableWithoutFeedback onPress={onClose}>
      <View style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'white',
        borderTopLeftRadius: 15,
        borderTopRightRadius: 15,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
        elevation: 5,
      }}>
        {children}
      </View>
    </TouchableWithoutFeedback>
  );
};

interface MessageReaction {
  userId: string;
  type: string;
  timestamp: Date;
}

interface Message {
  id: string;
  text: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string | null;
  createdAt: Date;
  status: 'sending' | 'sent' | 'delivered' | 'read';
  reactions?: MessageReaction[];
  replyTo?: string;
  attachments?: Array<{
    type: 'image' | 'document' | 'audio' | 'location';
    uri?: string;
    name?: string;
    size?: number;
    mimeType?: string;
    duration?: number;
    latitude?: number;
    longitude?: number;
  }>;
}

interface Participant {
  id: string;
  name: string;
}

export default function ChatDetailScreen() {
  const params = useLocalSearchParams();
  const id = params.id as string;
  // Fix type definition for user
  const { user } = useAuth() as { user: User | null };
  const router = useRouter();
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [chatInfo, setChatInfo] = useState({
    title: 'Chat',
    isGroup: false,
    participants: [] as Participant[],
    avatar: null
  });
  const [messages, setMessages] = useState<Message[]>([
    { 
      id: '1', 
      text: 'Hello there!', 
      senderId: 'other-user', 
      senderName: 'John Doe',
      senderAvatar: null,
      createdAt: new Date(Date.now() - 3600000),
      status: 'read'
    },
    { 
      id: '2', 
      text: 'Hi! How are you?', 
      // Add null check for user?.uid
      senderId: user?.uid || 'current-user', 
      createdAt: new Date(Date.now() - 1800000),
      status: 'delivered'
    },
    { 
      id: '3', 
      text: 'I\'m doing well, thanks for asking! What about you? Have you been working on any interesting projects lately?', 
      senderId: 'other-user', 
      senderName: 'John Doe',
      senderAvatar: null,
      createdAt: new Date(Date.now() - 900000),
      status: 'read'
    }
  ]);

  const flatListRef = useRef<FlatList>(null);
  const inputRef = useRef<TextInput>(null);
  const typingAnimation = useRef(new Animated.Value(0)).current;
  const swipeRef = useRef<any>(null);
  
  // Add these new states
  const [showAttachmentOptions, setShowAttachmentOptions] = useState(false);
  // Initialize attachments properly
  const [attachments, setAttachments] = useState<Message['attachments']>([]);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [reactingToMessageId, setReactingToMessageId] = useState<string | null>(null);
  const [showReactions, setShowReactions] = useState(false);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordingInterval, setRecordingInterval] = useState<NodeJS.Timeout | null>(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [quotedMessage, setQuotedMessage] = useState<Message | null>(null);
  const [userTyping, setUserTyping] = useState(false);
  const [userOnlineStatus, setUserOnlineStatus] = useState(true);
  const [lastSeen, setLastSeen] = useState(new Date());
  const [swipedMessage, setSwipedMessage] = useState<Message | null>(null);

  // Animate typing indicator
  useEffect(() => {
    let timeout: NodeJS.Timeout | undefined;
    
    if (typing) {
      // Random typing simulation
      timeout = setTimeout(() => {
        setTyping(false);
      }, Math.random() * 3000 + 1000);
      
      Animated.loop(
        Animated.sequence([
          Animated.timing(typingAnimation, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(typingAnimation, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
          })
        ])
      ).start();
    } else {
      typingAnimation.setValue(0);
    }
    
    return () => {
      if (timeout) clearTimeout(timeout);
    };
  }, [typing]);
  
  useEffect(() => {
    // Simulate fetching chat details based on ID
    const fetchChatInfo = async () => {
      // In real app, fetch from API or database
      setChatInfo({
        title: `Chat with John Doe`,
        isGroup: false,
        participants: [{id: 'other-user', name: 'John Doe'}],
        avatar: null
      });
    };
    fetchChatInfo();
  }, [id]);

  useEffect(() => {
    const interval = setInterval(() => {
      // Alternar estado online cada 15 segundos para demostración
      setUserOnlineStatus(prev => !prev);
      if (!userOnlineStatus) {
        setLastSeen(new Date());
      }
    }, 15000);
    
    return () => clearInterval(interval);
  }, [userOnlineStatus]);

  const handleRefresh = async () => {
    setRefreshing(true);
    // In real app, fetch new messages
    setTimeout(() => {
      setRefreshing(false);
    }, 1500);
  };

  const handleAttachmentPress = () => {
    setShowAttachmentOptions(true);
  };

  const handleSendMessage = () => {
    if (!messageText.trim() && (attachments?.length || 0) === 0) return;
    
    setSending(true);
    // Simulate sending a message
    setTimeout(() => {
      const newMessage: Message = {
        id: Date.now().toString(),
        text: messageText,
        senderId: user?.uid || 'current-user',
        createdAt: new Date(),
        status: 'sending',
        attachments: attachments?.length ? [...attachments] : undefined,
        replyTo: replyingTo || undefined,
      };
      
      setMessages(prev => [newMessage, ...prev]);
      setMessageText('');
      setAttachments([]);
      setReplyingTo(null);
      setSending(false);
      
      // Simulate message sent and then delivered
      setTimeout(() => {
        setMessages(prev => prev.map(msg => 
          msg.id === newMessage.id ? {...msg, status: 'sent'} : msg
        ));
        
        setTimeout(() => {
          setMessages(prev => prev.map(msg => 
            msg.id === newMessage.id ? {...msg, status: 'delivered'} : msg
          ));
          
          // Simulate other person typing after receiving message
          setTyping(true);
          
          // Simulate response after typing
          setTimeout(() => {
            setTyping(false);
            
            // Add response message
            const responseMessage: Message = {
              id: Date.now().toString(),
              text: getRandomResponse(),
              senderId: 'other-user',
              senderName: 'John Doe',
              senderAvatar: null,
              createdAt: new Date(),
              status: 'read'
            };
            
            setMessages(prev => [responseMessage, ...prev]);
          }, Math.random() * 2000 + 1500);
        }, 1000);
      }, 1000);
    }, 500);
  };

  const getRandomResponse = () => {
    const responses = [
      "That's interesting!",
      "I see, thanks for letting me know.",
      "What are your plans for later?",
      "Have you seen the latest news?",
      "I'm working on a new project, I'll tell you more about it soon.",
      "Would you like to meet up sometime this week?"
    ];
    return responses[Math.floor(Math.random() * responses.length)];
  };

  const formatMessageTime = (date: Date) => {
    const now = new Date();
    const messageDate = new Date(date);
    
    // If same day, show time
    if (now.toDateString() === messageDate.toDateString()) {
      return messageDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    
    // If within 7 days, show day name
    const diffTime = Math.abs(now.getTime() - messageDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays <= 7) {
      return messageDate.toLocaleDateString([], { weekday: 'short' }) + ' ' + 
             messageDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    
    // Otherwise show date
    return messageDate.toLocaleDateString([], { 
      month: 'short', 
      day: 'numeric' 
    });
  };

  // Add this function to handle message long press for reactions
  const handleMessageLongPress = (messageId: string) => {
    setReactingToMessageId(messageId);
    setShowReactions(true);
  };

  // Add function to handle adding reactions
  const handleReaction = (messageId: string, reaction: string) => {
    setMessages(prev => 
      prev.map(msg => 
        msg.id === messageId 
          ? {
              ...msg, 
              reactions: [...(msg.reactions || []), {
                // Add null check for user?.uid
                userId: user?.uid || 'current-user',
                type: reaction,
                timestamp: new Date()
              }]
            }
          : msg
      )
    );
    setShowReactions(false);
  };

  // Fix getMessageActionStyle function
  const getMessageActionStyle = (isCurrentUser: boolean): Record<string, number | undefined> => {
    return isCurrentUser ? { right: -30 } : { left: -30 };
  };

  // Modify the renderMessageItem function to include reactions and reply option
  const renderMessageItem = ({ item, index }: { item: Message, index: number }) => {
    // Add null check for user?.uid
    const isCurrentUser = item.senderId === user?.uid || item.senderId === 'current-user';
    const showAvatar = !isCurrentUser && (index === 0 || messages[index - 1]?.senderId !== item.senderId);
    
    // Determine if we should show the date header
    const showDateHeader = index === messages.length - 1 || 
                          new Date(item.createdAt).toDateString() !== 
                          new Date(messages[index + 1]?.createdAt).toDateString();

    // Group reactions by type
    const reactionCounts: { [key: string]: number } = {};
    if (item.reactions) {
      item.reactions.forEach(reaction => {
        reactionCounts[reaction.type] = (reactionCounts[reaction.type] || 0) + 1;
      });
    }
    
    return (
      <>
        {showDateHeader && (
          <ThemedView style={styles.dateHeaderContainer}>
            <ThemedText style={styles.dateHeader}>
              {new Date(item.createdAt).toLocaleDateString([], {
                weekday: 'long',
                month: 'long',
                day: 'numeric'
              })}
            </ThemedText>
          </ThemedView>
        )}
        <ThemedView style={[
          styles.messageRow,
          isCurrentUser ? styles.currentUserRow : styles.otherUserRow
        ]}>
          {showAvatar && !isCurrentUser ? (
            <View style={styles.avatarContainer}>
              {item.senderAvatar ? (
                <Image source={{ uri: item.senderAvatar }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <ThemedText style={styles.avatarText}>
                    {(item.senderName || 'User')[0].toUpperCase()}
                  </ThemedText>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.avatarSpace} />
          )}
          <Pressable 
            style={({ pressed }) => [
              { opacity: pressed ? 0.8 : 1 },
            ]}
            onLongPress={() => handleMessageLongPress(item.id)} 
            delayLongPress={200}
          >
            <ThemedView 
              style={[
                styles.messageContainer, 
                isCurrentUser ? styles.currentUserMessage : styles.otherUserMessage
              ]}
            >
              {item.replyTo && (
                <View style={styles.replyContainer}>
                  {(() => {
                    const repliedMessage = messages.find(m => m.id === item.replyTo);
                    return repliedMessage ? (
                      <ThemedText style={styles.replyText} numberOfLines={1}>
                        {repliedMessage.text}
                      </ThemedText>
                    ) : (
                      <ThemedText style={styles.replyText}>Message unavailable</ThemedText>
                    );
                  })()}
                </View>
              )}

              {/* Render appropriate content based on message type */}
              {item.text ? (
                <ThemedText style={styles.messageText}>{item.text}</ThemedText>
              ) : null}

              {/* Render attachments if any */}
              {item.attachments?.map((attachment, attachmentIndex) => (
                <View key={`${item.id}-attachment-${attachmentIndex}`} style={styles.attachmentContent}>
                  {attachment.type === 'image' ? (
                    <Image source={{ uri: attachment.uri }} style={styles.messageImage} />
                  ) : attachment.type === 'document' ? (
                    <View style={styles.documentContainer}>
                      <FontAwesome name="file" size={24} color="#007BFF" />
                      <ThemedText style={styles.documentName} numberOfLines={1}>
                        {attachment.name}
                      </ThemedText>
                    </View>
                  ) : attachment.type === 'location' ? (
                    <View style={styles.locationContainer}>
                      <FontAwesome name="map-marker" size={24} color="#E91E63" />
                      <ThemedText style={styles.locationText}>Location</ThemedText>
                      <ThemedText style={styles.locationCoords}>
                        {attachment.latitude?.toFixed(4)}, {attachment.longitude?.toFixed(4)}
                      </ThemedText>
                    </View>
                  ) : attachment.type === 'audio' ? (
                    <View style={styles.audioContainer}>
                      <FontAwesome name="play-circle" size={24} color="#4CAF50" />
                      <View style={styles.audioProgressBar}>
                        <View style={styles.audioProgress} />
                      </View>
                      <ThemedText style={styles.audioDuration}>
                        {`${Math.floor(attachment.duration! / 60)}:${(attachment.duration! % 60).toString().padStart(2, '0')}`}
                      </ThemedText>
                    </View>
                  ) : null}
                </View>
              ))}
              
              <ThemedView style={styles.messageFooter}>
                <ThemedText style={styles.messageTime}>
                  {formatMessageTime(item.createdAt)}
                </ThemedText>
                {isCurrentUser && (
                  <ThemedView style={styles.statusContainer}>
                    {item.status === 'sending' && (
                      <ActivityIndicator size="small" color="rgba(0, 0, 0, 0.5)" />
                    )}
                    {item.status === 'sent' && (
                      <FontAwesome name="check" size={12} color="rgba(0, 0, 0, 0.5)" />
                    )}
                    {item.status === 'delivered' && (
                      <FontAwesome name="check-circle" size={12} color="rgba(0, 0, 0, 0.5)" />
                    )}
                    {item.status === 'read' && (
                      <FontAwesome name="check-circle" size={12} color="#4CAF50" />
                    )}
                  </ThemedView>
                )}
              </ThemedView>
            </ThemedView>
          </Pressable>
          
          {/* Render reactions */}
          {item.reactions && item.reactions.length > 0 && (
            <View 
              style={[
                styles.reactionsContainer,
                isCurrentUser ? styles.reactionsRight : styles.reactionsLeft
              ]}
            >
              {Object.entries(reactionCounts).map(([reaction, count]) => (
                <View key={reaction} style={styles.reaction}>
                  <ThemedText style={styles.reactionEmoji}>
                    {reaction}
                  </ThemedText>
                  {count > 1 && (
                    <ThemedText style={styles.reactionCount}>{count}</ThemedText>
                  )}
                </View>
              ))}
            </View>
          )}
          
          {/* Message actions */}
          <View style={getMessageActionStyle(isCurrentUser)}>
            <TouchableOpacity 
              style={styles.messageAction}
              onPress={() => {
                try {
                  // Add error handling to avoid crashes when native modules aren't available
                  setReplyingTo(item.id);
                } catch (error) {
                  console.warn('Error setting reply:', error);
                  Alert.alert('Error', 'No se pudo responder al mensaje. Por favor, inténtelo de nuevo.');
                }
              }}
            >
              <FontAwesome name="reply" size={12} color="#666" />
            </TouchableOpacity>
          </View>
        </ThemedView>
      </>
    );
  };

  const renderReplyingPreview = () => {
    if (!replyingTo) return null;
    const repliedMessage = messages.find(m => m.id === replyingTo);
    if (!repliedMessage) return null;
    return (
      <View style={styles.replyingContainer}>
        <View style={styles.replyingContent}>
          <ThemedText style={styles.replyingText} numberOfLines={1}>
            {repliedMessage.text}
          </ThemedText>
        </View>
        <TouchableOpacity 
          style={styles.cancelReply} 
          onPress={() => setReplyingTo(null)}
        >
          <FontAwesome name="times" size={16} color="#666" />
        </TouchableOpacity>
      </View>
    );
  };

  // Fix renderAttachmentPreview function to handle array type issues
  const renderAttachmentPreview = () => {
    // Check if attachments exist and ensure it's treated as an array
    if (!attachments || attachments.length === 0) return null;
    
    return (
      <View style={styles.attachmentPreview}>
        {attachments.map((attachment, index) => (
          <View key={index} style={styles.attachmentItem}>
            {attachment.type === 'image' ? (
              <Image source={{ uri: attachment.uri }} style={styles.attachmentImage} />
            ) : attachment.type === 'document' ? (
              <View style={styles.documentPreview}>
                <FontAwesome name="file" size={24} color="#007BFF" />
                <ThemedText style={styles.documentName} numberOfLines={1}>
                  {attachment.name}
                </ThemedText>
              </View>
            ) : attachment.type === 'location' ? (
              <View style={styles.locationPreview}>
                <FontAwesome name="map-marker" size={24} color="#007BFF" />
                <ThemedText style={styles.locationName}>Location</ThemedText>
              </View>
            ) : attachment.type === 'audio' ? (
              <View style={styles.audioPreview}>
                <FontAwesome name="microphone" size={24} color="#007BFF" />
                <ThemedText style={styles.audioName}>
                  {`${Math.floor(attachment.duration! / 60)}:${(attachment.duration! % 60).toString().padStart(2, '0')}`}
                </ThemedText>
              </View>
            ) : null}
            <TouchableOpacity 
              style={styles.removeAttachment} 
              onPress={() => {
                setAttachments(prev => 
                  prev ? prev.filter((_, i) => i !== index) : []
                );
              }}
            >
              <FontAwesome name="times-circle" size={20} color="#FF3B30" />
            </TouchableOpacity>
          </View>
        ))}
      </View>
    );
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 1,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setAttachments((prev = []) => [...prev, { 
          type: 'image', 
          uri: result.assets[0].uri, 
          name: result.assets[0].uri.split('/').pop(),
        }]);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to select image');
    }
  };

  const takePhoto = async () => {
    try {
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 1,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setAttachments((prev = []) => [...prev, { 
          type: 'image', 
          uri: result.assets[0].uri, 
          name: 'photo_' + new Date().getTime() + '.jpg',
        }]);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo');
    }
  };

  const pickDocument = async () => {
    try {
      // Update DocumentPicker usage to match current API
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
      });
      
      if (result.canceled === false) {
        // Update to use the correct properties
        const asset = result.assets?.[0];
        if (asset) {
          setAttachments((prev = []) => [...prev, { 
            type: 'document', 
            uri: asset.uri, 
            name: asset.name,
            size: asset.size,
            mimeType: asset.mimeType
          }]);
        }
      }
    } catch (error) {
      console.error('Error picking document:', error);
      Alert.alert('Error', 'Failed to select document');
    }
  };

  const shareLocation = () => {
    Alert.alert(
      'Share Location',
      'Would you like to share your current location?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'OK', onPress: () => {
          //En la aplicación real, se usaría la API de geolocalización
          setAttachments(currentAttachments => {
            // Se crea una copia segura de los attachments actuales
            const safeAttachments = Array.isArray(currentAttachments) ? [...currentAttachments] : [];
            return [...safeAttachments, { 
              type: 'location',
              latitude: 37.7749,
              longitude: -122.4194,
            }];
          });
        }},
      ]
    );
  };

  const handleStartRecording = () => {
    setIsRecordingAudio(true);
    let seconds = 0;
    const interval = setInterval(() => {
      seconds++;
      setRecordingTime(seconds);
    }, 1000);
    setRecordingInterval(interval);
  };

  const handleStopRecording = () => {
    setIsRecordingAudio(false);
    if (recordingInterval) {
      clearInterval(recordingInterval);
    }
    setRecordingTime(0);
    // Asegurar que attachments sea un array
    setAttachments(prev => {
      const safeAttachments = Array.isArray(prev) ? [...prev] : [];
      return [...safeAttachments, { 
        type: 'audio', 
        duration: recordingTime,
        name: 'audio_message',
      }];
    });
  };

  const formatLastSeen = (date: Date) => {
    const now = new Date();
    const diffMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    
    if (diffMinutes < 1) return 'Ahora mismo';
    if (diffMinutes < 60) return `Hace ${diffMinutes} min`;
    
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `Hace ${diffHours} h`;
    
    return date.toLocaleDateString();
  };

  const handleReplyToMessage = (message: Message) => {
    setReplyingTo(message.id);
    setSwipedMessage(null);
    if (swipeRef.current) {
      swipeRef.current.close();
    }
    // Poner foco en el input
    inputRef.current?.focus();
  };
  
  const handleDeleteMessage = (messageId: string) => {
    Alert.alert(
      '¿Eliminar mensaje?',
      'Esta acción no se puede deshacer',
      [
        { text: 'Cancelar', style: 'cancel' },
        { 
          text: 'Eliminar', 
          style: 'destructive',
          onPress: () => {
            setMessages(prev => prev.filter(msg => msg.id !== messageId));
            setSwipedMessage(null);
          }
        }
      ]
    );
  };

  const handleCopyMessage = (message: Message) => {
    if (message.text) {
      // Replace Clipboard.setString with a temporary solution
      Alert.alert(
        "Text Copied", 
        "This would copy the message to clipboard. Please install expo-clipboard package."
      );
      // Once expo-clipboard is installed, replace the Alert with:
      // Clipboard.setString(message.text);
    }
    setSwipedMessage(null);
  };

  const handleForwardMessage = (message: Message) => {
    // Para implementación futura: abrir modal para seleccionar destinatario
    Alert.alert('Reenviar mensaje', 'Esta función estará disponible próximamente');
    setSwipedMessage(null);
  };

  const renderChatHeader = () => {
    return {
      headerTitle: () => (
        <TouchableOpacity 
          style={styles.headerTitleContainer}
          onPress={() => router.push({ pathname: '/chat-info', params: { id } })}
        >
          <ThemedText style={styles.headerTitle} numberOfLines={1}>
            {chatInfo.title}
          </ThemedText>
          <ThemedText style={styles.headerSubtitle}>
            {userOnlineStatus 
              ? 'En línea' 
              : `Última vez ${formatLastSeen(lastSeen)}`
            }
          </ThemedText>
        </TouchableOpacity>
      ),
      headerRight: () => (
        <View style={styles.headerRight}>
          <TouchableOpacity 
            style={styles.headerButton}
            onPress={() => {/* Implementar llamada */}}
          >
            <FontAwesome name="phone" size={20} color="#007BFF" />
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.headerButton}
            onPress={() => router.push({ pathname: '/chat-info', params: { id } })}
          >
            <FontAwesome name="info-circle" size={20} color="#007BFF" />
          </TouchableOpacity>
        </View>
      ),
    };
  };

  const renderMessageActions = (item: Message, isCurrentUser: boolean) => (
    <View style={[styles.messageActionsContainer, isCurrentUser ? styles.messageActionsRight : styles.messageActionsLeft]}>
      <TouchableOpacity 
        style={styles.messageActionButton}
        onPress={() => handleReplyToMessage(item)}
      >
        <FontAwesome name="reply" size={16} color="#666" />
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={styles.messageActionButton}
        onPress={() => handleForwardMessage(item)}
      >
        <FontAwesome name="share" size={16} color="#666" />
      </TouchableOpacity>
      
      {isCurrentUser && (
        <TouchableOpacity 
          style={styles.messageActionButton}
          onPress={() => handleDeleteMessage(item.id)}
        >
          <FontAwesome name="trash" size={16} color="#FF3B30" />
        </TouchableOpacity>
      )}
      
      <TouchableOpacity 
        style={styles.messageActionButton}
        onPress={() => handleCopyMessage(item)}
      >
        <FontAwesome name="copy" size={16} color="#666" />
      </TouchableOpacity>
    </View>
  );

  return (
    <>
      <Stack.Screen 
        options={{ 
          ...renderChatHeader(),
          headerShown: true,
        }}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
      >
        <ThemedView style={styles.container}>
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessageItem}
            keyExtractor={item => item.id}
            style={styles.messagesList}
            contentContainerStyle={styles.messagesContent}
            inverted
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={['#007BFF']}
                tintColor="#007BFF"
              />
            }
          />

          {typing && (
            <ThemedView style={styles.typingContainer}>
              <ThemedView style={styles.typingBubble}>
                <Animated.View style={[
                  styles.typingDot,
                  { opacity: typingAnimation }
                ]} />
                <Animated.View style={[
                  styles.typingDot,
                  { opacity: typingAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.3, 0.7]
                  }) }
                ]} />
                <Animated.View style={[
                  styles.typingDot,
                  { opacity: typingAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.7, 1]
                  }) }
                ]} />
              </ThemedView>
            </ThemedView>
          )}

          {renderReplyingPreview()}
          {renderAttachmentPreview()}

          <ThemedView style={styles.inputContainer}>
            <TouchableOpacity 
              style={styles.attachButton}
              onPress={handleAttachmentPress}
            >
              <FontAwesome name="paperclip" size={20} color="#666" />
            </TouchableOpacity>
            
            <TextInput
              ref={inputRef}
              style={styles.input}
              value={messageText}
              onChangeText={setMessageText}
              placeholder="Type a message..."
              multiline
              maxLength={1000}
            />
            
            {messageText.trim() || (attachments && attachments.length > 0) ? (
              <TouchableOpacity 
                style={styles.sendButton} 
                onPress={handleSendMessage}
                disabled={sending && !messageText.trim() && !(attachments && attachments.length > 0)}
              >
                {sending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <FontAwesome name="send" size={18} color="#fff" />
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity 
                style={styles.micButton}
                onPressIn={() => handleStartRecording()}
                onPressOut={() => handleStopRecording()}
              >
                <FontAwesome 
                  name={isRecordingAudio ? "stop-circle" : "microphone"} 
                  size={20} 
                  color={isRecordingAudio ? "#FF3B30" : "#666"} 
                />
              </TouchableOpacity>
            )}
          </ThemedView>
        </ThemedView>
      </KeyboardAvoidingView>

      <BottomSheet
        visible={showAttachmentOptions}
        onClose={() => setShowAttachmentOptions(false)}
      >
        <View style={styles.attachmentOptions}>
          <TouchableOpacity 
            style={styles.attachmentOption}
            onPress={() => {
              pickImage();
              setShowAttachmentOptions(false);
            }}
          >
            <View style={[styles.attachmentIcon, { backgroundColor: '#4CAF50' }]}>
              <FontAwesome name="image" size={24} color="#fff" />
            </View>
            <ThemedText style={styles.attachmentLabel}>Gallery</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.attachmentOption}
            onPress={() => {
              takePhoto();
              setShowAttachmentOptions(false);
            }}
          >
            <View style={[styles.attachmentIcon, { backgroundColor: '#2196F3' }]}>
              <FontAwesome name="camera" size={24} color="#fff" />
            </View>
            <ThemedText style={styles.attachmentLabel}>Camera</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.attachmentOption}
            onPress={() => {
              pickDocument();
              setShowAttachmentOptions(false);
            }}
          >
            <View style={[styles.attachmentIcon, { backgroundColor: '#FF9800' }]}>
              <FontAwesome name="file" size={24} color="#fff" />
            </View>
            <ThemedText style={styles.attachmentLabel}>Document</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.attachmentOption}
            onPress={() => {
              shareLocation();
              setShowAttachmentOptions(false);
            }}
          >
            <View style={[styles.attachmentIcon, { backgroundColor: '#E91E63' }]}>
              <FontAwesome name="map-marker" size={24} color="#fff" />
            </View>
            <ThemedText style={styles.attachmentLabel}>Location</ThemedText>
          </TouchableOpacity>
        </View>
      </BottomSheet>
    </>
  );
}

// Explicitly type the styles 
const styles = StyleSheet.create({
  keyboardAvoid: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    padding: 10,
  },
  dateHeaderContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  dateHeader: {
    fontSize: 12,
    color: '#666',
    backgroundColor: 'rgba(0,0,0,0.05)',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 12,
    overflow: 'hidden',
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: 8,
    alignItems: 'flex-end',
  },
  currentUserRow: {
    justifyContent: 'flex-end',
  },
  otherUserRow: {
    justifyContent: 'flex-start',
  },
  avatarContainer: {
    marginRight: 8,
    marginBottom: 4,
  },
  avatarSpace: {
    width: 32,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  avatarPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 14,
  },
  messageContainer: {
    borderRadius: 18,
    padding: 12,
    maxWidth: '75%',
  },
  currentUserMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#dcf8c6',
    borderBottomRightRadius: 4,
  },
  otherUserMessage: {
    alignSelf: 'flex-start',
    backgroundColor: 'white',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
  },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 4,
  },
  messageTime: {
    fontSize: 10,
    color: 'rgba(0, 0, 0, 0.5)',
  },
  statusContainer: {
    marginLeft: 4,
  },
  typingContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  typingBubble: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 12,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    width: 64,
  },
  typingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#666',
    marginHorizontal: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 10,
    alignItems: 'flex-end',
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e5e5e5',
  },
  attachButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: '#f2f2f2',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 8,
    maxHeight: 100,
    minHeight: 40,
    marginHorizontal: 8,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  micButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerButton: {
    padding: 8,
  },
  attachmentPreview: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#f9f9f9',
  },
  attachmentItem: {
    position: 'relative',
    marginRight: 10,
  },
  attachmentImage: {
    width: 80,
    height: 80,
    borderRadius: 8,
  },
  documentPreview: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: '#e3f2fd',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 5,
  },
  documentName: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 5,
  },
  locationPreview: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: '#fce4ec',
    justifyContent: 'center',
    alignItems: 'center',
  },
  locationName: {
    fontSize: 12,
    marginTop: 5,
  },
  audioPreview: {
    width: 80,
    height: 80,
    borderRadius: 8,
    backgroundColor: '#e8f5e9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  audioName: {
    fontSize: 12,
    marginTop: 5,
  },
  removeAttachment: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: 'white',
    borderRadius: 10,
  },
  replyingContainer: {
    flexDirection: 'row',
    padding: 10,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    borderLeftWidth: 4,
    borderLeftColor: '#007BFF',
  },
  replyingContent: {
    flex: 1,
    paddingLeft: 10,
  },
  replyingText: {
    fontSize: 14,
    color: '#666',
  },
  cancelReply: {
    padding: 8,
  },
  attachmentOptions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    padding: 20,
  },
  attachmentOption: {
    alignItems: 'center',
    width: 80,
  },
  attachmentIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  attachmentLabel: {
    fontSize: 12,
  },
  recordingTime: {
    position: 'absolute',
    right: -40,
    fontSize: 12,
    color: '#FF3B30',
  },
  messageAction: {
    position: 'absolute',
    top: 0,
    padding: 5,
  },
  reactionsContainer: {
    position: 'absolute',
    bottom: -10,
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 20,
    paddingHorizontal: 5,
    paddingVertical: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
    elevation: 2,
  },
  reactionsLeft: {
    left: 30,
  },
  reactionsRight: {
    right: 10,
  },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  reactionEmoji: {
    fontSize: 14,
  },
  reactionCount: {
    fontSize: 12,
    marginLeft: 2,
    color: '#666',
  },
  reactionsOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  reactionsPanel: {
    backgroundColor: 'white',
    borderRadius: 30,
    padding: 10,
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 10,
  },
  reactionButton: {
    width: 80,
    alignItems: 'center',
  },
  reactionButtonText: {
    fontSize: 24,
  },
  headerTitleContainer: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#666',
  },
  headerRight: {
    flexDirection: 'row',
  },
  messageActionsContainer: {
    position: 'absolute',
    top: -40,
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
    elevation: 2,
    zIndex: 10,
  },
  messageActionsLeft: {
    left: 10,
  },
  messageActionsRight: {
    right: 10,
  },
  messageActionButton: {
    padding: 8,
    marginHorizontal: 4,
  },
  emojiContainer: {
    backgroundColor: '#f0f0f0',
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  emojiButton: {
    paddingHorizontal: 10,
  },
  emoji: {
    fontSize: 24,
  },
  swipedMessage: {
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  replyContainer: {
    borderLeftWidth: 3,
    borderLeftColor: '#007BFF',
    paddingLeft: 8,
    marginBottom: 8,
    backgroundColor: 'rgba(0, 123, 255, 0.05)',
    borderRadius: 4,
  },
  replyText: {
    fontSize: 12,
    color: '#777',
    fontStyle: 'italic',
  },
  messageImage: {
    maxWidth: '100%',
    borderRadius: 8,
    resizeMode: 'cover',
  },
  documentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#e3f2fd',
    borderRadius: 8,
  },
  locationContainer: {
    padding: 8,
    backgroundColor: '#fce4ec',
    borderRadius: 8,
    alignItems: 'center',
  },
  locationText: {
    fontSize: 14,
    fontWeight: 'bold',
    marginVertical: 4,
  },
  locationCoords: {
    fontSize: 12,
    color: '#666',
  },
  audioContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#e8f5e9',
    borderRadius: 8,
  },
  audioProgressBar: {
    flex: 1,
    height: 4,
    backgroundColor: '#e0e0e0',
    borderRadius: 2,
    marginHorizontal: 8,
  },
  audioProgress: {
    height: 4,
    backgroundColor: '#4CAF50',
    borderRadius: 2,
    width: '60%',
  },
  audioDuration: {
    fontSize: 12,
    color: '#666',
    minWidth: 40,
    textAlign: 'right',
  },
  attachmentContent: {
    marginVertical: 8,
  },
});