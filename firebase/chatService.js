// Chat service - dedicated module for chat-related functionality
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  addDoc,
  query, 
  where, 
  orderBy,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './config';

/**
 * Send a message in a conversation
 * @param {Object} messageData - Message data to send
 * @returns {Promise<Object>} Message reference
 */
export const sendMessage = async (messageData) => {
  // Create a clean copy of the data and remove null/undefined values
  const cleanMessageData = { ...messageData };
  
  // Remove replyTo if null or undefined
  if (cleanMessageData.replyTo === null || cleanMessageData.replyTo === undefined) {
    delete cleanMessageData.replyTo;
  }
  
  // Same logic for other optional fields
  if (cleanMessageData.attachments === null || cleanMessageData.attachments === undefined || 
      (Array.isArray(cleanMessageData.attachments) && cleanMessageData.attachments.length === 0)) {
    delete cleanMessageData.attachments;
  }
  
  return await addDoc(collection(db, 'messages'), {
    ...cleanMessageData,
    createdAt: serverTimestamp(),
  });
};

/**
 * Get messages for a specific conversation
 * @param {string} conversationId - ID of the conversation
 * @returns {Promise<Array>} Array of messages
 */
export const getConversationMessages = async (conversationId) => {
  const q = query(
    collection(db, 'messages'), 
    where('conversationId', '==', conversationId),
    orderBy('createdAt', 'asc')
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(docSnapshot => ({
    id: docSnapshot.id,
    ...docSnapshot.data()
  }));
};

/**
 * Subscribe to messages in a conversation
 * @param {string} conversationId - ID of the conversation
 * @param {Function} callback - Function to call with new messages
 * @returns {Function} Unsubscribe function
 */
export const subscribeToMessages = (conversationId, callback) => {
  const q = query(
    collection(db, 'messages'), 
    where('conversationId', '==', conversationId),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map(docSnapshot => ({
      id: docSnapshot.id,
      ...docSnapshot.data()
    }));
    callback(messages);
  });
};

/**
 * Create a new conversation
 * @param {Object} conversationData - Conversation data
 * @returns {Promise<Object>} Conversation reference
 */
export const createConversation = async (conversationData) => {
  return await addDoc(collection(db, 'conversations'), {
    ...conversationData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

/**
 * Get conversations for a user
 * @param {string} userId - User ID
 * @returns {Promise<Array>} Array of conversations
 */
export const getUserConversations = async (userId) => {
  const q = query(
    collection(db, 'conversations'), 
    where('participants', 'array-contains', userId)
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(docSnapshot => ({
    id: docSnapshot.id,
    ...docSnapshot.data()
  }));
};

/**
 * Subscribe to conversations for a user
 * @param {string} userId - User ID
 * @param {Function} callback - Function to call with new conversations
 * @returns {Function} Unsubscribe function
 */
export const subscribeToConversations = (userId, callback) => {
  const q = query(
    collection(db, 'conversations'), 
    where('participants', 'array-contains', userId)
  );
  return onSnapshot(q, (snapshot) => {
    const conversations = snapshot.docs.map(docSnapshot => ({
      id: docSnapshot.id,
      ...docSnapshot.data()
    }));
    callback(conversations);
  });
};

/**
 * Check if a conversation already exists between specific participants
 * @param {Array<string>} participants - Array of participant IDs
 * @returns {Promise<Object|null>} Existing conversation or null
 */
export const getExistingConversation = async (participants) => {
  try {
    // Sort participants for consistency
    const sortedParticipants = [...participants].sort();
    
    console.log('Looking for conversation between participants:', JSON.stringify(sortedParticipants));
    
    // Search for non-group conversations with exactly these participants
    const conversationsRef = collection(db, 'conversations');
    const querySnapshot = await getDocs(conversationsRef);
    
    let existingConversation = null;
    
    // Firebase doesn't allow exact array queries, so we filter manually
    querySnapshot.forEach(docSnapshot => {
      const convData = docSnapshot.data();
      
      // Check if it's an individual conversation (not a group)
      if (convData.isGroup === false) {
        // Check if it has exactly the same participants
        const convParticipants = [...(convData.participants || [])].sort();
        
        // Compare arrays
        const sameParticipants = 
          convParticipants.length === sortedParticipants.length && 
          convParticipants.every((id, index) => id === sortedParticipants[index]);
        
        if (sameParticipants) {
          existingConversation = {
            id: docSnapshot.id,
            ...convData
          };
        }
      }
    });
    
    return existingConversation;
  } catch (error) {
    console.error('Error searching for existing conversation:', error);
    return null;
  }
};
