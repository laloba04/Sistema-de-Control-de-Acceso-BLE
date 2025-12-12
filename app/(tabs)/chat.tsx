import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  StyleSheet, 
  View, 
  FlatList, 
  TouchableOpacity, 
  TextInput, 
  Image, 
  RefreshControl,
  ActivityIndicator,
  Animated,
  Dimensions,
  StatusBar,
  SectionList,
  LayoutAnimation,
  Platform,
  UIManager,
  ScrollView
} from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { getUserConversations, getUserProfile, subscribeToConversations } from '../../firebase/firestore';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import * as Haptics from 'expo-haptics';
import { useChat } from '@/context/ChatContext';

// Create an animated version of SectionList for native scrolling events
const AnimatedSectionList = Animated.createAnimatedComponent<
  React.ComponentType<SectionList['props']>
>(SectionList);

// Habilitar LayoutAnimation para Android
if (Platform.OS === 'android') {
  if (UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}

// Define User interface for proper typing
interface User {
  uid: string;
  email: string | null;
  displayName?: string | null;
  [key: string]: any;
}

// Add type definitions for conversation data
interface Conversation {
  id: string;
  participants: string[];
  title?: string;
  lastMessage?: {
    text: string;
    sender: string;
    timestamp: any;
    senderId?: string; // Making senderId optional to match with server data
  };
  unreadCount?: number;
  updatedAt?: any;
  createdAt?: any;
  isGroup?: boolean;
  isGroupChat?: boolean;
  photoURL?: string;
  pinned?: boolean;
  muted?: boolean;
  name?: string;
  archived?: boolean;
  readBy?: string[];
  // Add new fields for online status display
  onlineParticipants?: string[];
  lastSeen?: Date | string;
  participantsInfo?: { [key: string]: User };
  [key: string]: any;
}

// Categories for conversation filtering
type CategoryType = 'all' | 'unread' | 'groups' | 'favorites' | 'archived';

// Definir secciones para la lista
interface ConversationSection {
  title: string;
  data: Conversation[];
}

export default function ChatScreen() {
  const { user } = useAuth() as { user: User | null };
  const { conversations: contextConversations, loading: contextLoading, loadingError, forceRefreshConversations } = useChat();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryType>('all');
  const [showCategories, setShowCategories] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [sectionedConversations, setSectionedConversations] = useState<ConversationSection[]>([]);
  const [archivedChats, setArchivedChats] = useState<Conversation[]>([]);
  // Update the type to properly handle Swipeable refs with close method
  const swipeableRefs = useRef<{ [key: string]: { current: any; close: () => void } }>({});
  const scrollY = useRef(new Animated.Value(0)).current;
  const searchBarOpacity = useRef(new Animated.Value(1)).current;
  const router = useRouter();
  const [showArchived, setShowArchived] = useState(false);
  const [unsubscribeListener, setUnsubscribeListener] = useState<() => void>(() => {});

  // Animation for header - modified to work with native driver
  const headerHeight = scrollY.interpolate({
    inputRange: [0, 100],
    outputRange: [1, 0.6], // Use a scale transform instead of height
    extrapolate: 'clamp'
  });

  // Organizar conversaciones en secciones
  const organizeSections = (convs: Conversation[]) => {
    // Primero, verificar si hay conversaciones válidas
    if (!Array.isArray(convs) || convs.length === 0) {
      console.log("No hay conversaciones para organizar");
      setSectionedConversations([]);
      return;
    }

    // Log para debugging
    console.log(`organizeSections: Procesando ${convs.length} conversaciones`);
    
    // Validar que cada conversación tenga un ID
    const validConversations = convs.filter(conv => conv && conv.id);
    
    if (validConversations.length === 0) {
      console.log("No hay conversaciones válidas después de filtrar");
      setSectionedConversations([]);
      return;
    }
    
    // Log para debugging
    console.log(`De ${convs.length} conversaciones, ${validConversations.length} son válidas`);
    
    const sections: ConversationSection[] = [];
    
    // Sección de fijados
    const pinned = validConversations.filter(conv => conv.pinned);
    if (pinned.length > 0) {
      sections.push({
        title: 'Fijados',
        data: pinned
      });
    }
    
    // Sección de no leídos
    const unread = validConversations.filter(conv => (conv.unreadCount || 0) > 0 && !conv.pinned);
    if (unread.length > 0) {
      sections.push({
        title: 'No leídos',
        data: unread
      });
    }
    
    // Normalizar las fechas de las conversaciones
    const normalizedConvs = validConversations.map(conv => {
      // Intentar determinar la fecha más reciente de actividad
      let activityDate = null;
      
      // Usar lastMessage.timestamp si está disponible
      if (conv.lastMessage && conv.lastMessage.timestamp) {
        activityDate = typeof conv.lastMessage.timestamp === 'string' 
          ? new Date(conv.lastMessage.timestamp) 
          : (conv.lastMessage.timestamp as any)._seconds 
            ? new Date((conv.lastMessage.timestamp as any)._seconds * 1000)
            : null;
      }
      
      // Si no hay lastMessage.timestamp, usar updatedAt
      if (!activityDate && conv.updatedAt) {
        activityDate = typeof conv.updatedAt === 'string' 
          ? new Date(conv.updatedAt) 
          : (conv.updatedAt as any)._seconds 
            ? new Date((conv.updatedAt as any)._seconds * 1000)
            : null;
      }
      
      // Si no hay updatedAt, usar createdAt
      if (!activityDate && conv.createdAt) {
        activityDate = typeof conv.createdAt === 'string' 
          ? new Date(conv.createdAt) 
          : (conv.createdAt as any)._seconds 
            ? new Date((conv.createdAt as any)._seconds * 1000)
            : null;
      }
      
      // Si no se pudo determinar la fecha, usar la fecha actual
      if (!activityDate) {
        activityDate = new Date();
        console.log(`Conversación ${conv.id} sin fecha, usando fecha actual`);
      }
      
      return {
        ...conv,
        activityDate
      };
    });
    
    // Obtener la fecha actual sin hora
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Sección de recientes
    const todayChats = normalizedConvs.filter(conv => {
      if (conv.pinned) return false; // Ya están en la sección de fijados
      if ((conv.unreadCount || 0) > 0) return false; // Ya están en la sección de no leídos
      return conv.activityDate && conv.activityDate >= today;
    });
    
    if (todayChats.length > 0) {
      sections.push({
        title: 'Hoy',
        data: todayChats
      });
    }
    
    // Sección de más antiguos
    const olderChats = normalizedConvs.filter(conv => {
      if (conv.pinned) return false;
      if ((conv.unreadCount || 0) > 0) return false;
      return conv.activityDate && conv.activityDate < today;
    });
    
    if (olderChats.length > 0) {
      sections.push({
        title: 'Anteriores',
        data: olderChats
      });
    }
    
    // Si después de filtrar todas las categorías no hay secciones pero hay conversaciones,
    // añadir todas las conversaciones a una sección "Conversaciones"
    if (sections.length === 0 && validConversations.length > 0) {
      sections.push({
        title: 'Conversaciones',
        data: validConversations
      });
    }
    
    console.log(`Organizadas ${sections.length} secciones con ${sections.reduce((acc, section) => acc + section.data.length, 0)} conversaciones`);
    setSectionedConversations(sections);
  };

  const loadConversations = async () => {
    if (!user?.uid) {
      setConversations([]);
      setSectionedConversations([]);
      setLoading(false);
      return;
    }
    
    try {
      setLoading(true);
      console.log("Cargando conversaciones para:", user.uid);
      
      // Usar las conversaciones del contexto si están disponibles
      if (contextConversations && contextConversations.length > 0) {
        console.log("Usando conversaciones del contexto:", contextConversations.length);
        processConversations(contextConversations);
      } else {
        // Si no hay conversaciones en el contexto, intentar con una suscripción directa
        console.log("Obteniendo conversaciones directamente de Firestore");
        
        // Cancelar suscripción anterior si existe
        if (unsubscribeListener) {
          unsubscribeListener();
        }
        
        const unsubscribe = subscribeToConversations(user.uid, (userConversations: Conversation[]) => {
          console.log("Conversaciones recibidas de Firestore:", userConversations.length);
          // Process the conversations and convert them to our local format
          processConversations(userConversations);
          setLoading(false);
        });
        
        setUnsubscribeListener(() => unsubscribe);
      }
    } catch (error) {
      console.error('Error loading conversations:', error);
      setLoading(false);
    }
  };

  // Modificando la función processConversations para mejorar el manejo de datos
  const processConversations = async (userConversations: Conversation[]) => {
    if (!user?.uid) return;
    
    try {
      // Validar que los datos sean un array
      if (!Array.isArray(userConversations)) {
        console.error("processConversations: Datos recibidos no son un array válido", userConversations);
        setLoading(false); // Ensure loading is set to false even if there's a problem
        return;
      }
      
      console.log(`processConversations: Procesando ${userConversations.length} conversaciones`);
      
      // Verificar conversaciones inválidas
      let validConversationsCount = 0;
      const processedConversations = await Promise.all(userConversations
        // Filtrar conversaciones inválidas antes de procesarlas
        .filter(conv => {
          // Verificar si la conversación es válida para mostrar
          const isValid = conv && conv.id && Array.isArray(conv.participants) &&
                         // Una conversación válida debe tener al menos 2 participantes o ser un grupo
                         (conv.participants.length >= 2 || conv.isGroup === true);
          
          if (!isValid) {
            console.warn(`Conversación inválida detectada:`, 
              conv?.id || 'sin ID', 
              `- Participantes: ${conv?.participants?.length || 0}`);
          }
          return isValid;
        })
        .map(async (conv) => {
          validConversationsCount++;
          // Cast to Conversation type for TypeScript
          const conversation = conv as Conversation;
          
          // Add online status randomly for demo (en producción esto usaría datos reales)
          const isOnline = Math.random() > 0.6;
          const lastSeenDate = new Date();
          // Adjustar fecha de última vez visto aleatoriamente para demo
          lastSeenDate.setMinutes(lastSeenDate.getMinutes() - Math.floor(Math.random() * 500));
          
          // Obtener información de los participantes para chats individuales
          let participantsInfo: { [key: string]: User } = {};
          if (!conversation.isGroup && Array.isArray(conversation.participants)) {
            // Obtener información solo del otro participante, no del usuario actual
            const otherParticipants = conversation.participants.filter((id: string) => id !== user.uid);
            
            for (const participantId of otherParticipants) {
              try {
                const profileData = await getUserProfile(participantId);
                if (profileData) {
                  participantsInfo[participantId] = profileData as User;
                }
              } catch (err) {
                console.error(`Error fetching profile for ${participantId}:`, err);
              }
            }
          }
          
          console.log(`Procesando conversación ${conversation.id} con ${conversation.participants?.length || 0} participantes`);
          
          return {
            ...conversation,
            onlineParticipants: isOnline ? [conversation.participants?.find((p: string) => p !== user.uid)] : [],
            lastSeen: lastSeenDate,
            pinned: conversation.pinned || false,
            muted: conversation.muted || false,
            archived: conversation.archived || false,
            participantsInfo,
            // Ensure these properties exist with fallback values
            updatedAt: conversation.updatedAt || conversation.createdAt || new Date(),
            title: conversation.title || '',
            lastMessage: conversation.lastMessage || null,
            unreadCount: conversation.unreadCount || 0
          } as Conversation;
        }));
      
      console.log(`De ${userConversations.length} conversaciones, ${validConversationsCount} son válidas`);
      
      // Filtrar nulls que pudieran haber ocurrido por datos inválidos
      const validConversations = processedConversations.filter(conv => conv !== null) as Conversation[];
      
      // Filtrar conversaciones archivadas
      const activeChats = validConversations.filter(chat => !chat.archived);
      const archived = validConversations.filter(chat => chat.archived);
      
      // Ordenar conversaciones activas: fijadas primero, luego por tiempo actualizado
      const sortedConversations = activeChats.sort((a: Conversation, b: Conversation) => {
        // Pinned conversations first
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        
        // Then by updatedAt
        const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        return dateB - dateA;
      });
      
      console.log(`Procesadas ${sortedConversations.length} conversaciones activas y ${archived.length} archivadas`);
      
      setConversations(sortedConversations);
      setArchivedChats(archived);
      
      // Luego organizar en secciones
      organizeSections(sortedConversations);
      
      // Make sure to set loading to false after processing is done
      setLoading(false);
    } catch (error) {
      console.error("Error processing conversations:", error);
      setLoading(false); // Ensure loading is set to false even if there's an error
    }
  };

  // Cleanup subscription when component unmounts
  useEffect(() => {
    return () => {
      if (unsubscribeListener) {
        unsubscribeListener();
      }
    };
  }, []);

  // Cargar conversaciones cuando cambie el usuario
  useEffect(() => {
    loadConversations();
  }, [user, contextConversations]);

  // Update local loading state when contextLoading changes
  useEffect(() => {
    setLoading(contextLoading);
  }, [contextLoading]);

  const handleRefresh = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRefreshing(true);
    await loadConversations();
    setTimeout(() => {
      setRefreshing(false);
    }, 1000);
  }, [user]);

  // Filter conversations based on search query and active category
  const filteredConversations = conversations.filter(conversation => {
    // First filter by search query
    const matchesSearch = (conversation.title || '').toLowerCase().includes(searchQuery.toLowerCase()) || 
                         (conversation.lastMessage?.text || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    // Then filter by category
    if (activeCategory === 'all') return matchesSearch;
    if (activeCategory === 'unread') return matchesSearch && (conversation.unreadCount || 0) > 0;
    if (activeCategory === 'groups') return matchesSearch && conversation.isGroup;
    if (activeCategory === 'favorites') return matchesSearch && conversation.pinned;
    if (activeCategory === 'archived') return conversation.archived && matchesSearch;
    
    return matchesSearch;
  });

  // Filtrar secciones basadas en categoría activa y búsqueda
  const getFilteredSections = () => {
    if (activeCategory === 'archived') {
      return [{
        title: 'Archivados',
        data: archivedChats.filter(chat => 
          (chat.title || '').toLowerCase().includes(searchQuery.toLowerCase()) || 
          (chat.lastMessage?.text || '').toLowerCase().includes(searchQuery.toLowerCase())
        )
      }];
    }
    
    if (searchQuery || activeCategory !== 'all') {
      return [{
        title: '',
        data: filteredConversations
      }];
    }
    
    return sectionedConversations;
  };

  const handleSelectConversation = (conversation: Conversation) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedConversation(conversation.id);
    
    // Create animation for selection effect
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    
    setTimeout(() => {
      setSelectedConversation(null);
      router.push({
        pathname: "/chat/[id]" as any,
        params: { id: conversation.id }
      });
    }, 100);
  };

  const handleStartNewChat = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/chat-new' as any);
  };

  const handlePinConversation = (conversation: Conversation) => {
    // Close swipeable
    if (swipeableRefs.current[conversation.id]) {
      swipeableRefs.current[conversation.id].close();
    }
    
    // Update conversation
    const updatedConversations = conversations.map(conv => 
      conv.id === conversation.id 
        ? { ...conv, pinned: !conv.pinned }
        : conv
    ).sort((a, b) => {
      // Keep pinned conversations at top
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      
      // Then by updatedAt
      const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
      const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
      return dateB - dateA;
    });
    
    setConversations(updatedConversations);
    organizeSections(updatedConversations);
    
    // Show feedback
    Haptics.notificationAsync(
      conversation.pinned 
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning
    );
  };

  const handleMuteConversation = (conversation: Conversation) => {
    // Close swipeable
    if (swipeableRefs.current[conversation.id]) {
      swipeableRefs.current[conversation.id].close();
    }
    
    // Update conversation
    const updatedConversations = conversations.map(conv => 
      conv.id === conversation.id 
        ? { ...conv, muted: !conv.muted }
        : conv
    );
    
    setConversations(updatedConversations);
    organizeSections(updatedConversations);
    
    // Show feedback
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleArchiveConversation = (conversation: Conversation) => {
    // Close swipeable
    if (swipeableRefs.current[conversation.id]) {
      swipeableRefs.current[conversation.id].close();
    }
    
    // Move to archived or unarchive
    if (conversation.archived) {
      // Unarchive - move from archived to active
      const updatedArchivedChats = archivedChats.filter(c => c.id !== conversation.id);
      const unarchived = {...conversation, archived: false};
      
      setArchivedChats(updatedArchivedChats);
      setConversations([...conversations, unarchived]);
      organizeSections([...conversations, unarchived]);
    } else {
      // Archive - move from active to archived
      const updatedConversations = conversations.filter(c => c.id !== conversation.id);
      const archived = {...conversation, archived: true};
      
      setConversations(updatedConversations);
      setArchivedChats([...archivedChats, archived]);
      organizeSections(updatedConversations);
    }
    
    // Show feedback
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const renderSwipeableActions = (conversation: Conversation) => {
    return (
      <View style={styles.swipeActionsContainer}>
        <TouchableOpacity 
          style={[styles.swipeAction, styles.pinAction]}
          onPress={() => handlePinConversation(conversation)}
        >
          <FontAwesome 
            name={conversation.pinned ? "bookmark" : "bookmark-o"} 
            size={20} 
            color="#fff" 
          />
          <ThemedText style={styles.swipeActionText}>
            {conversation.pinned ? 'Desfijar' : 'Fijar'}
          </ThemedText>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.swipeAction, styles.muteAction]}
          onPress={() => handleMuteConversation(conversation)}
        >
          <FontAwesome 
            name={conversation.muted ? "bell" : "bell-slash"} 
            size={20} 
            color="#fff" 
          />
          <ThemedText style={styles.swipeActionText}>
            {conversation.muted ? 'Activar' : 'Silenciar'}
          </ThemedText>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.swipeAction, conversation.archived ? styles.unarchiveAction : styles.archiveAction]}
          onPress={() => handleArchiveConversation(conversation)}
        >
          <FontAwesome name={conversation.archived ? "inbox" : "archive"} size={20} color="#fff" />
          <ThemedText style={styles.swipeActionText}>
            {conversation.archived ? 'Desarchivar' : 'Archivar'}
          </ThemedText>
        </TouchableOpacity>
      </View>
    );
  };

  const renderConversationItem = ({ item }: { item: Conversation }) => {
    // Obtener información sobre el último mensaje
    const lastMessage = item.lastMessage;
    const lastMessageTime = lastMessage?.timestamp 
      ? formatMessageDate(new Date(lastMessage.timestamp))
      : '';
    const isUnread = Boolean(item.unreadCount && item.unreadCount > 0);
    
    // Determinar el remitente del último mensaje
    const isOwnMessage = lastMessage?.senderId === user?.uid;
    const senderPrefix = isOwnMessage ? 'Tú: ' : '';
    
    // Check if any participant is online
    const hasOnlineParticipants = item.onlineParticipants && item.onlineParticipants.length > 0;
    
    // Format last seen time for offline participants
    const lastSeen = item.lastSeen 
      ? formatLastSeen(new Date(item.lastSeen)) 
      : '';
    
    // Generar un título dinámico para la conversación
    const getConversationTitle = () => {
      // Si ya tiene un título definido, usarlo
      if (item.title && item.title.trim()) return item.title;
      
      // Si es un chat individual, mostrar el nombre del otro participante
      if (!item.isGroup && item.participants && item.participants.length === 2) {
        // Encontrar el ID del otro participante (no el usuario actual)
        const otherParticipantId = item.participants.find(id => id !== user?.uid);
        
        // Si tenemos información de ese participante en la conversación
        if (otherParticipantId && item.participantsInfo && item.participantsInfo[otherParticipantId]) {
          const otherUser = item.participantsInfo[otherParticipantId];
          return otherUser.displayName || otherUser.email || 'Usuario';
        }
        
        // Si no tenemos info específica
        return 'Chat individual';
      }
      
      // Si es un grupo sin título
      if (item.isGroup) {
        return `Grupo (${item.participants?.length || 0} miembros)`;
      }
      
      // Fallback genérico
      return 'Chat';
    };
    
    return (
      <Swipeable
        ref={(ref) => {
          if (ref) {
            // Store both the ref and a close function
            swipeableRefs.current[item.id] = {
              current: ref,
              close: () => ref.close()
            };
          }
        }}
        renderRightActions={() => renderSwipeableActions(item)}
        friction={2}
        overshootRight={false}
      >
        <TouchableOpacity
          style={[
            styles.conversationItem, 
            isUnread ? styles.unreadItem : undefined,
            item.pinned ? styles.pinnedItem : undefined,
            selectedConversation === item.id ? styles.selectedItem : undefined,
            item.archived ? styles.archivedItem : undefined
          ]}
          onPress={() => handleSelectConversation(item)}
          onLongPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            handlePinConversation(item);
          }}
          delayLongPress={300}
          activeOpacity={0.7}
        >
          <View style={styles.avatarContainer}>
            {item.photoURL ? (
              <Image source={{ uri: item.photoURL }} style={styles.avatar} />
            ) : (
              <View style={[
                styles.avatarPlaceholder,
                item.isGroup ? styles.groupAvatarColor : styles.userAvatarColor
              ]}>
                <ThemedText style={styles.avatarText}>
                  {(getConversationTitle() || '?')[0].toUpperCase()}
                </ThemedText>
              </View>
            )}
            
            {hasOnlineParticipants && (
              <View style={styles.onlineIndicator} />
            )}
            
            {item.isGroup && (
              <View style={styles.groupIndicator}>
                <FontAwesome name="users" size={10} color="#fff" />
              </View>
            )}
            
            {item.muted && (
              <View style={styles.mutedIndicator}>
                <FontAwesome name="volume-off" size={10} color="#fff" />
              </View>
            )}
          </View>

          <ThemedView style={styles.conversationContent}>
            <View style={styles.conversationHeader}>
              <ThemedText 
                type="subtitle" 
                numberOfLines={1}
                style={[
                  isUnread ? styles.unreadText : undefined, 
                  item.pinned ? styles.pinnedText : undefined,
                  { flex: 1 }
                ]}
              >
                {getConversationTitle()}
                {item.pinned && (
                  <FontAwesome name="bookmark" size={12} color="#007BFF" style={styles.pinnedIcon} />
                )}
              </ThemedText>
              <ThemedText style={[
                styles.timeText,
                isUnread ? styles.unreadTimeText : undefined
              ]}>
                {lastMessageTime}
              </ThemedText>
            </View>
            
            {lastMessage ? (
              <View style={styles.messagePreviewContainer}>
                <ThemedText 
                  numberOfLines={1} 
                  style={[
                    styles.lastMessage, 
                    isUnread ? styles.unreadText : undefined,
                    item.muted ? styles.mutedText : undefined
                  ]}
                >
                  {senderPrefix}{lastMessage.text}
                </ThemedText>
                
                {isUnread ? (
                  <View style={styles.unreadBadge}>
                    <ThemedText style={styles.unreadCount}>
                      {item.unreadCount}
                    </ThemedText>
                  </View>
                ) : hasOnlineParticipants ? (
                  <ThemedText style={styles.onlineText}>en línea</ThemedText>
                ) : (
                  <ThemedText style={styles.lastSeenText}>{lastSeen}</ThemedText>
                )}
              </View>
            ) : (
              <ThemedText style={styles.noMessagesText}>Sin mensajes aún</ThemedText>
            )}
          </ThemedView>
        </TouchableOpacity>
      </Swipeable>
    );
  };

  // Función para formatear fechas de mensajes
  const formatMessageDate = (date: Date) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    
    // Si es hoy, mostrar solo la hora
    if (date >= today) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    
    // Si fue ayer, mostrar "Ayer"
    if (date >= yesterday && date < today) {
      return 'Ayer';
    }
    
    // Si fue esta semana, mostrar el día
    const daysDiff = Math.floor((today.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    if (daysDiff < 7) {
      const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      return days[date.getDay()];
    }
    
    // Si fue este año, mostrar día y mes
    return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
  };

  // Format last seen time
  const formatLastSeen = (date: Date) => {
    const now = new Date();
    const diffMinutes = Math.floor((now.getTime() - date.getTime()) / (1000 * 60));
    
    if (diffMinutes < 60) {
      return `${diffMinutes}m`;
    }
    
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) {
      return `${diffHours}h`;
    }
    
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
      return `${diffDays}d`;
    }
    
    return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
  };

  // Render category filter buttons
  const renderCategoryFilters = () => {
    if (!showCategories) return null;
    
    // Añadir categoría "Archivados"
    const categories: {id: CategoryType, name: string, icon: string}[] = [
      { id: 'all', name: 'Todos', icon: 'comments' },
      { id: 'unread', name: 'No leídos', icon: 'envelope' },
      { id: 'favorites', name: 'Favoritos', icon: 'star' },
      { id: 'groups', name: 'Grupos', icon: 'users' },
      { id: 'archived', name: 'Archivados', icon: 'archive' }
    ];
    
    return (
      <View style={styles.categoriesContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {categories.map((category) => {
            const isActive = activeCategory === category.id;
            return (
              <TouchableOpacity
                key={category.id}
                style={[styles.categoryButton, isActive && styles.activeCategoryButton]}
                onPress={() => {
                  setActiveCategory(category.id);
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
              >
                <FontAwesome 
                  name={category.icon as any} 
                  size={16} 
                  color={isActive ? '#fff' : '#007BFF'} 
                  style={styles.categoryIcon}
                />
                <ThemedText style={[
                  styles.categoryText,
                  isActive && styles.activeCategoryText
                ]}>
                  {category.name}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  // Renderizar encabezado de sección
  const renderSectionHeader = ({ section }: { section: any }) => {
    if (!section.title) return null;
    
    return (
      <ThemedText style={styles.sectionHeader}>
        {section.title}
      </ThemedText>
    );
  };

  // Create a type-safe render function to avoid conditional rendering of ListEmptyComponent
  const renderEmptyComponent = () => {
    if (shouldShowNoResults) {
      return (
        <View style={styles.noResultsContainer}>
          <FontAwesome name="search" size={50} color="#ccc" />
          <ThemedText style={styles.noResultsText}>
            No se encontraron resultados para "{searchQuery}"
          </ThemedText>
        </View>
      );
    }
    
    if (activeCategory === 'archived' && archivedChats.length === 0) {
      return (
        <View style={styles.noResultsContainer}>
          <FontAwesome name="archive" size={50} color="#ccc" />
          <ThemedText style={styles.noResultsText}>
            No tienes conversaciones archivadas
          </ThemedText>
        </View>
      );
    }
    
    return null;
  };

  // Create a collapsible search bar
  useEffect(() => {
    Animated.timing(searchBarOpacity, {
      toValue: searchFocused ? 1 : (scrollY as any)['_value'] > 50 ? 0 : 1,
      duration: 200,
      useNativeDriver: true
    }).start();
  }, [searchFocused, scrollY]);

  // Determine if we should show empty state or no results state
  const shouldShowEmptyState = conversations.length === 0 && !loading;
  const shouldShowNoResults = (filteredConversations.length === 0 && searchQuery.length > 0) || 
                             (activeCategory === 'archived' && archivedChats.length === 0);

  const filteredSections = getFilteredSections();

  return (
    <>
      <StatusBar barStyle="dark-content" />
      <ThemedView style={styles.container}>
        <Animated.View style={[
          styles.header,
          { 
            transform: [{ scaleY: headerHeight }],
          }
        ]}>
          <ThemedText 
            type="title" 
            style={styles.headerTitle}
          >
            Mensajes
          </ThemedText>
          
          <View style={styles.headerActions}>
            <TouchableOpacity 
              style={styles.filterButton} 
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setShowCategories(!showCategories);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              }}
            >
              <FontAwesome 
                  name="sliders" 
                  size={18} 
                  color={showCategories ? '#007BFF' : '#666'} 
                />
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.newChatButton} onPress={handleStartNewChat}>
              <FontAwesome name="pencil-square-o" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
        </Animated.View>
        
        <Animated.View style={[
          styles.searchContainer,
          {
            opacity: searchBarOpacity,
            transform: [{
              translateY: searchBarOpacity.interpolate({
                inputRange: [0, 1],
                outputRange: [-50, 0]
              })
            }]
          }
        ]}>
          <FontAwesome name="comment" size={16} color="#666" />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar conversaciones..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="always"
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
          />
        </Animated.View>
        
        {renderCategoryFilters()}
        
        {loading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007BFF" />
            <ThemedText style={styles.loadingText}>Cargando conversaciones...</ThemedText>
          </View>
        ) : loadingError ? (
          <ThemedView style={styles.errorContainer}>
            <FontAwesome name="exclamation-circle" size={60} color="#FF3B30" style={styles.errorIcon} />
            <ThemedText style={styles.errorText}>Error al cargar conversaciones</ThemedText>
            <ThemedText style={styles.errorSubtext}>{loadingError}</ThemedText>
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                forceRefreshConversations();
              }}
            >
              <FontAwesome name="refresh" size={16} color="#fff" style={styles.buttonIcon} />
              <ThemedText style={styles.retryButtonText}>Reintentar</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        ) : shouldShowEmptyState ? (
          <ThemedView style={styles.emptyContainer}>
            <FontAwesome name="comments" size={60} color="#ccc" style={styles.emptyIcon} />
            <ThemedText style={styles.emptyText}>No hay conversaciones</ThemedText>
            <ThemedText style={styles.emptySubtext}>
              Comienza a chatear con tus contactos
            </ThemedText>
            <TouchableOpacity
              style={[styles.newChatButton, styles.startChatButton]}
              onPress={handleStartNewChat}
            >
              <FontAwesome name="plus-circle" size={16} color="#fff" style={styles.buttonIcon} />
              <ThemedText style={styles.startChatText}>Iniciar conversación</ThemedText>
            </TouchableOpacity>
          </ThemedView>
        ) : (
          <AnimatedSectionList
            sections={filteredSections}
            renderItem={(info) => renderConversationItem({ item: info.item as Conversation })}
            renderSectionHeader={(info) => renderSectionHeader({ section: info.section as unknown as { title: string } })}
            keyExtractor={(item: any, index) => (item.id || index.toString())}
            style={styles.conversationList}
            contentContainerStyle={
              shouldShowNoResults ? styles.emptyList : styles.conversationsContent
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={['#007BFF']}
                tintColor="#007BFF"
                progressViewOffset={100}
              />
            }
            onScroll={Animated.event(
              [{ nativeEvent: { contentOffset: { y: scrollY } } }],
              { 
                useNativeDriver: true,
                listener: (event: any) => {
                  // Only update searchBar opacity if not focused
                  if (!searchFocused) {
                    const offsetY = event.nativeEvent.contentOffset?.y || 0;
                    searchBarOpacity.setValue(offsetY < 50 ? 1 : 0);
                  }
                }
              }
            )}
            ListEmptyComponent={renderEmptyComponent()}
            scrollEventThrottle={16}
            stickySectionHeadersEnabled={false}
            initialNumToRender={10}
            windowSize={10}
            maxToRenderPerBatch={10}
            removeClippedSubviews={true}
          />
        )}
        
        {/* Floating Action Button for New Chat */}
        <TouchableOpacity
          style={styles.fab}
          onPress={handleStartNewChat}
          activeOpacity={0.8}
        >
          <FontAwesome name="pencil" size={24} color="#fff" />
        </TouchableOpacity>
      </ThemedView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10, // Use fixed paddingTop
    backgroundColor: '#fff',
    zIndex: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    height: 100, // Fixed height instead of animated
    transformOrigin: 'top',
  },
  headerTitle: {
    fontSize: 24, // Use a fixed size instead of animated
    fontWeight: 'bold',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterButton: {
    padding: 10,
    marginRight: 10,
  },
  newChatButton: {
    backgroundColor: '#007BFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  conversationList: {
    flex: 1,
    paddingTop: 10,
  },
  conversationsContent: {
    paddingHorizontal: 16,
    paddingBottom: 80, // Add extra space at bottom for FAB
  },
  conversationItem: {
    flexDirection: 'row',
    backgroundColor: '#f8f8f8',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    elevation: 1,
    borderLeftWidth: 4,
    borderLeftColor: 'transparent',
  },
  unreadItem: {
    backgroundColor: '#edf5ff',
    borderLeftColor: '#007BFF',
  },
  pinnedItem: {
    backgroundColor: '#f0f7ff',
    borderLeftColor: '#4CAF50',
  },
  archivedItem: {
    backgroundColor: '#f5f5f5',
    borderLeftColor: '#757575',
  },
  selectedItem: {
    backgroundColor: '#e3efff',
    transform: [{ scale: 0.98 }],
  },
  conversationContent: {
    flex: 1,
  },
  lastMessage: {
    color: '#666',
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 50,
  },
  startChatButton: {
    width: 'auto',
    height: 'auto',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    marginTop: 16,
    flexDirection: 'row',
  },
  startChatText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  searchContainer: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    paddingHorizontal: 12,
    margin: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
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
  avatarContainer: {
    position: 'relative',
    marginRight: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  avatarPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userAvatarColor: {
    backgroundColor: '#007BFF',
  },
  groupAvatarColor: {
    backgroundColor: '#4CAF50',
  },
  avatarText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 24,
  },
  groupIndicator: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#4CAF50',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#f8f8f8',
  },
  onlineIndicator: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#4CAF50',
    borderRadius: 10,
    width: 14,
    height: 14,
    borderWidth: 2,
    borderColor: '#f8f8f8',
  },
  mutedIndicator: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#FF5722',
    borderRadius: 10,
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#f8f8f8',
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  timeText: {
    fontSize: 12,
    color: '#999',
  },
  unreadTimeText: {
    color: '#007BFF',
    fontWeight: 'bold',
  },
  messagePreviewContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  unreadText: {
    fontWeight: 'bold',
    color: '#000',
  },
  pinnedText: {
    color: '#4CAF50',
  },
  mutedText: {
    color: '#999',
    fontStyle: 'italic',
  },
  unreadBadge: {
    backgroundColor: '#007BFF',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginLeft: 8,
  },
  unreadCount: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  emptyIcon: {
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#666',
    marginBottom: 24,
    textAlign: 'center',
  },
  buttonIcon: {
    marginRight: 8,
  },
  emptyList: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 50,
  },
  noResultsContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    minHeight: 300,
  },
  noResultsText: {
    textAlign: 'center',
    marginTop: 16,
    color: '#666',
  },
  onlineText: {
    fontSize: 12,
    color: '#4CAF50',
    marginLeft: 8,
  },
  lastSeenText: {
    fontSize: 11,
    color: '#999',
    marginLeft: 8,
  },
  categoriesContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  categoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#f0f7ff',
    marginRight: 8,
  },
  activeCategoryButton: {
    backgroundColor: '#007BFF',
  },
  categoryIcon: {
    marginRight: 6,
  },
  categoryText: {
    fontSize: 13,
    color: '#007BFF',
  },
  activeCategoryText: {
    color: '#fff',
  },
  noMessagesText: {
    fontStyle: 'italic',
    color: '#999',
  },
  pinnedIcon: {
    marginLeft: 4,
  },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
    zIndex: 10,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  errorIcon: {
    marginBottom: 16,
  },
  errorText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorSubtext: {
    fontSize: 14,
    color: '#666',
    marginBottom: 24,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#007BFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  swipeActionsContainer: {
    width: 210,
    flexDirection: 'row',
  },
  swipeAction: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 5,
  },
  pinAction: {
    backgroundColor: '#4CAF50', // Green
  },
  muteAction: {
    backgroundColor: '#FF9800', // Orange
  },
  archiveAction: {
    backgroundColor: '#757575', // Gray
  },
  unarchiveAction: {
    backgroundColor: '#3F51B5', // Indigo
  },
  swipeActionText: {
    color: 'white',
    fontSize: 11,
    marginTop: 4,
  },
  // Nuevos estilos para secciones
  sectionHeader: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#555',
    backgroundColor: '#f9f9f9',
    padding: 8,
    marginTop: 8,
    marginBottom: 8,
    borderRadius: 8,
  },
});
