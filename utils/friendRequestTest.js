// Simple test script for friend requests functionality
import { 
  acceptFriendRequest, 
  declineFriendRequest, 
  getUserFriends, 
  getPendingFriendRequests 
} from './firebase/friendService';

// Test function to directly interact with the friend request system
// This bypasses the React Context and goes directly to the Firebase functions
export async function testFriendRequests(requestId) {
  console.log('=== FRIEND REQUEST TEST ===');
  console.log(`Testing with request ID: ${requestId || 'No ID provided'}`);
  
  try {
    if (!requestId) {
      console.error('No request ID provided');
      return { success: false, error: 'No request ID provided' };
    }
    
    console.log('Attempting to accept friend request...');
    const result = await acceptFriendRequest(requestId);
    console.log('Result:', result);
    
    return { success: true, result };
  } catch (error) {
    console.error('Error in testFriendRequests:', error);
    return { 
      success: false, 
      error: error.message || 'Unknown error',
      stack: error.stack 
    };
  }
}

// Helper to get pending requests for a user
export async function getRequestsForUser(userId) {
  try {
    console.log(`Getting pending requests for user: ${userId}`);
    const requests = await getPendingFriendRequests(userId);
    console.log(`Found ${requests.length} pending requests`);
    return requests;
  } catch (error) {
    console.error('Error getting requests:', error);
    return [];
  }
}

// Helper to get friends for a user
export async function getFriendsForUser(userId) {
  try {
    console.log(`Getting friends for user: ${userId}`);
    const friends = await getUserFriends(userId);
    console.log(`Found ${friends.length} friends`);
    return friends;
  } catch (error) {
    console.error('Error getting friends:', error);
    return [];
  }
}
