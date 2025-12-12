// Debug utility for Firebase-related issues
import { db, getDoc, doc } from '../firebase/firestore';

// Function to check if acceptFriendRequest is properly exported
export const debugFirebaseFunctions = () => {
  const functions = require('../firebase/firestore');
  
  console.log('=== FIREBASE FUNCTIONS DEBUG ===');
  console.log('Available exports:', Object.keys(functions));
  
  // Check specific functions
  console.log('acceptFriendRequest type:', typeof functions.acceptFriendRequest);
  console.log('declineFriendRequest type:', typeof functions.declineFriendRequest);
  console.log('sendFriendRequest type:', typeof functions.sendFriendRequest);
  
  return {
    exportedFunctions: Object.keys(functions),
    acceptFriendRequestType: typeof functions.acceptFriendRequest
  };
};

// Function to directly test acceptFriendRequest without going through context
export const directAcceptFriendRequest = async (requestId) => {
  try {
    console.log(`Directly accepting friend request: ${requestId}`);
    
    // Import the function dynamically to bypass any potential context issues
    const { acceptFriendRequest } = require('../firebase/firestore');
    
    if (typeof acceptFriendRequest !== 'function') {
      console.error('ERROR: acceptFriendRequest is not a function!');
      return { 
        success: false, 
        error: `acceptFriendRequest is ${typeof acceptFriendRequest}` 
      };
    }
    
    // Check if the request exists first
    try {
      const requestRef = doc(db, 'friendRequests', requestId);
      const requestSnap = await getDoc(requestRef);
      
      if (!requestSnap.exists()) {
        console.error(`Friend request ${requestId} does not exist!`);
        return { success: false, error: 'Friend request not found' };
      }
      
      console.log('Friend request data:', requestSnap.data());
    } catch (error) {
      console.error('Error checking friend request:', error);
    }
    
    // Call the function directly
    const result = await acceptFriendRequest(requestId);
    console.log('Direct acceptFriendRequest result:', result);
    
    return { success: true, result };
  } catch (error) {
    console.error('Error in directAcceptFriendRequest:', error);
    return { 
      success: false, 
      error: error.message,
      stack: error.stack
    };
  }
};
