// Friend Request CLI test tool
// Used for direct testing of friend request functionality

// Import directly from our new dedicated service
const { 
  acceptFriendRequest, 
  getPendingFriendRequests, 
  getUserFriends 
} = require('./firebase/friendService');

// Simple test function to accept a friend request directly
async function testAcceptFriendRequest(requestId) {
  console.log('====================================');
  console.log(`Testing accepting friend request: ${requestId}`);
  console.log('====================================');
  
  try {
    const result = await acceptFriendRequest(requestId);
    console.log('Result:', result);
    return result;
  } catch (error) {
    console.error('Error accepting friend request:', error);
    return false;
  }
}

// Function to get pending requests for a user
async function testGetPendingRequests(userId) {
  console.log('====================================');
  console.log(`Getting pending requests for user: ${userId}`);
  console.log('====================================');
  
  try {
    const requests = await getPendingFriendRequests(userId);
    console.log('Found requests:', requests);
    return requests;
  } catch (error) {
    console.error('Error getting pending requests:', error);
    return [];
  }
}

// Parse command line arguments
const args = process.argv.slice(2);
const command = args[0];
const param = args[1];

// CLI command processor
async function runCommand() {
  switch (command) {
    case 'accept':
      if (!param) {
        console.error('Missing request ID parameter');
        process.exit(1);
      }
      await testAcceptFriendRequest(param);
      break;
      
    case 'pending':
      if (!param) {
        console.error('Missing user ID parameter');
        process.exit(1);
      }
      await testGetPendingRequests(param);
      break;
      
    default:
      console.log('Available commands:');
      console.log('  node friend-request-cli.js accept <requestId>');
      console.log('  node friend-request-cli.js pending <userId>');
  }
  
  // Exit after command completes
  process.exit(0);
}

// Run the CLI
runCommand();
