import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface TabsVisibilityContextProps {
  hiddenTabs: string[];
  toggleTabVisibility: (tabId: string) => Promise<void>;
  isTabHidden: (tabId: string) => boolean;
  setAllTabsVisible: () => Promise<void>;
}

const TabsVisibilityContext = createContext<TabsVisibilityContextProps | undefined>(undefined);

export const TabsVisibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hiddenTabs, setHiddenTabs] = useState<string[]>([]);

  // Load hidden tabs from AsyncStorage on component mount
  useEffect(() => {
    const loadHiddenTabs = async () => {
      try {
        const savedHiddenTabs = await AsyncStorage.getItem('hiddenTabs');
        if (savedHiddenTabs) {
          setHiddenTabs(JSON.parse(savedHiddenTabs));
        }
      } catch (error) {
        console.error('Error loading hidden tabs:', error);
      }
    };
    
    loadHiddenTabs();
  }, []);

  // Toggle visibility of a tab
  const toggleTabVisibility = async (tabId: string) => {
    try {
      // Create a new array with the updated hidden tabs
      const updatedHiddenTabs = hiddenTabs.includes(tabId)
        ? hiddenTabs.filter(id => id !== tabId)
        : [...hiddenTabs, tabId];
      
      // Save to state and AsyncStorage
      setHiddenTabs(updatedHiddenTabs);
      await AsyncStorage.setItem('hiddenTabs', JSON.stringify(updatedHiddenTabs));
      
      // Optional: Add haptic feedback when a tab's visibility changes
      try {
        const Haptics = require('expo-haptics');
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (e) {
        // Silently fail if Haptics is not available
      }
    } catch (error) {
      console.error('Error toggling tab visibility:', error);
    }
  };

  // Check if a tab is hidden
  const isTabHidden = (tabId: string) => {
    return hiddenTabs.includes(tabId);
  };

  // Set all tabs to visible
  const setAllTabsVisible = async () => {
    try {
      setHiddenTabs([]);
      await AsyncStorage.setItem('hiddenTabs', JSON.stringify([]));
    } catch (error) {
      console.error('Error setting all tabs visible:', error);
    }
  };

  return (
    <TabsVisibilityContext.Provider value={{ 
      hiddenTabs, 
      toggleTabVisibility, 
      isTabHidden,
      setAllTabsVisible 
    }}>
      {children}
    </TabsVisibilityContext.Provider>
  );
};

// Hook to use the context
export const useTabsVisibility = () => {
  const context = useContext(TabsVisibilityContext);
  if (context === undefined) {
    throw new Error('useTabsVisibility must be used within a TabsVisibilityProvider');
  }
  return context;
};
