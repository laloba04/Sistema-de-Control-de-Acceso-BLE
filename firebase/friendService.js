// Friend request service - dedicated module for friend-related functionality
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  writeBatch,
  updateDoc,
  setDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './config';

/**
 * Send a friend request from one user to another
 * @param {string} senderId - ID of the user sending the request
 * @param {string} recipientId - ID of the user receiving the request
 * @returns {Promise<boolean>} Success status
 */
export const sendFriendRequest = async (senderId, recipientId) => {
  try {
    console.log(`Sending friend request from ${senderId} to ${recipientId}`);
    const friendRequestRef = doc(db, 'friendRequests', `${senderId}_${recipientId}`);
    
    await setDoc(friendRequestRef, {
      senderId,
      recipientId,
      status: 'pending',
      createdAt: serverTimestamp()
    });
    
    console.log('Friend request sent successfully');
    return true;
  } catch (error) {
    console.error('Error sending friend request:', error);
    throw error;
  }
};

/**
 * Accept a friend request
 * @param {string} requestId - ID of the friend request to accept
 * @returns {Promise<boolean>} Success status
 */
export const acceptFriendRequest = async (requestId) => {
  try {
    console.log(`Accepting friend request with ID: ${requestId}`);
    // Get the request details
    const requestRef = doc(db, 'friendRequests', requestId);
    const requestSnap = await getDoc(requestRef);
    
    if (!requestSnap.exists()) {
      console.error(`Friend request ${requestId} not found`);
      throw new Error('Friend request not found');
    }
    
    const request = requestSnap.data();
    const { senderId, recipientId } = request;
    console.log(`Processing request from ${senderId} to ${recipientId}`);
    
    // Create connections in both directions for easy querying
    const userFriendsRef1 = doc(db, 'userFriends', `${senderId}_${recipientId}`);
    const userFriendsRef2 = doc(db, 'userFriends', `${recipientId}_${senderId}`);
    
    const batch = writeBatch(db);
    
    // Create friend connection for both users
    batch.set(userFriendsRef1, {
      userId: senderId,
      friendId: recipientId,
      createdAt: serverTimestamp()
    });
    
    batch.set(userFriendsRef2, {
      userId: recipientId,
      friendId: senderId,
      createdAt: serverTimestamp()
    });
    
    // Update the request status
    batch.update(requestRef, { status: 'accepted' });
    
    await batch.commit();
    console.log(`Friend request ${requestId} accepted successfully`);
    return true;
  } catch (error) {
    console.error('Error accepting friend request:', error);
    throw error;
  }
};

/**
 * Decline a friend request
 * @param {string} requestId - ID of the friend request to decline
 * @returns {Promise<boolean>} Success status
 */
export const declineFriendRequest = async (requestId) => {
  try {
    console.log(`Declining friend request with ID: ${requestId}`);
    const requestRef = doc(db, 'friendRequests', requestId);
    await updateDoc(requestRef, { status: 'declined' });
    console.log(`Friend request ${requestId} declined successfully`);
    return true;
  } catch (error) {
    console.error('Error declining friend request:', error);
    throw error;
  }
};

/**
 * Get a list of user's friends with their profiles
 * @param {string} userId - User ID to get friends for
 * @returns {Promise<Array>} Array of friend profiles
 */
export const getUserFriends = async (userId) => {
  try {
    console.log(`Getting friends for user ${userId}`);
    const friendsQuery = query(
      collection(db, 'userFriends'),
      where('userId', '==', userId)
    );
    
    const snapshot = await getDocs(friendsQuery);
    const friendIds = snapshot.docs.map(doc => doc.data().friendId);
    console.log(`Found ${friendIds.length} friend IDs`);
    
    // Get the user profiles for these friends
    const friendProfiles = [];
    for (const friendId of friendIds) {
      // Get user profile from the getUserProfile function or directly
      const userDocRef = doc(db, 'userProfiles', friendId);
      const userDoc = await getDoc(userDocRef);
      
      if (userDoc.exists()) {
        friendProfiles.push({
          id: friendId,
          ...userDoc.data()
        });
      }
    }
    
    console.log(`Returning ${friendProfiles.length} friend profiles`);
    return friendProfiles;
  } catch (error) {
    console.error('Error getting user friends:', error);
    throw error;
  }
};

/**
 * Get pending friend requests for a user
 * @param {string} userId - User ID to get pending requests for
 * @returns {Promise<Array>} Array of pending friend requests
 */
export const getPendingFriendRequests = async (userId) => {
  try {
    console.log(`Getting pending friend requests for user ${userId}`);
    const requestsQuery = query(
      collection(db, 'friendRequests'),
      where('recipientId', '==', userId),
      where('status', '==', 'pending')
    );
    
    const snapshot = await getDocs(requestsQuery);
    const requests = [];
    
    for (const docSnapshot of snapshot.docs) {
      const request = docSnapshot.data();
      
      // Get sender profile
      const senderDocRef = doc(db, 'userProfiles', request.senderId);
      const senderDoc = await getDoc(senderDocRef);
      const senderProfile = senderDoc.exists() ? senderDoc.data() : null;
      
      requests.push({
        id: docSnapshot.id,
        ...request,
        sender: senderProfile
      });
    }
    
    console.log(`Found ${requests.length} pending friend requests`);
    return requests;
  } catch (error) {
    console.error('Error getting friend requests:', error);
    throw error;
  }
};
