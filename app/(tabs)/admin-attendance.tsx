import React from 'react';
import { StyleSheet, View, Text, ScrollView } from 'react-native';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { Stack } from 'expo-router';
import { useAuth } from '@/context/AuthContext';

// Admin attendance screen - shows attendance reports for all employees
export default function AdminAttendanceScreen() {
  const { user } = useAuth();

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Attendance Management', headerLargeTitle: true }} />
      <ScrollView style={styles.scrollView}>
        <ThemedText type="title" style={styles.title}>Admin Attendance Management</ThemedText>
        <ThemedView style={styles.card}>
          <ThemedText style={styles.cardTitle}>Attendance Overview</ThemedText>
          <ThemedText>This panel allows administrators to view and manage attendance records.</ThemedText>
        </ThemedView>
        
        {/* Placeholder content - to be implemented */}
        <ThemedView style={styles.card}>
          <ThemedText style={styles.cardTitle}>Department Reports</ThemedText>
          <ThemedText>Department attendance statistics will appear here.</ThemedText>
        </ThemedView>
        
        <ThemedView style={styles.card}>
          <ThemedText style={styles.cardTitle}>Individual Reports</ThemedText>
          <ThemedText>Individual employee attendance reports will appear here.</ThemedText>
        </ThemedView>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  scrollView: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
});