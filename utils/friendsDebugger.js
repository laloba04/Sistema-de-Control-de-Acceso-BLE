// Utility file to debug exports from firestore.js
import * as firestoreModule from '../firebase/firestore';

// Log all available exports
console.log('Available exports from firestore.js:');
console.log(Object.keys(firestoreModule));

// Check specific functions
console.log('acceptFriendRequest function available:', typeof firestoreModule.acceptFriendRequest);
console.log('declineFriendRequest function available:', typeof firestoreModule.declineFriendRequest);
console.log('sendFriendRequest function available:', typeof firestoreModule.sendFriendRequest);
console.log('getUserFriends function available:', typeof firestoreModule.getUserFriends);

// Export a function to test the functionality directly
export const testAcceptFriendRequest = async (requestId) => {
  try {
    console.log(`Testing acceptFriendRequest with ID: ${requestId}`);
    if (typeof firestoreModule.acceptFriendRequest !== 'function') {
      console.error('acceptFriendRequest is not a function!');
      return { success: false, error: 'Function not available' };
    }
    
    const result = await firestoreModule.acceptFriendRequest(requestId);
    console.log('Result:', result);
    return { success: true, result };
  } catch (error) {
    console.error('Error testing acceptFriendRequest:', error);
    return { success: false, error: error.message };
  }
};
