import { db } from './config';
import { 
  collection, 
  getDocs, 
  doc,
  getDoc,
  setDoc,
  query,
  where,
  orderBy
} from 'firebase/firestore';

/**
 * Directly fetches all teams from Firestore without any context or state management
 * This bypasses all the regular code paths for debugging
 */
export const fetchAllTeamsDirectly = async () => {
  try {
    console.log("🔧 DIRECT DB: Fetching all teams directly from Firestore");
    const teamsCollRef = collection(db, 'teams');
    const snapshot = await getDocs(teamsCollRef);
    
    console.log(`🔧 DIRECT DB: Found ${snapshot.docs.length} total teams`);
    
    const allTeams = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    return {
      success: true,
      teams: allTeams
    };
  } catch (error) {
    console.error("🔧 DIRECT DB ERROR fetching teams:", error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Directly fetches teams for a specific user
 */
export const fetchUserTeamsDirectly = async (userId) => {
  try {
    console.log(`🔧 DIRECT DB: Fetching teams for user ${userId}`);
    
    // First check if this user exists in any teams
    const teamsCollRef = collection(db, 'teams');
    const snapshot = await getDocs(teamsCollRef);
    
    console.log(`🔧 DIRECT DB: Found ${snapshot.docs.length} total teams to check`);
    
    // Manually filter for teams where this user is a member
    const userTeams = [];
    
    snapshot.docs.forEach(docSnapshot => {
      const data = docSnapshot.data();
      const team = { id: docSnapshot.id, ...data };
      
      // Check if user is in the members array
      if (data.members && Array.isArray(data.members) && data.members.includes(userId)) {
        console.log(`🔧 DIRECT DB: User is member of team: ${team.id} - ${team.name}`);
        userTeams.push(team);
      }
    });
    
    console.log(`🔧 DIRECT DB: User belongs to ${userTeams.length} teams`);
    
    return {
      success: true,
      teams: userTeams
    };
  } catch (error) {
    console.error("🔧 DIRECT DB ERROR fetching user teams:", error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Create a test team with the specified user as a member
 */
export const createDirectTestTeam = async (userId, userName) => {
  try {
    console.log(`🔧 DIRECT DB: Creating direct test team for user ${userId}`);
    const teamId = `direct-test-${Date.now()}`;
    const teamRef = doc(db, 'teams', teamId);
    
    const teamData = {
      name: `Direct Test Team (${new Date().toLocaleTimeString()})`,
      description: "Created through direct DB access",
      members: [userId],
      createdBy: userId,
      createdByName: userName || 'Direct DB Access',
      memberCount: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    await setDoc(teamRef, teamData);
    console.log(`🔧 DIRECT DB: Team created with ID ${teamId}`);
    
    // Verify team was created by retrieving it
    const teamDoc = await getDoc(teamRef);
    if (teamDoc.exists()) {
      console.log(`🔧 DIRECT DB: Verified team exists: ${teamDoc.id}`);
      return {
        success: true,
        team: { id: teamDoc.id, ...teamDoc.data() }
      };
    } else {
      console.log(`🔧 DIRECT DB: Team verification failed!`);
      return {
        success: false,
        error: "Team verification failed - couldn't retrieve after creation"
      };
    }
  } catch (error) {
    console.error("🔧 DIRECT DB ERROR creating team:", error);
    return {
      success: false, 
      error: error.message
    };
  }
};
