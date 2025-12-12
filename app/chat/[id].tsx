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
  Dimensions,
  Keyboard,
  Text as RNText
} from 'react-native';
import { useLocalSearchParams, Stack, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { formatDistanceToNow } from 'date-fns';
import { useChat } from '@/context/ChatContext';
import { getUserProfile } from '@/firebase/firestore';
import { getDoc, doc, collection, addDoc, serverTimestamp, query, where, orderBy, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '@/firebase/config';
import * as Haptics from 'expo-haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Define proper interfaces for all data types
interface User {
  uid: string;
  email: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

interface Message {
  id: string;
  text: string;
  senderId: string;
  senderName?: string;
  createdAt: Date;
  reactions?: MessageReaction[];
  attachments?: Attachment[];
  replyTo?: string;
  status?: 'sent' | 'delivered' | 'read';
}

interface MessageReaction {
  userId: string;
  type: string;
  timestamp: Date;
}

interface Attachment {
  type: 'image' | 'document' | 'audio' | 'location';
  uri?: string;
  name?: string;
  size?: number;
  mimeType?: string;
  duration?: number;
  latitude?: number;
  longitude?: number;
}

interface Conversation {
  id: string;
  title?: string;
  isGroup?: boolean;
  participants: string[];
  photoURL?: string;
}

interface Participant {
  id: string;
  name: string;
}

// Component props interfaces
interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

interface MessageBubbleProps {
  message: Message;
  isCurrentUser: boolean;
  onLongPress: () => void;
  hasReactions: boolean;
  children?: React.ReactNode;
}

interface ReactionPickerProps {
  visible: boolean;
  onSelect: (reaction: string) => void;
  onClose: () => void;
}

// Componente mejorado de BottomSheet con animación
const BottomSheet: React.FC<BottomSheetProps> = ({ visible, onClose, children }) => {
  const [animation] = useState(new Animated.Value(visible ? 0 : 1));
  
  useEffect(() => {
    Animated.timing(animation, {
      toValue: visible ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [visible]);
  
  if (!visible) return null;
  
  const translateY = animation.interpolate({
    inputRange: [0, 1],
    outputRange: [300, 0],
  });
  
  return (
    <TouchableWithoutFeedback onPress={onClose}>
      <View style={styles.bottomSheetOverlay}>
        <TouchableWithoutFeedback>
          <Animated.View style={[
            styles.bottomSheetContainer,
            { transform: [{ translateY }] }
          ]}>
            {children}
          </Animated.View>
        </TouchableWithoutFeedback>
      </View>
    </TouchableWithoutFeedback>
  );
};

// Componente para burbuja de mensaje con efecto de rebote
const MessageBubble: React.FC<MessageBubbleProps> = React.memo(({ message, isCurrentUser, onLongPress, hasReactions, children }) => {
  const bounceAnim = useRef(new Animated.Value(1)).current;
  
  const triggerBounce = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.timing(bounceAnim, { 
        toValue: 0.95, 
        duration: 100,
        useNativeDriver: true 
      }),
      Animated.spring(bounceAnim, { 
        toValue: 1,
        friction: 3,
        useNativeDriver: true 
      })
    ]).start();
  };

  return (
    <Pressable
      onLongPress={() => {
        triggerBounce();
        onLongPress();
      }}
      delayLongPress={200}
    >
      <Animated.View style={[
        styles.messageBubble,
        isCurrentUser ? styles.sentBubble : styles.receivedBubble,
        hasReactions && styles.messageWithReaction,
        { transform: [{ scale: bounceAnim }] }
      ]}>
        {children}
      </Animated.View>
    </Pressable>
  );
});

// Componente para panel de reacciones
const ReactionPanel: React.FC<ReactionPickerProps> = ({ visible, onSelect, onClose }) => {
  if (!visible) return null;
  
  const reactions = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
  
  return (
    <View style={styles.reactionPanelOverlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      <View style={styles.reactionPanel}>
        {reactions.map(reaction => (
          <TouchableOpacity 
            key={reaction} 
            style={styles.reactionButton}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onSelect(reaction);
            }}
          >
            <ThemedText style={styles.reactionEmoji}>{reaction}</ThemedText>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

export default function ChatDetailScreen() {
  const { id } = useLocalSearchParams();
  const { user } = useAuth() as { user: User | null };  // Fix #1: Allow user to be null
  const router = useRouter();
  const chatContext = useChat();
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [chatInfo, setChatInfo] = useState<Conversation>({
    id: id?.toString() || '',  // Fix: Ensure id is provided
    title: 'Chat',
    isGroup: false,
    participants: [],
    photoURL: undefined // Changed from null to undefined
  });
  
  // Estado para características mejoradas
  const [showAttachmentOptions, setShowAttachmentOptions] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [showReactions, setShowReactions] = useState(false);
  const [reactingToMessageId, setReactingToMessageId] = useState<string | null>(null);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [recordingInterval, setRecordingInterval] = useState<NodeJS.Timeout | null>(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [selectedMessageActions, setSelectedMessageActions] = useState<string | null>(null);
  
  // Refs
  const flatListRef = useRef<FlatList<Message>>(null);
  const inputRef = useRef<TextInput>(null);
  const typingAnimation = useRef(new Animated.Value(0)).current;
  const messageUnsubscribeRef = useRef<(() => void) | undefined>(undefined);
  
  const [messages, setMessages] = useState<Message[]>([]);

  // Escuchar eventos del teclado
  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      'keyboardDidShow',
      () => {
        setKeyboardVisible(true);
        // Hide emoji panel when keyboard shows
        if (showEmojis) {
          setShowEmojis(false);
        }
        flatListRef.current?.scrollToOffset({ offset: 0 });
      }
    );
    
    const keyboardDidHideListener = Keyboard.addListener(
      'keyboardDidHide',
      () => {
        setKeyboardVisible(false);
      }
    );

    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, [showEmojis]);

  // Cargar información del chat y mensajes
  useEffect(() => {
    const fetchChatInfo = async () => {
      try {
        const conversationRef = doc(db, 'conversations', id?.toString() || '');
        const conversationSnap = await getDoc(conversationRef);
        
        if (conversationSnap.exists()) {
          const conversation = { 
            id: conversationSnap.id, 
            ...conversationSnap.data() 
          } as Conversation;
          
          if (conversation.isGroup) {
            setChatInfo({
              id: conversationSnap.id, // Fix: Add id
              title: conversation.title || 'Grupo',
              isGroup: true,
              participants: conversation.participants || [],
              photoURL: conversation.photoURL || undefined
            });
          } else {
            const participants = conversation.participants || [];
            const otherParticipantId = participants.find(
              participantId => participantId !== user?.uid
            );
            
            if (otherParticipantId) {
              try {
                const participantInfo = await getUserProfile(otherParticipantId);
                setChatInfo({
                  id: conversationSnap.id, // Fix: Add id
                  title: participantInfo?.displayName || participantInfo?.email || 'Chat',
                  isGroup: false,
                  participants,
                  photoURL: participantInfo?.photoURL || undefined
                });
              } catch (error) {
                console.error('Error getting participant info:', error);
                setChatInfo({
                  id: conversationSnap.id, // Fix: Add id
                  title: 'Chat privado',
                  isGroup: false,
                  participants,
                  photoURL: undefined
                });
              }
            } else {
              setChatInfo({
                id: conversationSnap.id, // Fix: Add id
                title: 'Chat privado',
                isGroup: false,
                participants,
                photoURL: undefined
              });
            }
          }
        } else {
          setChatInfo({
            id: id?.toString() || '', // Fix: Ensure id is provided
            title: 'Conversación no encontrada',
            isGroup: false,
            participants: [],
            photoURL: undefined
          });
        }
      } catch (error) {
        console.error('Error fetching chat info:', error);
        setChatInfo({
          id: id?.toString() || '', // Fix: Ensure id is provided
          title: 'Conversación no encontrada',
          isGroup: false,
          participants: [],
          photoURL: undefined
        });
      }
    };

    if (id) {
      fetchChatInfo();
      subscribeToMessages();
    }

    return () => {
      // Limpiar suscripciones al desmontar
      if (messageUnsubscribeRef.current) {
        messageUnsubscribeRef.current();
        messageUnsubscribeRef.current = undefined;
      }
    };
  }, [id, user?.uid]);

  // Simular el efecto de escritura
  useEffect(() => {
    let timeout: NodeJS.Timeout;
    if (typing) {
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
    
    return () => clearTimeout(timeout);
  }, [typing]);

  // Suscribirse a mensajes en tiempo real
  const subscribeToMessages = () => {
    try {
      if (!id) {
        console.error("No conversation ID provided");
        return;
      }

      const conversationId = id.toString();
      console.log(`Subscribing to messages for conversation: ${conversationId}`);
      
      const messagesRef = collection(db, 'messages');
      const messagesQuery = query(
        messagesRef, 
        where('conversationId', '==', conversationId), 
        orderBy('createdAt', 'desc')
      );
      
      // Cleanup any existing subscription first
      if (messageUnsubscribeRef.current) {
        messageUnsubscribeRef.current();
        messageUnsubscribeRef.current = undefined;
      }
      
      messageUnsubscribeRef.current = onSnapshot(messagesQuery, (querySnapshot) => {
        const messagesList = querySnapshot.docs.map(doc => {
          const data = doc.data();
          // Handle Firebase timestamps correctly
          const createdAt = data.createdAt?.toDate?.() || new Date();
          return {
            id: doc.id,
            text: data.text || '',
            senderId: data.senderId || '',
            senderName: data.senderName || '',
            createdAt,
            reactions: data.reactions || [],
            attachments: data.attachments || [],
            replyTo: data.replyTo || undefined,
            status: data.status || 'sent'
          } as Message;
        });
        
        console.log(`Received ${messagesList.length} messages`);
        setMessages(messagesList);
      }, (error) => {
        console.error("Error getting messages:", error);
        // Cargar mensajes de ejemplo si hay error
        setMessages([
          {
            id: '1', 
            text: '¡Hola! ¿Cómo estás?', 
            senderId: 'other-user', 
            senderName: 'Usuario',
            createdAt: new Date(Date.now() - 3600000)
          },
          {
            id: '2', 
            text: 'Muy bien, ¡gracias por preguntar! ¿Y tú?', 
            senderId: user?.uid || 'current-user',
            createdAt: new Date(Date.now() - 1800000) 
          }
        ]);
      });
    } catch (error) {
      console.error("Failed to subscribe to messages:", error);
    }
  };

  // Enviar un mensaje
  const handleSendMessage = async () => {
    if (!messageText.trim() && attachments.length === 0) return;
    const trimmedMessage = messageText.trim();
    setMessageText('');
    setSending(true);
    try {
      // Crear objeto de mensaje sin campos undefined
      const messageData: any = {
        conversationId: id?.toString() || '',
        text: trimmedMessage,
        senderId: user?.uid,
        senderName: user?.displayName || user?.email?.split('@')[0] || 'Yo',
        createdAt: serverTimestamp()
      };
      
      // Solo añadir replyTo si existe
      if (replyingTo) {
        messageData.replyTo = replyingTo;
      }
      
      // Solo añadir attachments si hay alguno
      if (attachments.length > 0) {
        messageData.attachments = attachments;
      }
      
      // Agregar mensaje a Firestore
      const messagesRef = collection(db, 'messages');
      await addDoc(messagesRef, messageData);
      
      // Actualizar también la conversación para marcarla como actualizada
      try {
        const conversationRef = doc(db, 'conversations', id?.toString() || '');
        await updateDoc(conversationRef, {
          updatedAt: serverTimestamp(),
          lastMessage: {
            text: trimmedMessage,
            timestamp: serverTimestamp(),
            senderId: user?.uid
          }
        });
      } catch (updateError) {
        console.log("Error updating conversation timestamp:", updateError);
        // Continuamos aunque falle la actualización de la conversación
      }
      
      // Limpiar estados
      setAttachments([]);
      setReplyingTo(null);
      setSending(false);
      
      // Simular otro usuario escribiendo después de enviar mensaje
      setTimeout(() => {
        setTyping(Math.random() > 0.3); // 70% de probabilidad de que escriba
      }, 1000);
    } catch (error) {
      console.error("Error sending message:", error);
      Alert.alert("Error", "No se pudo enviar el mensaje");
      setSending(false);
    }
  };

  const handleReaction = async (messageId: string, reaction: string) => {
    try {
      // En una app real, esto agregaría la reacción a Firestore
      // Por ahora, actualizamos el estado local
      setMessages(prev => 
        prev.map(msg => 
          msg.id === messageId 
            ? {
                ...msg,
                reactions: [...(msg.reactions || []), {
                  userId: user?.uid || 'current-user',
                  type: reaction,
                  timestamp: new Date()
                }]
              }
            : msg
        )
      );
    } catch (error) {
      console.error("Error adding reaction:", error);
    } finally {
      setShowReactions(false);
    }
  };

  // Manejar pulsación larga en mensaje
  const handleMessageLongPress = (message: Message) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setReactingToMessageId(message.id);
    setShowReactions(true);
  };

  // Manejar respuesta a mensaje
  const handleReplyToMessage = (message: Message) => {
    setReplyingTo(message.id);
    inputRef.current?.focus();
    setShowReactions(false);
  };

  // Formatear fecha del mensaje
  const formatMessageTime = (date: Date) => {
    if (!date) return '';
    const now = new Date();
    const messageDate = new Date(date);
    // Hoy: mostrar hora
    if (now.toDateString() === messageDate.toDateString()) {
      return messageDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    
    // Dentro de 7 días: mostrar día de la semana
    const diffTime = Math.abs(now.getTime() - messageDate.getTime()); // Fix: Cast to number
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays <= 7) {
      return messageDate.toLocaleDateString([], { weekday: 'short' }) + ' ' + 
             messageDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    // Más antiguo: mostrar fecha completa
    return messageDate.toLocaleDateString([], { 
      month: 'short', 
      day: 'numeric' 
    });
  };

  // Renderizar un mensaje individual
  const renderMessageItem = ({ item, index }: { item: Message, index: number }) => {
    const isCurrentUser = item.senderId === user?.uid;
    const showAvatar = !isCurrentUser && (index === 0 || messages[index - 1]?.senderId !== item.senderId);
    // Determinar si mostrar encabezado de fecha
    const showDateHeader = index === messages.length - 1 || 
                          new Date(item.createdAt).toDateString() !== 
                          new Date(messages[index + 1]?.createdAt).toDateString();
    // Contar reacciones por tipo
    const reactionCounts: Record<string, number> = {};
    if (item.reactions) {
      item.reactions.forEach(reaction => {
        reactionCounts[reaction.type] = (reactionCounts[reaction.type] || 0) + 1;
      });
    }
    // Buscar mensaje de respuesta
    const repliedMessage = item.replyTo 
      ? messages.find(m => m.id === item.replyTo) 
      : null;

    // Fix: Ensure hasReactions is a boolean
    const hasReactions = !!(item.reactions && item.reactions.length > 0);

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
        
        <View style={[
          styles.messageRow,
          isCurrentUser ? styles.currentUserRow : styles.otherUserRow
        ]}>
          {!isCurrentUser && showAvatar ? (
            <View style={styles.avatarContainer}>
              {chatInfo.photoURL ? (
                <Image source={{ uri: chatInfo.photoURL }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <ThemedText style={styles.avatarText}>
                    {(chatInfo.title || '?')[0].toUpperCase()}
                  </ThemedText>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.avatarSpace} />
          )}
          
          <View>
            {/* Mensaje de respuesta si existe */}
            {repliedMessage && (
              <View style={[
                styles.replyPreview,
                isCurrentUser ? styles.replyPreviewSent : styles.replyPreviewReceived
              ]}>
                <View style={styles.replyLine} />
                <ThemedText style={styles.replyText} numberOfLines={1}>
                  {repliedMessage.text}
                </ThemedText>
              </View>
            )}

            {/* Burbuja del mensaje */}
            <MessageBubble 
              message={item}
              isCurrentUser={isCurrentUser}
              onLongPress={() => handleMessageLongPress(item)}
              hasReactions={hasReactions}
            >
              {!isCurrentUser && chatInfo.isGroup && (
                <ThemedText style={styles.messageSender}>
                  {item.senderName || 'Usuario'}
                </ThemedText>
              )}
              
              {item.text && (
                <ThemedText style={styles.messageText}>{item.text}</ThemedText>
              )}

              {/* Renderizar adjuntos si hay */}
              {item.attachments?.map((attachment, i) => (
                <View key={`${item.id}-att-${i}`} style={styles.attachment}>
                  {attachment.type === 'image' ? (
                    <Image 
                      source={{ uri: attachment.uri || undefined }} 
                      style={styles.attachmentImage}
                      resizeMode="cover"
                    />
                  ) : attachment.type === 'document' ? (
                    <View style={styles.documentItem}>
                      <FontAwesome name="file-o" size={24} color="#4285F4" />
                      <ThemedText style={styles.documentName} numberOfLines={1}>
                        {attachment.name}
                      </ThemedText>
                    </View>
                  ) : null}
                </View>
              ))}

              {/* Footer de mensaje con hora y estado */}
              <View style={styles.messageFooter}>
                <ThemedText style={styles.messageTime}>
                  {formatMessageTime(item.createdAt)}
                </ThemedText>
                
                {isCurrentUser && (
                  <View style={styles.messageStatus}>
                    <FontAwesome 
                      name="check-circle" 
                      size={12} 
                      color="#4CAF50"
                      style={styles.checkIcon} 
                    />
                  </View>
                )}
              </View>
            </MessageBubble>

            {/* Reacciones al mensaje */}
            {item.reactions && item.reactions.length > 0 && (
              <View style={[
                styles.reactionsContainer,
                isCurrentUser ? styles.reactionsRight : styles.reactionsLeft
              ]}>
                {Object.entries(reactionCounts).map(([reaction, count]) => (
                  <View key={reaction} style={styles.reaction}>
                    <RNText style={styles.reactionEmoji}>{reaction}</RNText>
                    {count > 1 && (
                      <RNText style={styles.reactionCount}>{count}</RNText>
                    )}
                  </View>
                ))}
              </View>
            )}

            {/* Acciones del mensaje (responder, eliminar, etc) */}
            {selectedMessageActions === item.id && (
              <View style={[
                styles.messageActions,
                isCurrentUser ? { right: 0 } : { left: 0 }
              ]}>
                <TouchableOpacity 
                  style={styles.messageAction} 
                  onPress={() => {
                    handleReplyToMessage(item);
                    setSelectedMessageActions(null); // Changed from undefined to null
                }}>
                  <FontAwesome name="reply" size={18} color="#007BFF" />
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={styles.messageAction}
                  onPress={() => setSelectedMessageActions(null)} // Changed from undefined to null
                >
                  <FontAwesome name="share" size={18} color="#007BFF" />
                </TouchableOpacity>
                
                {isCurrentUser && (
                  <TouchableOpacity 
                    style={styles.messageAction}
                    onPress={() => setSelectedMessageActions(null)} // Changed from undefined to null
                  >
                    <FontAwesome name="trash" size={18} color="#FF3B30" />
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        </View>
      </>
    );
  };

  // Renderizar la vista previa del mensaje de respuesta
  const renderReplyingPreview = () => {
    if (!replyingTo) return null;
    const repliedMessage = messages.find(m => m.id === replyingTo);
    if (!repliedMessage) return null;

    return (
      <ThemedView style={styles.replyingContainer}>
        <View style={styles.replyingPreview}>
          <View style={styles.replyingLine} />
          <View style={styles.replyingContent}>
            <ThemedText style={styles.replyingName}>
              {repliedMessage.senderId === user?.uid 
                ? 'Tu mensaje' 
                : repliedMessage.senderName || 'Usuario'
              }
            </ThemedText>
            <ThemedText 
              style={styles.replyingText} 
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {repliedMessage.text}
            </ThemedText>
          </View>
        </View>
        <TouchableOpacity 
          style={styles.cancelReplyButton} 
          onPress={() => setReplyingTo(null)} // Changed from undefined to null
          hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
        >
          <FontAwesome name="times" size={16} color="#999" />
        </TouchableOpacity>
      </ThemedView>
    );
  };

  // Renderizar la cabecera personalizada del chat mejorada
  const renderHeader = () => {
    return {
      headerTitle: () => (
        <TouchableOpacity 
          style={styles.headerBanner}
          onPress={() => router.push({
            pathname: '/chat-info',
            params: { id }
          })}
          activeOpacity={0.7}
        >
          <View style={styles.headerContent}>
            {/* Avatar del contacto/grupo */}
            <View style={styles.avatarContainer}>
              {chatInfo.photoURL ? (
                <Image source={{ uri: chatInfo.photoURL }} style={styles.headerAvatar} />
              ) : (
                <View style={styles.headerAvatarPlaceholder}>
                  <ThemedText style={styles.headerAvatarText}>
                    {(chatInfo.title || '?')[0].toUpperCase()}
                  </ThemedText>
                </View>
              )}
              {/* Indicador de estado online (solo para chats privados) */}
              {!chatInfo.isGroup && (
                <View style={styles.onlineIndicator} />
              )}
            </View>
            
            {/* Información del contacto/grupo */}
            <View style={styles.headerTextContainer}>
              <ThemedText style={styles.headerTitleText} numberOfLines={1}>
                {chatInfo.title}
              </ThemedText>
              <ThemedText style={styles.headerSubtitle} numberOfLines={1}>
                {chatInfo.isGroup 
                  ? `${chatInfo.participants.length} participantes`
                  : typing 
                    ? 'escribiendo...'
                    : 'visto hace poco'
                }
              </ThemedText>
            </View>
          </View>
        </TouchableOpacity>
      ),
      headerRight: () => (
        <View style={styles.headerActions}>
          <TouchableOpacity 
            style={styles.headerActionButton}
            onPress={() => Alert.alert("Videollamada", "Función no disponible en esta versión")}
          >
            <FontAwesome name="video-camera" size={22} color="#007BFF" />
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.headerActionButton}
            onPress={() => Alert.alert("Llamada", "Función no disponible en esta versión")}
          >
            <FontAwesome name="phone" size={22} color="#007BFF" />
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.headerActionButton}
            onPress={() => router.push({
              pathname: '/chat-info',
              params: { id }
            })}
          >
            <FontAwesome name="ellipsis-v" size={22} color="#007BFF" />
          </TouchableOpacity>
        </View>
      ),
      headerStyle: {
        elevation: 2,
        shadowOpacity: 0.1,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        borderBottomWidth: 0,
        backgroundColor: '#FFFFFF',
        height: 70,
      },
      headerTitleAlign: 'left' as const,
      headerBackTitleVisible: false,
    };
  };

  return (
    <>
      <Stack.Screen options={renderHeader()} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
      >
        <TouchableWithoutFeedback onPress={() => {
          if (showEmojis) {
            setShowEmojis(false);
          }
        }}>
          <ThemedView style={styles.chatContainer}>
            {/* Lista de mensajes */}
            <FlatList
              ref={flatListRef}
              data={messages}
              renderItem={renderMessageItem}
              keyExtractor={item => item.id}
              contentContainerStyle={styles.messagesList}
              inverted
              showsVerticalScrollIndicator={false}
              onScrollBeginDrag={() => {
                // Close emoji panel when user starts scrolling
                if (showEmojis) {
                  setShowEmojis(false);
                }
              }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    // En una app real, cargaría mensajes más antiguos
                    setRefreshing(true);
                    setTimeout(() => setRefreshing(false), 1000);
                  }}
                  colors={['#007BFF']}
                />
              }
              ListFooterComponent={typing ? renderTypingIndicator : null}
            />
            
            {/* Área de entrada de mensaje */}
            <ThemedView style={styles.inputArea}>
            {renderReplyingPreview()}
            
            <ThemedView style={styles.inputContainer}>
              <TouchableOpacity 
                style={[
                  styles.inputButton, 
                  showEmojis && styles.activeEmojiButton
                ]}
                onPress={() => {
                  if (showEmojis) {
                    // If emoji panel is open, close it and focus input
                    setShowEmojis(false);
                    inputRef.current?.focus();
                  } else {
                    // If emoji panel is closed, dismiss keyboard and open emoji panel
                    Keyboard.dismiss();
                    setTimeout(() => setShowEmojis(true), 100);
                  }
                }}
              >
                <FontAwesome name="smile-o" size={24} color="#666" />
              </TouchableOpacity>
              
              <TextInput
                ref={inputRef}
                style={styles.input}
                value={messageText}
                onChangeText={(text) => {
                  setMessageText(text);
                  // Auto-hide emoji panel when user starts typing
                  if (showEmojis && text.length > messageText.length) {
                    setShowEmojis(false);
                  }
                }}
                placeholder="Escribe un mensaje..."
                multiline
                maxLength={1000}
                placeholderTextColor="#999"
                returnKeyType="send"
                onSubmitEditing={handleSendMessage}
                blurOnSubmit={false}
                onFocus={() => {
                  // Hide emoji panel when input is focused
                  if (showEmojis) {
                    setShowEmojis(false);
                  }
                }}
              />
              
              <TouchableOpacity 
                style={styles.inputButton}
                onPress={() => setShowAttachmentOptions(true)}
              >
                <FontAwesome name="paperclip" size={22} color="#666" />
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[
                  styles.sendButton,
                  !messageText.trim() && { backgroundColor: '#A4D0FF' }
                ]}
                disabled={!messageText.trim() && attachments.length === 0}
                onPress={handleSendMessage}
              >
                <FontAwesome 
                  name={messageText.trim() ? "paper-plane" : "microphone"} 
                  size={18} 
                  color="#FFFFFF" 
                />
              </TouchableOpacity>
            </ThemedView>
          </ThemedView>
          
          {/* Panel de emojis */}
          {showEmojis && (
            <ThemedView style={styles.emojiPanel}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {['😊', '😂', '❤️', '👍', '🔥', '😍', '🤔', '👏', '🎉', '🙏'].map(emoji => (
                  <TouchableOpacity 
                    key={emoji} 
                    style={styles.emojiButton}
                    onPress={() => {
                      setMessageText(prev => prev + emoji);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }}
                  >
                    <ThemedText style={styles.emoji}>{emoji}</ThemedText>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </ThemedView>
          )}
          </ThemedView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
      
      {/* Panel de reacciones */}
      <ReactionPanel 
        visible={showReactions}
        onSelect={(reaction: string) => {
          handleReaction(reactingToMessageId!, reaction);
          setShowReactions(false);
        }}
        onClose={() => setShowReactions(false)}
      />
      
      {/* Panel de opciones de adjuntos */}
      <BottomSheet 
        visible={showAttachmentOptions} 
        onClose={() => setShowAttachmentOptions(false)}
      >
        <ThemedView style={styles.attachmentsContainer}>
          <ThemedText style={styles.attachmentTitle}>
            Adjuntar contenido
          </ThemedText>
          <ThemedView style={styles.attachmentOptions}>
            <TouchableOpacity style={styles.attachmentOption}>
              <View style={[styles.attachmentIcon, { backgroundColor: '#4CAF50' }]}>
                <FontAwesome name="image" size={24} color="#FFFFFF" />
              </View>
              <ThemedText style={styles.attachmentLabel}>Imagen</ThemedText>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachmentOption}>
              <View style={[styles.attachmentIcon, { backgroundColor: '#2196F3' }]}>
                <FontAwesome name="camera" size={24} color="#FFFFFF" />
              </View>
              <ThemedText style={styles.attachmentLabel}>Cámara</ThemedText>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachmentOption}>
              <View style={[styles.attachmentIcon, { backgroundColor: '#FF9800' }]}>
                <FontAwesome name="file-o" size={24} color="#FFFFFF" />
              </View>
              <ThemedText style={styles.attachmentLabel}>Archivo</ThemedText>
            </TouchableOpacity>
          </ThemedView>
          <ThemedView style={styles.attachmentOptions}>
            <TouchableOpacity style={styles.attachmentOption}>
              <View style={[styles.attachmentIcon, { backgroundColor: '#E91E63' }]}>
                <FontAwesome name="map-marker" size={24} color="#FFFFFF" />
              </View>
              <ThemedText style={styles.attachmentLabel}>Ubicación</ThemedText>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachmentOption}>
              <View style={[styles.attachmentIcon, { backgroundColor: '#9C27B0' }]}>
                <FontAwesome name="id-card-o" size={24} color="#FFFFFF" />
              </View>
              <ThemedText style={styles.attachmentLabel}>Contacto</ThemedText>
            </TouchableOpacity>
            <TouchableOpacity style={styles.attachmentOption}>
              <View style={[styles.attachmentIcon, { backgroundColor: '#607D8B' }]}>
                <FontAwesome name="sticky-note-o" size={24} color="#FFFFFF" />
              </View>
              <ThemedText style={styles.attachmentLabel}>Nota</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        </ThemedView>
      </BottomSheet>
    </>
  );
}

// Componente para indicador de escritura
const renderTypingIndicator = () => (
  <ThemedView style={styles.typingContainer}>
    <ThemedView style={styles.typingBubble}>
      <View style={styles.typingDots}>
        <Animated.View style={[styles.typingDot, { opacity: useRef(new Animated.Value(0.3)).current }]} />
        <Animated.View style={[styles.typingDot, { opacity: useRef(new Animated.Value(0.5)).current }]} />
        <Animated.View style={[styles.typingDot, { opacity: useRef(new Animated.Value(0.7)).current }]} />
      </View>
    </ThemedView>
  </ThemedView>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  chatContainer: {
    flex: 1,
    backgroundColor: '#F2F7FB',
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  dateHeaderContainer: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  dateHeader: {
    fontSize: 12,
    color: '#666',
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  messageRow: {
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  currentUserRow: {
    justifyContent: 'flex-end',
  },
  otherUserRow: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    borderRadius: 18,
    padding: 12,
    maxWidth: SCREEN_WIDTH * 0.75,
    minWidth: 80,
  },
  sentBubble: {
    backgroundColor: '#DCF8C6',
    borderBottomRightRadius: 5,
  },
  receivedBubble: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 5,
  },
  messageWithReaction: {
    marginBottom: 18,
  },
  messageSender: {
    fontSize: 13,
    fontWeight: '500',
    color: '#2979FF',
    marginBottom: 3,
  },
  messageText: {
    fontSize: 16,
    lineHeight: 22,
  },
  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: 4,
  },
  messageTime: {
    fontSize: 11,
    color: 'rgba(0, 0, 0, 0.5)',
  },
  messageStatus: {
    marginLeft: 4,
  },
  checkIcon: {
    marginLeft: 2,
  },
  avatarContainer: {
    marginRight: 8,
  },
  avatarSpace: {
    width: 32,
    height: 32,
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
  typingContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  typingBubble: {
    backgroundColor: 'white',
    borderRadius: 18,
    padding: 12,
    alignSelf: 'flex-start',
    maxWidth: 80,
  },
  typingDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 20,
  },
  typingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#666',
    marginHorizontal: 2,
  },
  inputArea: {
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 25 : 8,
    backgroundColor: '#FFFFFF',
    minHeight: 60,
    maxHeight: 120,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingBottom: 8,
    minHeight: 50,
  },
  inputButton: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  activeEmojiButton: {
    backgroundColor: '#E3F2FD',
    borderRadius: 8,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    backgroundColor: '#F0F0F0',
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginHorizontal: 8,
    fontSize: 16,
    maxHeight: 100,
    minHeight: 40,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  replyingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F7FF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#007BFF',
  },
  replyingPreview: {
    flexDirection: 'row',
    flex: 1,
  },
  replyingLine: {
    width: 3,
    backgroundColor: '#007BFF',
    borderRadius: 2,
    marginRight: 8,
  },
  replyingContent: {
    flex: 1,
  },
  replyingName: {
    fontWeight: '600',
    fontSize: 12,
    marginBottom: 2,
  },
  replyingText: {
    fontSize: 14,
    color: '#666',
  },
  cancelReplyButton: {
    padding: 8,
  },
  replyPreview: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 10,
    padding: 8,
    marginBottom: 4,
    maxWidth: SCREEN_WIDTH * 0.6,
  },
  replyPreviewSent: {
    alignSelf: 'flex-end',
  },
  replyPreviewReceived: {
    alignSelf: 'flex-start',
  },
  replyLine: {
    width: 3,
    backgroundColor: '#007BFF',
    marginRight: 8,
    borderRadius: 2,
  },
  replyText: {
    fontSize: 12,
    color: '#666',
    flex: 1,
  },
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitleContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: 10,
  },
  headerAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerAvatarText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 16,
  },
  headerTextContainer: {
    maxWidth: 180,
  },
  headerTitleText: {
    fontSize: 16,
    fontWeight: '600',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#4CAF50',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerButton: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  emojiPanel: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#F8F8F8',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    maxHeight: 60,
  },
  emojiButton: {
    marginHorizontal: 6,
    padding: 8,
  },
  emoji: {
    fontSize: 22,
  },
  attachment: {
    marginTop: 8,
    marginBottom: 4,
  },
  attachmentImage: {
    width: 200,
    height: 150,
    borderRadius: 10,
  },
  documentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    padding: 10,
    borderRadius: 8,
  },
  documentName: {
    marginLeft: 8,
    fontSize: 14,
    flex: 1,
  },
  bottomSheetOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheetContainer: {
    backgroundColor: '#ffffff', // Fix: Use hex color instead of variable
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 10,
  },
  attachmentsContainer: {
    padding: 20,
  },
  attachmentTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 20,
    textAlign: 'center',
  },
  attachmentOptions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  attachmentOption: {
    alignItems: 'center',
    width: '33%',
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
    color: 'white',
  },
  reactionsContainer: {
    position: 'absolute',
    bottom: -12,
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 20,
    paddingHorizontal: 4,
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
    fontSize: 10,
    marginLeft: 2,
    color: '#666',
  },
  reactionPanelOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  reactionPanel: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 30,
    padding: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  reactionButton: {
    width: 45,
    height: 45,
    justifyContent: 'center',
    alignItems: 'center',
    margin: 3,
  },
  messageActions: {
    position: 'absolute',
    bottom: 40,
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 4,
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  messageAction: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Enhanced header banner styles
  headerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    minWidth: 250,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#4CAF50',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerActionButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'transparent',
  },
});
