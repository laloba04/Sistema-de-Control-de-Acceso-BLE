import React, { createContext, useState, useEffect, useContext } from 'react';
import { 
  subscribeToSchedules, 
  getUserTeams,
  addWorkSchedule,
  updateWorkSchedule,
  deleteWorkSchedule,
  doc, 
  setDoc,
  collection,
  getDocs,
  db // Make sure db is properly imported
} from '../firebase/firestore';
import { useAuth } from './AuthContext';

// Create context with default values to prevent undefined errors
const WorkContext = createContext({
  schedules: [],
  teams: [],
  loading: true,
  refreshTeams: () => Promise.resolve([]),
  addSchedule: () => Promise.resolve(false),
  updateSchedule: () => Promise.resolve(false),
  deleteSchedule: () => Promise.resolve(false),
  createDirectTeam: () => Promise.resolve(null),
});

export const WorkProvider = ({ children }) => {
  const { user } = useAuth();
  const [schedules, setSchedules] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);

  // Simplified and more reliable fetch teams function
  const fetchTeams = async () => {
    if (!user) {
      console.log("⚠️ No user available, clearing teams");
      setTeams([]);
      return [];
    }
    
    try {
      console.log(`📋 WORK CONTEXT: Fetching teams for user ${user.uid}`);
      setLoading(true);
      
      // Use direct function to get teams
      console.log(`📋 Getting teams directly for user ${user.uid}`);
      const userTeams = await getUserTeams(user.uid);
      
      console.log(`📋 Got ${userTeams.length} teams for user`);
      setTeams(userTeams);
      setLoading(false);
      
      return userTeams;
    } catch (error) {
      console.error("📋 Error fetching teams:", error);
      setLoading(false);
      return [];
    }
  };

  // Force fetchTeams to run when user changes
  useEffect(() => {
    if (user?.uid) {
      console.log("📋 WORK CONTEXT: User changed, fetching teams");
      fetchTeams();
    } else {
      setTeams([]);
    }
  }, [user?.uid]);

  useEffect(() => {
    let unsubscribe = () => {};
    let timeoutId;
    
    const fetchData = async () => {
      if (user) {
        try {
          // Subscribe to schedules
          unsubscribe = subscribeToSchedules(user.uid, (scheduleData) => {
            console.log(`WorkContext: Received ${scheduleData.length} schedules from Firestore`);
            if (scheduleData.length > 0) {
              console.log('WorkContext: First schedule sample:', JSON.stringify(scheduleData[0], null, 2));
            }
            setSchedules(scheduleData);
          });

          // Fetch teams immediately
          await fetchTeams();
          
        } catch (error) {
          console.error("Error in data fetching:", error);
        } finally {
          // Always set loading to false, even if there was an error
          setLoading(false);
        }
      } else {
        // Reset state when user is not authenticated
        setSchedules([]);
        setTeams([]);
        setLoading(false);
      }
    };

    fetchData();
    
    // Add a safety timeout to ensure loading state is reset after 5 seconds
    timeoutId = setTimeout(() => {
      if (loading) {
        console.log("Loading timeout reached, forcing loading state to false");
        setLoading(false);
      }
    }, 5000);

    return () => {
      if (unsubscribe) unsubscribe();
      clearTimeout(timeoutId);
    };
  }, [user]);

  // Enhanced refreshTeams to ensure it always returns the fetched teams
  const refreshTeams = async (page = 1, limit = 10) => {
    console.log("📋 refreshTeams called, user:", user?.uid);
    if (!user) {
      console.log("📋 No user available, cannot refresh teams");
      return [];
    }
    
    try {
      console.log("📋 Refreshing teams...");
      const result = await fetchTeams();
      console.log(`📋 Teams refresh complete: ${result.length} teams`);
      return result;
    } catch (error) {
      console.error("📋 Error in refreshTeams:", error);
      return [];
    }
  };

  const addSchedule = async (scheduleData) => {
    if (user) {
      try {
        await addWorkSchedule({
          ...scheduleData,
          userId: user.uid,
        });
        return true;
      } catch (error) {
        console.error("Error adding schedule: ", error);
        return false;
      }
    }
    return false;
  };

  const updateSchedule = async (scheduleId, scheduleData) => {
    try {
      await updateWorkSchedule(scheduleId, scheduleData);
      return true;
    } catch (error) {
      console.error("Error updating schedule: ", error);
      return false;
    }
  };

  const deleteSchedule = async (scheduleId) => {
    try {
      await deleteWorkSchedule(scheduleId);
      return true;
    } catch (error) {
      console.error("Error deleting schedule: ", error);
      return false;
    }
  };

  // Add a direct team creation function for debugging
  const createDirectTeam = async (teamName = "Direct Test Team") => {
    if (!user) return null;
    
    try {
      console.log("Creating direct team in WorkContext");
      const teamId = "direct-team-" + Date.now();
      const teamRef = doc(db, 'teams', teamId);
      
      const teamData = {
        name: teamName,
        members: [user.uid],
        createdBy: user.uid,
        createdAt: new Date().toISOString()
      };
      
      await setDoc(teamRef, teamData);
      
      // Immediately add to state
      const newTeam = { id: teamId, ...teamData };
      setTeams(current => [...current, newTeam]);
      
      console.log("Direct team created:", teamId);
      return newTeam;
    } catch (error) {
      console.error("Error creating direct team:", error);
      return null;
    }
  };

  return (
    <WorkContext.Provider value={{ 
      schedules, 
      teams, 
      loading, 
      refreshTeams,
      addSchedule,
      updateSchedule,
      deleteSchedule,
      createDirectTeam
    }}>
      {children}
    </WorkContext.Provider>
  );
};

export const useWork = () => useContext(WorkContext);


