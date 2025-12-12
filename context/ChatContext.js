import React, { createContext, useState, useEffect, useContext } from 'react';
import { 
  subscribeToConversations, 
  subscribeToMessages,
  sendMessage,
  createConversation,
  getExistingConversation
} from '../firebase/chatService';
import { useAuth } from './AuthContext';

// Create context with default values to prevent undefined errors
const ChatContext = createContext({
  conversations: [],
  currentConversation: null,
  messages: [],
  loading: false, // Cambiado de true a false para evitar bloqueos iniciales
  loadingError: null,
  selectConversation: () => {},
  startNewConversation: () => Promise.resolve(null),
  sendMessage: () => Promise.resolve(false),
  getExistingConversation: () => Promise.resolve(null),
  forceRefreshConversations: () => {} // Nueva función para forzar actualización
});

export const ChatProvider = ({ children }) => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [currentConversation, setCurrentConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false); // Inicialmente no está cargando
  const [loadingError, setLoadingError] = useState(null);
  const [subscriptionActive, setSubscriptionActive] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0); // Para forzar actualizaciones

  useEffect(() => {
    let unsubscribeConversations = () => {};
    let unsubscribeMessages = () => {};
    let timeoutId;
    
    const setupSubscriptions = async () => {
      // Solo intentamos configurar suscripciones si el usuario está autenticado
      if (user) {
        console.log("ChatContext: Iniciando suscripción a conversaciones para usuario:", user.uid);
        setLoading(true);
        setLoadingError(null);
        
        try {
          // Establecer un timeout para prevenir carga infinita
          timeoutId = setTimeout(() => {
            console.warn("ChatContext: Timeout alcanzado al cargar conversaciones");
            setLoading(false);
            setLoadingError("Timeout al cargar conversaciones. Por favor, inténtalo de nuevo.");
            setSubscriptionActive(false);
          }, 15000); // 15 segundos de timeout
          
          unsubscribeConversations = subscribeToConversations(user.uid, (conversationData) => {
            console.log("ChatContext: Recibidas", conversationData?.length || 0, "conversaciones desde Firestore");
            
            // Limpiar el timeout ya que recibimos datos
            clearTimeout(timeoutId);
            
            if (Array.isArray(conversationData)) {
              setConversations(conversationData);
            } else {
              console.error("ChatContext: Datos de conversación no válidos", conversationData);
              setConversations([]);
              setLoadingError("Formato de datos incorrecto");
            }
            
            // Siempre cambiar estado de carga a false cuando se completa la operación
            setLoading(false);
          });
          
          setSubscriptionActive(true);
        } catch (error) {
          console.error("ChatContext: Error al suscribirse a conversaciones:", error);
          clearTimeout(timeoutId);
          setLoading(false);
          setLoadingError("Error al cargar conversaciones: " + error.message);
          setSubscriptionActive(false);
        }
      } else {
        // Reset state when user is not authenticated
        console.log("ChatContext: Usuario no autenticado, reiniciando estado");
        setConversations([]);
        setCurrentConversation(null);
        setMessages([]);
        setLoading(false);
        setSubscriptionActive(false);
      }
    };
    
    setupSubscriptions();

    return () => {
      console.log("ChatContext: Limpiando suscripciones");
      clearTimeout(timeoutId);
      if (unsubscribeConversations) {
        unsubscribeConversations();
        setSubscriptionActive(false);
      }
      if (unsubscribeMessages) unsubscribeMessages();
    };
  }, [user, refreshTrigger]); // Añadir refreshTrigger para forzar actualizaciones

  useEffect(() => {
    let unsubscribeMessages = () => {};
    
    if (currentConversation && user) {  // Verificar que haya un usuario autenticado
      console.log("ChatContext: Suscribiéndose a mensajes para conversación:", currentConversation.id);
      
      unsubscribeMessages = subscribeToMessages(currentConversation.id, (messageData) => {
        console.log("ChatContext: Recibidos", messageData.length, "mensajes");
        setMessages(messageData);
      });
    } else {
      setMessages([]);
    }

    return () => {
      if (unsubscribeMessages) unsubscribeMessages();
    };
  }, [currentConversation, user]);  // Añadir user como dependencia

  const selectConversation = (conversation) => {
    console.log("ChatContext: Seleccionando conversación", conversation?.id);
    setCurrentConversation(conversation);
  };

  const startNewConversation = async (participants, title = '', isGroup = false, avatarURL = null) => {
    if (!user) return null;
    
    try {
      console.log("ChatContext: Iniciando nueva conversación con participantes:", participants);
      
      // Make sure current user is included
      if (!participants.includes(user.uid)) {
        participants.push(user.uid);
      }
      
      // Si es una conversación 1 a 1, verificar si ya existe
      if (!isGroup && participants.length === 2) {
        console.log('ChatContext: Verificando si ya existe una conversación directa...');
        const existingConversation = await getExistingConversation(participants);
        
        if (existingConversation) {
          console.log('ChatContext: Conversación existente encontrada:', existingConversation.id);
          return existingConversation;
        }
      }
      
      // Si es un grupo o no existe la conversación directa, crear una nueva
      console.log('ChatContext: Creando nueva conversación...');
      const newConversationRef = await createConversation({
        participants,
        title,
        isGroup,
        photoURL: avatarURL,
        createdBy: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      
      // Crear objeto de conversación completo
      const newConversation = {
        id: newConversationRef.id,
        participants,
        title,
        isGroup,
        photoURL: avatarURL,
        createdBy: user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      // Forzar actualización de la lista de conversaciones
      setRefreshTrigger(prev => prev + 1);
      
      return newConversation;
    } catch (error) {
      console.error("ChatContext: Error creating conversation: ", error);
      return null;
    }
  };

  const sendNewMessage = async (text) => {
    if (user && currentConversation) {
      try {
        console.log("ChatContext: Enviando mensaje a conversación:", currentConversation.id);
        
        const messageData = {
          conversationId: currentConversation.id,
          senderId: user.uid,
          text,
          createdAt: new Date().toISOString()
        };
        
        await sendMessage(messageData);
        return true;
      } catch (error) {
        console.error("ChatContext: Error sending message: ", error);
        return false;
      }
    }
    return false;
  };
  
  // Función para obtener conversación existente (exponerla al contexto)
  const getExistingConversationById = async (participantIds) => {
    if (!user) return null;
    
    try {
      return await getExistingConversation(participantIds);
    } catch (error) {
      console.error("ChatContext: Error checking existing conversation:", error);
      return null;
    }
  };

  // Nueva función para forzar la actualización de conversaciones
  const forceRefreshConversations = () => {
    console.log("ChatContext: Forzando actualización de conversaciones");
    setRefreshTrigger(prev => prev + 1);
  };
  
  return (
    <ChatContext.Provider value={{
      conversations,
      currentConversation,
      messages,
      loading,
      loadingError,
      selectConversation,
      startNewConversation: startNewConversation,
      sendMessage: sendNewMessage,
      getExistingConversation: getExistingConversationById,
      forceRefreshConversations
    }}>
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => useContext(ChatContext);
