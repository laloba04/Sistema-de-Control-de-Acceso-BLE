// filepath: /home/diego/Escritorio/my-firebase-expo-app/app/access-logs.tsx
import React, { useContext, useState, useEffect } from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import AccessContext from '../context/AccessContext';
import { ThemedView } from '../components/ThemedView';
import { ThemedText } from '../components/ThemedText';
import { useThemeColor } from '../hooks/useThemeColor';

interface AccessLog {
  id?: string;
  type: 'entry' | 'exit';
  timestamp: Date | { toDate: () => Date };
  location?: string;
}

export default function AccessLogsScreen() {
  const { fetchAccessLogs, accessLogs, isLoading } = useContext(AccessContext);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [filterActive, setFilterActive] = useState(false);
  
  const tintColor = useThemeColor({ light: '#2f95dc', dark: '#fff' }, 'tint');
  const cardBackground = useThemeColor({ light: '#fff', dark: '#333' }, 'background');
  const borderColor = useThemeColor({ light: '#e0e0e0', dark: '#444' }, 'background');

  useEffect(() => {
    loadAccessLogs();
  }, []);

  const loadAccessLogs = async (date: Date | null = null) => {
    await fetchAccessLogs(date);
  };

  // Add correct type definitions for DateTimePicker event and selectedDate
  const onDateChange = (event: any, selectedDate: Date | undefined) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setSelectedDate(selectedDate);
      setFilterActive(true);
      loadAccessLogs(selectedDate);
    }
  };

  const clearDateFilter = () => {
    setFilterActive(false);
    loadAccessLogs();
  };

  const formatDate = (timestamp: Date | { toDate: () => Date } | null) => {
    if (!timestamp) return 'Unknown';
    
    const date = timestamp instanceof Date ? timestamp : timestamp.toDate();
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric', 
      month: 'short', 
      day: 'numeric'
    });
  };

  const formatTime = (timestamp: Date | { toDate: () => Date } | null) => {
    if (!timestamp) return '';
    
    const date = timestamp instanceof Date ? timestamp : timestamp.toDate();
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderItem = ({ item }: { item: AccessLog }) => {
    const isEntry = item.type === 'entry';
    const iconName = isEntry ? 'log-in-outline' : 'log-out-outline';
    const iconColor = isEntry ? '#4CAF50' : '#F44336';
    
    return (
      <View style={[styles.logItem, { backgroundColor: cardBackground, borderColor }]}>
        <View style={styles.logIconContainer}>
          <Ionicons name={iconName} size={24} color={iconColor} />
        </View>
        <View style={styles.logContent}>
          <ThemedText style={styles.logType}>
            {isEntry ? 'Entry' : 'Exit'}
          </ThemedText>
          <ThemedText style={styles.logDescription}>
            {item.location || 'Main Building'}
          </ThemedText>
          <View style={styles.logTimeContainer}>
            <ThemedText style={styles.logDate}>
              {formatDate(item.timestamp)}
            </ThemedText>
            <ThemedText style={styles.logTime}>
              {formatTime(item.timestamp)}
            </ThemedText>
          </View>
        </View>
      </View>
    );
  };

  return (
    <ThemedView style={styles.container}>
      <StatusBar style="auto" />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={tintColor} />
        </TouchableOpacity>
        <ThemedText style={styles.headerTitle}>Access Logs</ThemedText>
        <View style={{ width: 24 }} />
      </View>
      
      <View style={styles.filterContainer}>
        <TouchableOpacity 
          style={[styles.datePickerButton, { borderColor }]}
          onPress={() => setShowDatePicker(true)}
        >
          <Ionicons name="calendar" size={20} color={tintColor} />
          <ThemedText style={styles.datePickerButtonText}>
            {filterActive 
              ? formatDate(selectedDate)
              : 'All Activity'
            }
          </ThemedText>
        </TouchableOpacity>
        
        {filterActive && (
          <TouchableOpacity 
            style={styles.clearFilterButton}
            onPress={clearDateFilter}
          >
            <Ionicons name="close-circle" size={20} color={tintColor} />
          </TouchableOpacity>
        )}
      </View>
      
      {showDatePicker && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display="default"
          onChange={onDateChange}
          maximumDate={new Date()}
        />
      )}
      
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={tintColor} />
        </View>
      ) : accessLogs.length > 0 ? (
        <FlatList
          data={accessLogs}
          renderItem={renderItem}
          keyExtractor={(item, index) => item.id || `log-${index}`}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <View style={styles.emptyContainer}>
          <Ionicons name="document-text-outline" size={80} color="#ccc" />
          <ThemedText style={styles.emptyText}>
            No access logs found
          </ThemedText>
          <ThemedText style={styles.emptySubText}>
            {filterActive ? 'Try selecting a different date' : 'Your access history will appear here'}
          </ThemedText>
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  filterContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderWidth: 1,
    borderRadius: 8,
    flex: 1,
  },
  datePickerButtonText: {
    marginLeft: 8,
    fontSize: 16,
  },
  clearFilterButton: {
    padding: 8,
    marginLeft: 8,
  },
  listContainer: {
    paddingBottom: 16,
  },
  logItem: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  logIconContainer: {
    marginRight: 16,
    justifyContent: 'center',
  },
  logContent: {
    flex: 1,
  },
  logType: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  logDescription: {
    fontSize: 16,
    marginBottom: 8,
  },
  logTimeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  logDate: {
    fontSize: 14,
    opacity: 0.7,
  },
  logTime: {
    fontSize: 14,
    opacity: 0.7,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 16,
  },
  emptySubText: {
    fontSize: 14,
    opacity: 0.7,
    marginTop: 8,
    textAlign: 'center',
  },
});