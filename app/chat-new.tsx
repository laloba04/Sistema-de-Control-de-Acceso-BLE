import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator,
  FlatList, 
  Alert, 
  Switch, 
  View, 
  Image,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  Animated,
  Dimensions,
  SafeAreaView,
  StatusBar,
  Text
} from 'react-native';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useChat } from '@/context/ChatContext';
import { useAuth } from '@/context/AuthContext';
import { useFriends } from '@/context/FriendContext';
import { FontAwesome } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

// Componente especial para FontAwesome icons to avoid text warning
const Icon = ({ name, size, color, style }: { name: string; size: number; color: string; style?: any }) => (
  <FontAwesome name={name as any} size={size} color={color} style={style} />
);

// Define interfaces for our data types
interface User {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

interface Friend {
  id: string;
  displayName?: string;
  email: string;
  photoURL?: string;
  [key: string]: any;
}

interface Conversation {
  id: string;
  title?: string;
  isGroup: boolean;
  participants: string[];
  photoURL?: string | null;
  [key: string]: any;
}

// Define interface for ChatContext
interface ChatContextType {
  startNewConversation: (
    participantIds: string[], 
    title: string, 
    isGroup: boolean, 
    avatar: string | null
  ) => Promise<Conversation | null>;
  selectConversation: (conversation: Conversation) => void;
  getExistingConversation?: (participantIds: string[]) => Promise<Conversation | null>;
}

// Constantes para animaciones
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ANIMATION_DURATION = 300;

export default function NewChatScreen() {
  const { preselectedUserId } = useLocalSearchParams();
  const [title, setTitle] = useState('');
  const [isGroup, setIsGroup] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<Friend[]>([]);
  const [filteredFriends, setFilteredFriends] = useState<Friend[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [groupAvatar, setGroupAvatar] = useState<string | null>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [frequentContacts, setFrequentContacts] = useState<Friend[]>([]);
  const [recentlyActive, setRecentlyActive] = useState<Friend[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);
  
  // Referencias para animaciones
  const selectionAnimation = useRef(new Animated.Value(0)).current;
  const searchFocusAnim = useRef(new Animated.Value(0)).current;
  const groupSectionAnim = useRef(new Animated.Value(0)).current;
  const quickActionsAnim = useRef(new Animated.Value(0)).current;
  const successMessageAnim = useRef(new Animated.Value(0)).current;
  
  const { user } = useAuth() as { user: User | null };
  const { startNewConversation, selectConversation, getExistingConversation } = useChat() as ChatContextType;
  const { friends, loading } = useFriends() as { friends: Friend[], loading: boolean };
  const router = useRouter();
  const searchInputRef = useRef<TextInput>(null);

  // Handle keyboard events
  useEffect(() => {
    const keyboardDidShowListener = Keyboard.addListener(
      'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    
    const keyboardDidHideListener = Keyboard.addListener(
      'keyboardDidHide',
      () => setKeyboardVisible(false)
    );

    return () => {
      keyboardDidShowListener.remove();
      keyboardDidHideListener.remove();
    };
  }, []);
  
  // Cargar contactos frecuentes y activos recientemente (simulados)
  useEffect(() => {
    if (friends && friends.length > 0) {
      // Simulamos contactos frecuentes con un orden aleatorio para demostración
      const shuffled = [...friends].sort(() => 0.5 - Math.random());
      setFrequentContacts(shuffled.slice(0, Math.min(6, friends.length)));
      
      // Simulamos usuarios activos recientemente
      setRecentlyActive(shuffled.slice(0, Math.min(5, friends.length)));
    }
  }, [friends]);
  
  // Manejador de animación para selección de usuarios
  useEffect(() => {
    Animated.timing(selectionAnimation, {
      toValue: selectedUsers.length > 0 ? 1 : 0,
      duration: ANIMATION_DURATION,
      useNativeDriver: false,
    }).start();
    
    // Animar la sección de acciones rápidas
    Animated.timing(quickActionsAnim, {
      toValue: selectedUsers.length > 0 ? 1 : 0,
      duration: ANIMATION_DURATION,
      useNativeDriver: true,
    }).start();
    
  }, [selectedUsers]);
  
  // Animar la sección de grupo cuando cambia
  useEffect(() => {
    Animated.timing(groupSectionAnim, {
      toValue: isGroup ? 1 : 0,
      duration: ANIMATION_DURATION,
      useNativeDriver: false,
    }).start();
  }, [isGroup]);
  
  // Filter friends based on search query
  useEffect(() => {
    if (!friends) return;
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase().trim();
      const results = friends.filter(friend => 
        (friend.displayName && friend.displayName.toLowerCase().includes(query)) ||
        (friend.email && friend.email.toLowerCase().includes(query))
      );
      setFilteredFriends(results);
      setShowSearchResults(true);
    } else {
      setFilteredFriends(friends);
      setShowSearchResults(false);
    }
  }, [friends, searchQuery]);

  // Preselect user if provided in params
  useEffect(() => {
    if (preselectedUserId && friends) {
      const preselectedFriend = friends.find(f => f.id === preselectedUserId);
      if (preselectedFriend) {
        setSelectedUsers([preselectedFriend]);
        
        // Auto-focus para añadir más participantes cuando hay un usuario preseleccionado
        setTimeout(() => {
          searchInputRef.current?.focus();
        }, 500);
      }
    }
  }, [preselectedUserId, friends]);

  const handleStartConversation = async () => {
    if (selectedUsers.length === 0) {
      Alert.alert('Error', 'Por favor selecciona al menos un contacto');
      return;
    }

    if (isGroup && !title.trim()) {
      Alert.alert('Error', 'Por favor ingresa un nombre para el grupo');
      return;
    }

    setCreating(true);
    try {
      const userIds = selectedUsers.map(user => user.id);
      
      // Verificar si ya existe una conversación con estos participantes
      if (!isGroup && getExistingConversation) {
        const existingConversation = await getExistingConversation(userIds);
        if (existingConversation) {
          // Mostrar mensaje de éxito con animación
          showSuccessMessageWithAnimation("Continuando conversación");
          
          // Después de un breve retraso para que la animación sea visible
          setTimeout(() => {
            selectConversation(existingConversation);
            router.push({
              pathname: "/chat/[id]",
              params: { id: existingConversation.id }
            });
          }, 800);
          return;
        }
      }
      
      // Si no existe, crear nueva conversación
      const conversation = await startNewConversation(
        userIds,
        isGroup ? title.trim() : '',
        isGroup,
        groupAvatar
      );
      
      if (conversation) {
        // Mostrar mensaje de éxito con animación
        showSuccessMessageWithAnimation(isGroup ? "Grupo creado con éxito" : "Conversación iniciada");
        
        // Después de un breve retraso para que la animación sea visible
        setTimeout(() => {
          selectConversation(conversation);
          router.push({
            pathname: "/chat/[id]",
            params: { id: conversation.id }
          });
        }, 800);
      }
    } catch (error) {
      console.error('Error creating conversation:', error);
      Alert.alert('Error', 'No se pudo crear la conversación');
      setCreating(false);
    }
  };
  
  const showSuccessMessageWithAnimation = (message: string) => {
    setShowSuccessMessage(true);
    
    // Animar el mensaje de éxito
    Animated.sequence([
      Animated.timing(successMessageAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.delay(800),
      Animated.timing(successMessageAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      })
    ]).start(() => setShowSuccessMessage(false));
  };

  const toggleUserSelection = (friend: Friend) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (selectedUsers.some(u => u.id === friend.id)) {
      setSelectedUsers(selectedUsers.filter(u => u.id !== friend.id));
    } else {
      setSelectedUsers([...selectedUsers, friend]);
      // Mantener foco en la búsqueda para seguir añadiendo participantes
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    }
  };

  const handlePickImage = async () => {
    Alert.alert(
      "Función no disponible",
      "La selección de imágenes no está disponible en esta versión.",
      [{ text: "OK" }]
    );
  };

  const getDisplayName = (user: Friend) => {
    return user.displayName || user.email.split('@')[0];
  };
  
  // Handle focus and blur on search input
  const handleSearchFocus = () => {
    Animated.timing(searchFocusAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: false,
    }).start();
  };
  
