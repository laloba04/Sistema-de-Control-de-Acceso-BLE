import React, { createContext, useState, useEffect, useContext } from 'react';
import { useAuth } from './AuthContext';
import { 
  getUserFriends, 
  getPendingFriendRequests, 
  acceptFriendRequest, 
  declineFriendRequest 
} from '../firebase/friendService';

const FriendContext = createContext({
  friends: [],
  pendingRequests: [],
  loading: true,
  loadingFriends: false,
  refreshFriends: () => Promise.resolve(),
  refreshRequests: () => Promise.resolve(), // Changed to match components
  acceptRequest: (requestId) => Promise.resolve(),
  declineRequest: (requestId) => Promise.resolve(),
});

export const FriendProvider = ({ children }) => {
  const [friends, setFriends] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    if (user?.uid) {
      refreshFriends();
      refreshRequests(); // Updated to use the renamed function
    } else {
      setFriends([]);
      setPendingRequests([]);
    }
  }, [user?.uid]);

  const refreshFriends = async () => {
    if (!user?.uid) return [];
    
    setLoadingFriends(true);
    try {
      const fetchedFriends = await getUserFriends(user.uid);
      setFriends(fetchedFriends);
      return fetchedFriends; // Return for components that need the results
    } catch (error) {
      console.error("Error fetching friends:", error);
      return [];
    } finally {
      setLoading(false);
      setLoadingFriends(false);
    }
  };

  // Renamed from refreshPendingRequests to refreshRequests for consistency
  const refreshRequests = async () => {
    if (!user?.uid) return [];
    
    try {
      const fetchedRequests = await getPendingFriendRequests(user.uid);
      setPendingRequests(fetchedRequests);
      return fetchedRequests; // Return for components that need the results
    } catch (error) {
      console.error("Error fetching pending requests:", error);
      return [];
    }
  };

  const acceptRequest = async (requestId) => {
    try {
      console.log(`FriendContext: Accepting request with ID: ${requestId}`);
      // Add additional debugging
      if (!requestId) {
        console.error("No requestId provided to acceptRequest");
        return false;
      }
      
      // Try-catch with better error handling
      try {
        await acceptFriendRequest(requestId);
        console.log("Friend request accepted successfully via acceptFriendRequest");
      } catch (acceptError) {
        console.error("Error in acceptFriendRequest:", acceptError);
        throw acceptError; // Rethrow to be caught by outer try-catch
      }
      
      // Actualizar listas locales
      await refreshRequests(); // Updated reference
      await refreshFriends();
      return true;
    } catch (error) {
      console.error("Error accepting friend request:", error);
      // Show more detailed error information
      console.error("Error details:", {
        name: error.name,
        message: error.message,
        stack: error.stack
      });
      return false;
    }
  };

  const declineRequest = async (requestId) => {
    try {
      await declineFriendRequest(requestId);
      // Actualizar lista de solicitudes pendientes
      await refreshRequests(); // Updated reference
      return true;
    } catch (error) {
      console.error("Error declining friend request:", error);
      return false;
    }
  };

  return (
    <FriendContext.Provider
      value={{
        friends,
        pendingRequests,
        loading,
        loadingFriends,
        refreshFriends,
        refreshRequests,
        acceptRequest,
        declineRequest,
      }}
    >
      {children}
    </FriendContext.Provider>
  );
};

export const useFriends = () => useContext(FriendContext);
