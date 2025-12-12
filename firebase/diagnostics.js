import { db } from './config';
import { 
  collection, 
  getDocs, 
  doc,
  getDoc,
  setDoc,
  addDoc,
  serverTimestamp 
} from 'firebase/firestore';

// Direct diagnostic function to list all collections
export const listAllCollections = async () => {
  try {
    console.log("DIAGNOSTIC: Attempting to list collections");
    
    // This is just a workaround since Firebase doesn't directly support listing collections
    // We'll check for known collections
    const collections = ['teams', 'userProfiles', 'workSchedules', 'messages', 'conversations'];
    const results = {};
    
    for (const collName of collections) {
      console.log(`DIAGNOSTIC: Checking collection '${collName}'`);
      try {
        const querySnapshot = await getDocs(collection(db, collName));
        console.log(`DIAGNOSTIC: Found ${querySnapshot.docs.length} documents in '${collName}'`);
        results[collName] = querySnapshot.docs.length;
      } catch (err) {
        console.log(`DIAGNOSTIC: Error accessing collection '${collName}':`, err.message);
        results[collName] = `ERROR: ${err.message}`;
      }
    }
    
    return results;
  } catch (error) {
    console.error("DIAGNOSTIC ERROR:", error);
    return { error: error.message };
  }
};

// Create a test team for the current user
export const createTestTeam = async (userId, userName) => {
  try {
    console.log(`DIAGNOSTIC: Creating test team for user ${userId}`);
    const teamsRef = collection(db, 'teams');
    const teamData = {
      name: "Test Team " + new Date().toLocaleTimeString(),
      description: "Created by diagnostic tool",
      members: [userId],
      createdBy: userId,
      createdByName: userName || 'Diagnostic Tool',
      memberCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const newTeamDoc = await addDoc(teamsRef, teamData);
    console.log(`DIAGNOSTIC: Test team created with ID: ${newTeamDoc.id}`);
    return { success: true, teamId: newTeamDoc.id };
  } catch (error) {
    console.error("DIAGNOSTIC ERROR creating team:", error);
    return { error: error.message };
  }
};

// Get a specific team
export const getTeamById = async (teamId) => {
  try {
    console.log(`DIAGNOSTIC: Getting team by ID: ${teamId}`);
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (!teamDoc.exists()) {
      console.log(`DIAGNOSTIC: Team with ID ${teamId} not found`);
      return { error: 'Team not found' };
    }
    
    console.log(`DIAGNOSTIC: Found team: ${teamDoc.data().name}`);
    return { 
      id: teamDoc.id, 
      ...teamDoc.data() 
    };
  } catch (error) {
    console.error("DIAGNOSTIC ERROR getting team:", error);
    return { error: error.message };
  }
};

// Create a super simple test team with direct approach
export const createSimpleTestTeam = async (userId) => {
  try {
    console.log("SUPER SIMPLE TEST: Creating minimal team record");
    
    // Use direct document creation with a fixed ID for testing
    const testId = "test-team-" + Date.now();
    const teamRef = doc(db, 'teams', testId);
    
    // Minimal data structure - just the absolute essentials
    const simpleData = {
      name: "Simple Team " + new Date().toISOString().substring(11, 19),
      members: [userId],
      createdAt: new Date().toISOString()
    };
    
    console.log("Creating simple fixed-ID team with data:", JSON.stringify(simpleData));
    
    // Use setDoc with merge option for reliability
    await setDoc(teamRef, simpleData);
    console.log("Simple team created successfully with ID:", testId);
    
    return { 
      success: true, 
      teamId: testId, 
      team: simpleData 
    };
  } catch (error) {
    console.error("Error in createSimpleTestTeam:", error);
    return { error: error.message };
  }
};

// Get all teams with detailed debugging
export const getAllTeamsRaw = async () => {
  try {
    console.log("Getting ALL teams without filtering");
    const allTeams = [];
    
    // Get all documents from the teams collection
    const snapshot = await getDocs(collection(db, 'teams'));
    console.log(`Found ${snapshot.docs.length} total team documents`);
    
    // Log detailed info about each team
    snapshot.docs.forEach(doc => {
      const teamData = doc.data();
      const team = { id: doc.id, ...teamData };
      allTeams.push(team);
      
      console.log(`Team ID: ${doc.id}`);
      console.log(`- Name: ${teamData.name || 'unnamed'}`);
      console.log(`- Members: ${JSON.stringify(teamData.members || [])}`);
      console.log(`- Created by: ${teamData.createdBy || 'unknown'}`);
      console.log(`- Created at: ${teamData.createdAt?.toString() || 'unknown'}`);
    });
    
    return allTeams;
  } catch (error) {
    console.error("Error getting all raw teams:", error);
    return [];
  }
};