  const handleSearchBlur = () => {
    if (!searchQuery) {
      Animated.timing(searchFocusAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: false,
      }).start();
    }
  };

  // Implementación de secciones principales
  const renderStatusCircle = (isOnline = false) => {
    return (
      <View style={[
        styles.statusCircle, 
        isOnline ? styles.onlineStatus : styles.offlineStatus
      ]} />
    );
  };

  const renderFrequentContacts = () => {
    if (frequentContacts.length === 0 || searchQuery) return null;
    
    return (
      <View style={styles.categorySection}>
        <View style={styles.sectionHeader}>
          <ThemedText style={styles.sectionTitle}>Conversaciones frecuentes</ThemedText>
          {frequentContacts.length > 5 && (
            <TouchableOpacity style={styles.seeAllButton}>
              <ThemedText style={styles.seeAllText}>Ver todos</ThemedText>
            </TouchableOpacity>
          )}
        </View>
        <ScrollView 
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalScrollContent}
          style={styles.horizontalScroll}
        >
          {frequentContacts.map(contact => {
            const isSelected = selectedUsers.some(u => u.id === contact.id);
            return (
              <TouchableOpacity 
                key={contact.id}
                style={[
                  styles.frequentContactItem,
                  isSelected && styles.frequentContactSelected
                ]}
                onPress={() => toggleUserSelection(contact)}
              >
                <View style={styles.avatarContainer}>
                  {contact.photoURL ? (
                    <Image source={{ uri: contact.photoURL }} style={styles.avatarImage} />
                  ) : (
                    <View style={[
                      styles.avatarPlaceholder,
                      isSelected && styles.selectedAvatarPlaceholder
                    ]}>
                      <ThemedText style={styles.avatarText}>
                        {(contact.displayName || contact.email)[0].toUpperCase()}
                      </ThemedText>
                    </View>
                  )}
                  {renderStatusCircle(Math.random() > 0.5)} {/* Simulando estado online */}
                  {isSelected && (
                    <View style={styles.checkmarkContainer}>
                      <View style={{marginRight: 8}}>
                        <Icon name="check-circle" size={18} color="#fff" />
                      </View>
                    </View>
                  )}
                </View>
                <ThemedText numberOfLines={1} style={styles.frequentContactName}>
                  {getDisplayName(contact)}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  const renderActiveNow = () => {
    if (recentlyActive.length === 0 || searchQuery) return null;
    
    return (
      <View style={styles.categorySection}>
        <View style={styles.sectionHeader}>
          <ThemedText style={styles.sectionTitle}>Activos recientemente</ThemedText>
        </View>
        <ScrollView 
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalScrollContent}
          style={styles.horizontalScroll}
        >
          {recentlyActive.map((user, index) => {
            // Solo los primeros 3 se muestran como "en línea" para demo
            const isOnline = index < 3;
            const isSelected = selectedUsers.some(u => u.id === user.id);
            
            return (
              <TouchableOpacity 
                key={user.id}
                style={[
                  styles.activeNowItem,
                  isSelected && styles.frequentContactSelected
                ]}
                onPress={() => {
                  toggleUserSelection(user);
                  if (isOnline) {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  }
                }}
              >
                <View style={styles.avatarContainer}>
                  {user.photoURL ? (
                    <Image source={{ uri: user.photoURL }} style={styles.avatarImage} />
                  ) : (
                    <View style={[
                      styles.avatarPlaceholder,
                      isSelected && styles.selectedAvatarPlaceholder
                    ]}>
                      <ThemedText style={styles.avatarText}>
                        {(user.displayName || user.email)[0].toUpperCase()}
                      </ThemedText>
                    </View>
                  )}
                  {renderStatusCircle(isOnline)}
                </View>
                <ThemedText numberOfLines={1} style={styles.activeNowName}>
                  {getDisplayName(user)}
                </ThemedText>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  const renderUserItem = ({ item }: { item: Friend }) => {
    const isSelected = selectedUsers.some(u => u.id === item.id);
    const isOnline = Math.random() > 0.7; // Simular estado online aleatoriamente
    
    return (
      <TouchableOpacity
        style={[
          styles.userItem, 
          isSelected && styles.selectedItem
        ]}
        onPress={() => toggleUserSelection(item)}
        delayLongPress={200}
        onLongPress={() => {
          if (!isSelected) {
            // Iniciar chat directamente con pulsación larga
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setSelectedUsers([item]);
            setTimeout(() => handleStartConversation(), 300);
          }
        }}
      >
        <View style={styles.listAvatarContainer}>
          {item.photoURL ? (
            <Image source={{ uri: item.photoURL }} style={styles.listAvatar} />
          ) : (
            <View style={[
              styles.listAvatarPlaceholder,
              isSelected && styles.selectedAvatarPlaceholder
            ]}>
              <ThemedText style={styles.avatarText}>
                {(item.displayName || item.email)[0].toUpperCase()}
              </ThemedText>
            </View>
          )}
          
          {renderStatusCircle(isOnline)}
          
          {isSelected && (
            <View style={styles.checkmarkContainer}>
              <View style={{marginRight: 8}}>
                <Icon name="check-circle" size={18} color="#fff" />
              </View>
            </View>
          )}
        </View>
        
        <ThemedView style={styles.userInfo}>
          <ThemedText style={styles.userName}>
            {item.displayName || item.email.split('@')[0]}
          </ThemedText>
          <ThemedText style={styles.userEmail}>{item.email}</ThemedText>
        </ThemedView>
        
        {/* Botón para iniciar chat inmediatamente */}
        <TouchableOpacity 
          style={styles.directChatButton}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setSelectedUsers([item]);
            setTimeout(() => handleStartConversation(), 100);
          }}
        >
          <Icon name="comment" size={18} color="#fff" />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };
  
  const renderEmptySearch = () => (
    <ThemedView style={styles.emptyContainer}>
      <Icon name="search" size={50} color="#ccc" />
      <ThemedText style={styles.emptyText}>
        No se encontraron contactos para "{searchQuery}"
      </ThemedText>
    </ThemedView>
  );
  
  const renderEmptyContacts = () => (
    <ThemedView style={styles.emptyContainer}>
      <Icon name="users" size={50} color="#ccc" />
      <ThemedText style={styles.emptyText}>
        No tienes contactos aún
      </ThemedText>
      <TouchableOpacity
        style={styles.addContactsButton}
        onPress={() => router.push('/add-friends')}
      >
        <ThemedText style={styles.addContactsText}>Añadir Contactos</ThemedText>
      </TouchableOpacity>
    </ThemedView>
  );
  
  const renderSelectedChips = () => {
    if (selectedUsers.length === 0) return null;
    
    return (
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        style={styles.selectedChipsScroll}
        contentContainerStyle={styles.selectedChipsContent}
      >
        {selectedUsers.map(user => (
          <TouchableOpacity 
            key={user.id} 
            style={styles.selectedChip}
            onPress={() => toggleUserSelection(user)}
          >
            <ThemedText style={styles.selectedChipText}>
              {getDisplayName(user)}
            </ThemedText>
            <Icon name="times-circle" size={16} color="#666" />
          </TouchableOpacity>
        ))}
      </ScrollView>
    );
  };
  
  const renderQuickActions = () => {
    if (selectedUsers.length === 0) return null;
    
    return (
      <Animated.View 
        style={[
          styles.quickActionsBar,
          { 
            opacity: quickActionsAnim,
            transform: [{ 
              translateY: quickActionsAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [20, 0]
              }) 
            }]
          }
        ]}
      >
        <ThemedText style={styles.quickActionsCount}>
          {selectedUsers.length} contacto{selectedUsers.length !== 1 ? 's' : ''} seleccionado{selectedUsers.length !== 1 ? 's' : ''}
        </ThemedText>
        
        <View style={styles.quickActionsButtons}>
          <TouchableOpacity 
            style={[styles.quickActionButton, styles.createChatButton]}
            onPress={handleStartConversation}
            disabled={creating}
          >
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Icon name="comment" size={16} color="#fff" />
              <ThemedText style={styles.quickActionText}>
                {isGroup ? 'Crear grupo' : 'Iniciar chat'}
              </ThemedText>
            </View>
          </TouchableOpacity>
          
          {selectedUsers.length > 1 && !isGroup && (
            <TouchableOpacity 
              style={[styles.quickActionButton, styles.createGroupButton]}
              onPress={() => {
                setIsGroup(true);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              }}
              disabled={creating}
            >
              <Icon name="users" size={16} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>
    );
  };
  
  const renderGroupSection = () => {
    // La altura máxima del componente para la animación
    const maxHeight = 180;
    
    return (
      <Animated.View style={[
        styles.groupSection,
        {
          maxHeight: groupSectionAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0, maxHeight]
          }),
          opacity: groupSectionAnim,
          overflow: 'hidden'
        }
      ]}>
        <View style={styles.groupHeader}>
          <ThemedText style={styles.groupTitle}>Configuración del Grupo</ThemedText>
          <Switch
            value={isGroup}
            onValueChange={(value) => {
              setIsGroup(value);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            trackColor={{ false: "#767577", true: "#81b0ff" }}
            thumbColor={isGroup ? "#007BFF" : "#f4f3f4"}
          />
        </View>
        
        <View style={styles.groupNameRow}>
          <TouchableOpacity 
            style={styles.groupAvatarButton}
            onPress={handlePickImage}
          >
            <View style={styles.groupAvatarPlaceholder}>
              <Icon name="camera" size={24} color="#666" />
            </View>
          </TouchableOpacity>
          
          <TextInput
            style={styles.groupNameInput}
            placeholder="Nombre del grupo"
            value={title}
            onChangeText={setTitle}
            maxLength={30}
            placeholderTextColor="#999"
          />
        </View>
        
        <View style={{flexDirection: 'row', alignItems: 'center'}}>
          <View style={{marginRight: 5}}>
            <Icon name="info-circle" size={14} color="#666" />
          </View>
          <ThemedText style={[styles.groupHelpText, {flex: 1}]}>
            Los grupos permiten conversaciones con múltiples participantes
          </ThemedText>
        </View>
      </Animated.View>
    );
  };
  
  // Renderizar mensaje de éxito flotante
  const renderSuccessMessage = () => {
    if (!showSuccessMessage) return null;
    
    return (
      <Animated.View style={[
        styles.successMessage,
        {
          opacity: successMessageAnim,
          transform: [{
            translateY: successMessageAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [20, 0]
            })
          }]
        }
      ]}>
        <View style={{marginRight: 8}}>
          <Icon name="check-circle" size={18} color="#fff" />
        </View>
        <ThemedText style={styles.successMessageText}>
          {isGroup ? "Grupo creado con éxito" : "Conversación iniciada"}
        </ThemedText>
      </Animated.View>
    );
  };

  // Determinar estilo expandido para el contenedor de búsqueda
  const searchContainerStyle = {
    height: searchFocusAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [60, 110]
    })
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" />
      <Stack.Screen options={{ 
        title: isGroup ? 'Nuevo grupo' : 'Nueva conversación', 
        headerShown: true 
      }} />
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 20}
      >
        <ThemedView style={styles.container}>
          {/* Contenedor de búsqueda con animación */}
          <Animated.View style={[styles.searchContainer, searchContainerStyle]}>
            <View style={styles.searchInputWrapper}>
              <Icon name="search" size={16} color="#999" style={{marginRight: 8}} />
              <TextInput
                ref={searchInputRef}
                style={styles.searchInput}
                placeholder={selectedUsers.length > 0 ? "Añadir más personas..." : "Buscar contactos..."}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={handleSearchFocus}
                onBlur={handleSearchBlur}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />
              {searchQuery ? (
                <TouchableOpacity 
                  style={styles.clearButton}
                  onPress={() => setSearchQuery('')}
                >
                  <Icon name="times-circle" size={18} color="#999" />
                </TouchableOpacity>
              ) : null}
            </View>
            
            {/* Mostrar chips de usuarios seleccionados */}
            {renderSelectedChips()}
          </Animated.View>
          
          {/* Sección de configuración de grupo con animación */}
          {renderGroupSection()}
          
          {/* Contenido principal */}
          {loading ? (
            <ActivityIndicator size="large" color="#007BFF" style={styles.loader} />
          ) : (
            <ThemedView style={styles.contentContainer}>
              {!showSearchResults ? (
                // Mostrar secciones de contactos si no hay búsqueda activa
                <>
                  {renderFrequentContacts()}
                  {renderActiveNow()}
                  
                  <View style={styles.categorySection}>
                    <ThemedText style={styles.sectionTitle}>Todos los contactos</ThemedText>
                    {filteredFriends.length === 0 ? (
                      renderEmptyContacts()
                    ) : (
                      <FlatList
                        data={filteredFriends}
                        renderItem={renderUserItem}
                        keyExtractor={item => item.id}
                        style={styles.userList}
                        contentContainerStyle={styles.userListContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                      />
                    )}
                  </View>
                </>
              ) : (
                // Mostrar resultados de búsqueda
                <View style={styles.searchResultsContainer}>
                  <ThemedText style={styles.resultsTitle}>
                    Resultados para "{searchQuery}"
                  </ThemedText>
                  {filteredFriends.length === 0 ? (
                    renderEmptySearch()
                  ) : (
                    <FlatList
                      data={filteredFriends}
                      renderItem={renderUserItem}
                      keyExtractor={item => item.id}
                      style={styles.userList}
                      contentContainerStyle={styles.userListContent}
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                    />
                  )}
                </View>
              )}
            </ThemedView>
          )}
          
          {/* Barra de acciones rápidas */}
          {renderQuickActions()}
          
          {/* Mensaje de éxito flotante */}
          {renderSuccessMessage()}
          
          {/* Botón flotante para crear chat/grupo */}
          {selectedUsers.length > 0 && !quickActionsAnim && (
            <TouchableOpacity
              style={styles.floatingActionButton}
              onPress={handleStartConversation}
              disabled={creating}
            >
              <Icon name="arrow-right" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </ThemedView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#fff',
  },
  keyboardAvoid: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: '#f8f8f8',
  },
  searchContainer: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
    justifyContent: 'center',
  },
  searchInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f2f2f2',
    borderRadius: 20,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: '#333',
  },
  clearButton: {
    padding: 8,
  },
  selectedChipsScroll: {
    marginTop: 12,
    maxHeight: 40,
  },
  selectedChipsContent: {
    paddingRight: 8,
  },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e6f2ff',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  selectedChipText: {
    marginRight: 8,
    fontSize: 14,
  },
  contentContainer: {
    flex: 1,
    paddingBottom: 100, // Espacio para las acciones flotantes
  },
  categorySection: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  seeAllButton: {
    padding: 4,
  },
  seeAllText: {
    color: '#007BFF',
    fontSize: 14,
  },
  horizontalScroll: {
    paddingLeft: 8,
  },
  horizontalScrollContent: {
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  frequentContactItem: {
    alignItems: 'center',
    marginHorizontal: 8,
    width: 76,
  },
  frequentContactSelected: {
    transform: [{scale: 0.95}],
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 8,
  },
  avatarImage: {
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
  selectedAvatarPlaceholder: {
    backgroundColor: '#4a98ff',
    borderWidth: 2,
    borderColor: '#007BFF',
  },
  avatarText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 22,
  },
  frequentContactName: {
    fontSize: 13,
    textAlign: 'center',
    color: '#333',
  },
  statusCircle: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#fff',
  },
  onlineStatus: {
    backgroundColor: '#4CAF50',
  },
  offlineStatus: {
    backgroundColor: '#9E9E9E',
  },
  activeNowItem: {
    alignItems: 'center',
    marginHorizontal: 8,
    width: 76,
  },
  activeNowName: {
    fontSize: 13,
    textAlign: 'center',
    color: '#333',
  },
  checkmarkContainer: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: 'white',
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 2,
  },
  userList: {
    flex: 1,
  },
  userListContent: {
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 1,
    elevation: 1,
  },
  selectedItem: {
    backgroundColor: '#f0f7ff',
    borderWidth: 1,
    borderColor: '#d0e5ff',
  },
  listAvatarContainer: {
    position: 'relative',
    marginRight: 12,
  },
  listAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  listAvatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontWeight: 'bold',
    fontSize: 16,
    marginBottom: 2,
  },
  userEmail: {
    color: '#666',
    fontSize: 14,
  },
  directChatButton: {
    backgroundColor: '#007BFF',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 40,
    paddingHorizontal: 20,
  },
  emptyText: {
    marginTop: 16,
    marginBottom: 24,
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  addContactsButton: {
    backgroundColor: '#007BFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 2,
  },
  addContactsText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  quickActionsBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderTopWidth: 1,
    borderTopColor: '#eeeeee',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 5,
  },
  quickActionsCount: {
    color: '#666',
  },
  quickActionsButtons: {
    flexDirection: 'row',
  },
  quickActionButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1,
    elevation: 2,
  },
  createChatButton: {
    backgroundColor: '#007BFF',
  },
  createGroupButton: {
    backgroundColor: '#4CAF50',
    marginLeft: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 0,
  },
  quickActionText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  groupSection: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
  },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  groupTitle: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  groupNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12,
  },
  groupAvatarButton: {
    marginRight: 12,
  },
  groupAvatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#f2f2f2',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'dashed',
  },
  groupNameInput: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    color: '#333',
  },
  groupHelpText: {
    fontSize: 12,
    color: '#666',
    marginBottom: 8,
  },
  floatingActionButton: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 5,
  },
  searchResultsContainer: {
    flex: 1,
    paddingTop: 16,
  },
  resultsTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
    paddingHorizontal: 16,
  },
  loader: {
    marginTop: 40,
  },
  successMessage: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    backgroundColor: '#4CAF50',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 5,
  },
  successMessageText: {
    color: '#fff',
    fontSize: 14,
    marginLeft: 8,
    fontWeight: 'bold',
  },
});
