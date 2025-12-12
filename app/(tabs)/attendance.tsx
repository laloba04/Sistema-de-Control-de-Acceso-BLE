import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert, 
  RefreshControl, 
  View, 
  Dimensions,
  Animated,
  TextInput
} from 'react-native';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { Stack } from 'expo-router';
import { FontAwesome, AntDesign, MaterialIcons, Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/context/AuthContext';
import { db } from '../../firebase/config';
import { 
  collection, 
  query, 
  where, 
  orderBy, 
  limit, 
  getDocs, 
  doc, 
  getDoc 
} from 'firebase/firestore';
import { useThemeColor } from '@/hooks/useThemeColor';
import { LineChart, BarChart } from 'react-native-chart-kit';

// Define a type for attendance records
interface AttendanceRecord {
  date: string;
  checkIn: string;
  checkOut: string | null;
  duration: string | null;
}

// Define the structure of a Firestore access log
interface AccessLog {
  id: string;
  user_id: string;
  device_mac: string;
  event_type: 'entry' | 'exit';
  timestamp: {
    toDate: () => Date;
  };
  date: string;
  time: string;
  duration_seconds?: number;
  // Additional fields that might be present
  [key: string]: any;
}

// Define a summary structure
interface AttendanceSummary {
  totalDays: number;
  completedDays: number;
  pendingDays: number;
  totalHours: number;
  averageHoursPerDay: number;
}

// Define view mode type
type ViewMode = 'weekly' | 'monthly';

// Regular user attendance screen - shows personal attendance records
export default function AttendanceScreen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<AttendanceRecord[]>([]);
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [currentWeek, setCurrentWeek] = useState(0); // Week index in the current month
  const [viewMode, setViewMode] = useState<ViewMode>('monthly');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  
  // Animation for skeleton loading
  const shimmerValue = useRef(new Animated.Value(0)).current;
  
  // Get theme colors
  const primaryColor = useThemeColor({ light: '#007BFF', dark: '#0A84FF' }, 'tint');
  const backgroundColor = useThemeColor({ light: '#f8f9fa', dark: '#1c1c1e' }, 'background');
  const successColor = '#4CAF50';
  const warningColor = '#FF9500';
  const dangerColor = '#FF3B30';
  const textColor = useThemeColor({ light: '#000', dark: '#fff' }, 'text');
  const subtleColor = useThemeColor({ light: '#8E8E93', dark: '#8E8E93' }, 'tabIconDefault');
  
  // Create shimmer animation
  useEffect(() => {
    if (loading) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerValue, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: false,
          }),
          Animated.timing(shimmerValue, {
            toValue: 0,
            duration: 1000,
            useNativeDriver: false,
          }),
        ])
      ).start();
    } else {
      shimmerValue.setValue(0);
    }
    
    return () => {
      shimmerValue.setValue(0);
    };
  }, [loading, shimmerValue]);

  // Function to format duration from seconds to "Xh Ym" format
  const formatDuration = (durationSeconds: number): string => {
    if (!durationSeconds) return 'N/A';
    
    const hours = Math.floor(durationSeconds / 3600);
    const minutes = Math.floor((durationSeconds % 3600) / 60);
    
    return `${hours}h ${minutes}m`;
  };
  
  // Function to format date in a more readable format
  const formatDate = (dateString: string): string => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('es-ES', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      });
    } catch (error) {
      return dateString;
    }
  };

  // Get day name from date string
  const getDayName = (dateString: string): string => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', { weekday: 'short' });
    } catch (error) {
      return '';
    }
  };

  // Get day number from date string
  const getDayNumber = (dateString: string): string => {
    try {
      const date = new Date(dateString);
      return date.getDate().toString();
    } catch (error) {
      return '';
    }
  };

  // Function to process access logs into attendance records
  const processAccessLogs = (logs: AccessLog[]): AttendanceRecord[] => {
    // Group logs by date
    const logsByDate = logs.reduce((acc: Record<string, AccessLog[]>, log: AccessLog) => {
      const date = log.date;
      if (!acc[date]) {
        acc[date] = [];
      }
      acc[date].push(log);
      return acc;
    }, {} as Record<string, AccessLog[]>);

    // Create attendance records from logs
    const records: AttendanceRecord[] = [];
    
    Object.keys(logsByDate).forEach(date => {
      // Get all logs for this date
      const dateEvents = logsByDate[date];
      
      // Get entry and exit events
      const entryEvent = dateEvents.find(event => event.event_type === 'entry');
      const exitEvent = dateEvents.find(event => event.event_type === 'exit');
      
      if (entryEvent) {
        records.push({
          date,
          checkIn: entryEvent.time,
          checkOut: exitEvent ? exitEvent.time : null,
          duration: exitEvent && exitEvent.duration_seconds 
            ? formatDuration(exitEvent.duration_seconds) 
            : null
        });
      }
    });
    
    // Sort by date, most recent first
    return records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  };

  // Calculate attendance summary for the month
  const calculateSummary = (records: AttendanceRecord[]): AttendanceSummary => {
    const totalDays = records.length;
    const completedDays = records.filter(r => r.checkOut !== null).length;
    const pendingDays = totalDays - completedDays;
    
    // Calculate total hours (only from completed records with duration)
    let totalSeconds = 0;
    records.forEach(record => {
      if (record.duration && record.checkOut) {
        // Parse from format like "5h 30m" to seconds
        const durationParts = record.duration.split(' ');
        const hours = parseInt(durationParts[0]) || 0;
        const minutes = parseInt(durationParts[1]) || 0;
        totalSeconds += (hours * 3600) + (minutes * 60);
      }
    });
    
    const totalHours = Math.round((totalSeconds / 3600) * 10) / 10; // Round to 1 decimal
    const averageHoursPerDay = completedDays > 0 
      ? Math.round((totalHours / completedDays) * 10) / 10 
      : 0;
    
    return {
      totalDays,
      completedDays,
      pendingDays,
      totalHours,
      averageHoursPerDay
    };
  };

  // Fetch real attendance data
  const fetchAttendanceRecords = async () => {
    setLoading(true);
    try {
      if (user?.uid) {
        let startTime: number, endTime: number;
        
        if (viewMode === 'monthly') {
          // Filter data for the selected month/year
          startTime = new Date(currentYear, currentMonth, 1).getTime();
          endTime = new Date(currentYear, currentMonth + 1, 0).getTime();
        } else {
          // Filter data for the selected week
          const { start, end } = getWeekDates();
          startTime = start.getTime();
          endTime = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59).getTime();
        }
        
        // Get user access logs directly from Firestore
        const userAccessLogs = await fetchUserAccessLogs(user.uid, 100);
        
        // Filter logs by date
        const filteredLogs = userAccessLogs.filter((log: AccessLog) => {
          if (!log.timestamp) return false;
          
          const logTime = log.timestamp.toDate().getTime();
          return logTime >= startTime && logTime <= endTime;
        });
        
        const records = processAccessLogs(filteredLogs);
        setAttendanceRecords(records);
        setFilteredRecords(records); // Initialize filtered records
      }
    } catch (error) {
      console.error('Error fetching attendance records:', error);
      Alert.alert('Error', 'Failed to fetch attendance records');
    } finally {
      setLoading(false);
    }
  };
  
  // Function to fetch user access logs directly from Firestore
  const fetchUserAccessLogs = async (userId: string, limitCount: number = 50): Promise<AccessLog[]> => {
    try {
      // First, get the user's MAC address - using direct document access
      const userProfileRef = doc(db, 'userProfiles', userId);
      const userDoc = await getDoc(userProfileRef);
      
      if (!userDoc.exists() || !userDoc.data().macAddress) {
        console.log('User has no registered device');
        return [];
      }
      
      const macAddress = userDoc.data().macAddress.toUpperCase();
      
      // Query access_logs collection
      const q = query(
        collection(db, 'access_logs'),
        where('device_mac', '==', macAddress),
        orderBy('timestamp', 'desc'),
        limit(limitCount)
      );
      
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        user_id: userId // Ensure user_id is present
      })) as AccessLog[];
    } catch (error) {
      console.error('Error fetching user access logs:', error);
      return [];
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchAttendanceRecords();
    setRefreshing(false);
  };

  useEffect(() => {
    if (currentMonth === undefined) {
      setCurrentMonth(new Date().getMonth());
    }
    if (currentYear === undefined) {
      setCurrentYear(new Date().getFullYear());
    }
    if (currentWeek === undefined) {
      setCurrentWeek(getCurrentWeekNumber());
    }
    
    fetchAttendanceRecords();
  }, [currentMonth, currentYear, currentWeek, viewMode, user]);

  const formatMonth = () => {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June', 
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return `${monthNames[currentMonth]} ${currentYear}`;
  };
  
  const formatWeek = () => {
    const { start, end } = getWeekDates();
    const startDay = start.getDate();
    const endDay = end.getDate();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June', 
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    
    if (start.getMonth() === end.getMonth()) {
      return `${startDay} - ${endDay} ${monthNames[start.getMonth()]}`;
    } else {
      return `${startDay} ${monthNames[start.getMonth()]} - ${endDay} ${monthNames[end.getMonth()]}`;
    }
  };

  const handlePreviousMonth = () => {
    if (viewMode === 'monthly') {
      if (currentMonth === 0) {
        setCurrentMonth(11);
        setCurrentYear(currentYear - 1);
      } else {
        setCurrentMonth(currentMonth - 1);
      }
    } else {
      // Weekly mode - go to previous week
      if (currentWeek > 0) {
        setCurrentWeek(currentWeek - 1);
      } else if (currentMonth > 0) {
        // Go to previous month, last week
        setCurrentMonth(currentMonth - 1);
        const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();
        const weeksInPrevMonth = Math.ceil(daysInPrevMonth / 7);
        setCurrentWeek(weeksInPrevMonth - 1);
      } else {
        // Go to previous year, December, last week
        setCurrentYear(currentYear - 1);
        setCurrentMonth(11);
        const daysInDec = 31;
        const weeksInDec = Math.ceil(daysInDec / 7);
        setCurrentWeek(weeksInDec - 1);
      }
    }
  };

  const handleNextMonth = () => {
    if (viewMode === 'monthly') {
      if (currentMonth === 11) {
        setCurrentMonth(0);
        setCurrentYear(currentYear + 1);
      } else {
        setCurrentMonth(currentMonth + 1);
      }
    } else {
      // Weekly mode - go to next week
      const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
      const weeksInMonth = Math.ceil(daysInMonth / 7);
      
      if (currentWeek < weeksInMonth - 1) {
        setCurrentWeek(currentWeek + 1);
      } else if (currentMonth < 11) {
        // Go to next month, first week
        setCurrentMonth(currentMonth + 1);
        setCurrentWeek(0);
      } else {
        // Go to next year, January, first week
        setCurrentYear(currentYear + 1);
        setCurrentMonth(0);
        setCurrentWeek(0);
      }
    }
  };
  
  // Toggle between weekly and monthly view
  const toggleViewMode = () => {
    setViewMode(viewMode === 'monthly' ? 'weekly' : 'monthly');
    // Reset week to current week when switching to weekly view
    if (viewMode === 'monthly') {
      setCurrentWeek(getCurrentWeekNumber());
    }
  };
  
  // Create the summary from the attendance records
  const summary = useMemo(() => {
    return calculateSummary(attendanceRecords);
  }, [attendanceRecords]);
  
  // Prepare chart data for attendance visualization
  const getAttendanceChartData = () => {
    // Get screen width for chart sizing
    const screenWidth = Dimensions.get('window').width - 32; // Full width minus padding
    
    if (attendanceRecords.length === 0) {
      // Return default empty data if no records
      return {
        chartData: {
          labels: ['No Data'],
          datasets: [{ data: [0] }],
        },
        screenWidth
      };
    }
    
    // For monthly view - group by weeks
    if (viewMode === 'monthly') {
      // Get days in month
      const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
      
      // Create week labels (Week 1, Week 2, etc.)
      const weekLabels = [];
      const weeklyHours = [];
      
      // Calculate number of weeks in month
      const weeksInMonth = Math.ceil(daysInMonth / 7);
      
      for (let week = 0; week < weeksInMonth; week++) {
        weekLabels.push(`Week ${week + 1}`);
        
        // Get start and end dates for this week
        const weekStart = new Date(currentYear, currentMonth, (week * 7) + 1);
        const weekEnd = new Date(currentYear, currentMonth, Math.min((week + 1) * 7, daysInMonth));
        
        // Filter records for this week
        const weekRecords = attendanceRecords.filter(record => {
          const recordDate = new Date(record.date);
          return recordDate >= weekStart && recordDate <= weekEnd;
        });
        
        // Calculate total hours for this week
        let weekTotalSeconds = 0;
        weekRecords.forEach(record => {
          if (record.duration && record.checkOut) {
            // Parse from format like "5h 30m" to seconds
            const durationParts = record.duration.split(' ');
            const hours = parseInt(durationParts[0]) || 0;
            const minutes = parseInt(durationParts[1]) || 0;
            weekTotalSeconds += (hours * 3600) + (minutes * 60);
          }
        });
        
        const weekTotalHours = Math.round((weekTotalSeconds / 3600) * 10) / 10;
        weeklyHours.push(weekTotalHours);
      }
      
      return {
        chartData: {
          labels: weekLabels,
          datasets: [{ data: weeklyHours }],
        },
        screenWidth
      };
    } else {
      // For weekly view - show daily hours
      const { start, end } = getWeekDates();
      
      // Create array of dates from start to end
      const dayLabels = [];
      const dailyHours = [];
      
      // Calculate number of days between start and end
      const dayCount = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      
      for (let i = 0; i < dayCount; i++) {
        const currentDate = new Date(start);
        currentDate.setDate(start.getDate() + i);
        
        // Format as day of week
        const dayName = currentDate.toLocaleDateString('en-US', { weekday: 'short' });
        dayLabels.push(dayName);
        
        // Format date string to match record.date format
        const dateString = currentDate.toISOString().split('T')[0];
        
        // Find record for this day
        const dayRecord = attendanceRecords.find(record => record.date === dateString);
        
        // Calculate hours for this day
        let dayHours = 0;
        if (dayRecord?.duration && dayRecord.checkOut) {
          const durationParts = dayRecord.duration.split(' ');
          const hours = parseInt(durationParts[0]) || 0;
          const minutes = parseInt(durationParts[1]) || 0;
          dayHours = Math.round(((hours + (minutes / 60)) * 10)) / 10;
        }
        
        dailyHours.push(dayHours);
      }
      
      return {
        chartData: {
          labels: dayLabels,
          datasets: [{ data: dailyHours }],
        },
        screenWidth
      };
    }
  };
  
  // Check if a date is a weekend
  const isWeekend = (dateString: string): boolean => {
    const date = new Date(dateString);
    const day = date.getDay(); // 0 is Sunday, 6 is Saturday
    return day === 0 || day === 6;
  };
  
  // Get week dates for weekly view
  const getWeekDates = (): { start: Date, end: Date } => {
    const monthStart = new Date(currentYear, currentMonth, 1);
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    
    // Calculate start date based on the current week index
    let startDate = new Date(monthStart);
    startDate.setDate(1 + (currentWeek * 7));
    
    // Ensure we don't go beyond the month
    if (startDate.getDate() > daysInMonth) {
      startDate = new Date(currentYear, currentMonth, daysInMonth - 6);
    }
    
    // Calculate end date (start + 6 days)
    let endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + 6);
    
    // If end date is in next month, adjust to last day of current month
    if (endDate.getMonth() !== currentMonth) {
      endDate = new Date(currentYear, currentMonth, daysInMonth);
    }
    
    return { start: startDate, end: endDate };
  };
  
  // Get current week number in the month
  const getCurrentWeekNumber = (): number => {
    const today = new Date();
    if (today.getMonth() !== currentMonth || today.getFullYear() !== currentYear) {
      return 0; // Default to first week if not current month
    }
    
    // Calculate week based on date of month (1-7 = week 0, 8-14 = week 1, etc.)
    return Math.floor((today.getDate() - 1) / 7);
  };
  
  // Filter records based on search query
  const handleSearch = (query: string) => {
    setSearchQuery(query);
    
    if (!query.trim()) {
      // If query is empty, show all records
      setFilteredRecords(attendanceRecords);
      return;
    }
    
    const lowercasedQuery = query.toLowerCase();
    
    // Filter records where date or time matches the query
    const filtered = attendanceRecords.filter(record => {
      // Format full date for searching
      const fullDate = formatDate(record.date).toLowerCase();
      const shortDate = new Date(record.date).toLocaleDateString('es-ES').toLowerCase();
      
      return (
        fullDate.includes(lowercasedQuery) || 
        shortDate.includes(lowercasedQuery) ||
        record.date.includes(lowercasedQuery) ||
        (record.checkIn && record.checkIn.toLowerCase().includes(lowercasedQuery)) ||
        (record.checkOut && record.checkOut.toLowerCase().includes(lowercasedQuery)) ||
        (record.duration && record.duration.toLowerCase().includes(lowercasedQuery))
      );
    });
    
    setFilteredRecords(filtered);
  };
  
  // Set filtered records whenever attendance records change
  useEffect(() => {
    setFilteredRecords(attendanceRecords);
  }, [attendanceRecords]);
  
  // Format record card background based on status and day type
  const getRecordCardStyle = (record: AttendanceRecord) => {
    if (!record.checkOut) {
      return [styles.recordCard, styles.activeRecordCard];
    } else if (isWeekend(record.date)) {
      return [styles.recordCard, styles.weekendRecordCard];
    }
    return [styles.recordCard];
  };

  // Get the start and end dates of the current week
  const getCurrentWeekDates = () => {
    const start = new Date(currentYear, currentMonth, 1 + (currentWeek * 7));
    const end = new Date(currentYear, currentMonth, 7 + (currentWeek * 7));
    return { start, end };
  };

  // Get the attendance records for the current week
  const getWeeklyRecords = () => {
    const { start, end } = getCurrentWeekDates();
    return attendanceRecords.filter(record => {
      const recordDate = new Date(record.date);
      return recordDate >= start && recordDate < end;
    });
  };

  // Calculate the number of weeks in the current month
  const getNumberOfWeeksInMonth = () => {
    const startOfMonth = new Date(currentYear, currentMonth, 1);
    const endOfMonth = new Date(currentYear, currentMonth + 1, 0);
    const totalDays = endOfMonth.getDate();
    const startDay = startOfMonth.getDay(); // Day of the week (0-6) for the 1st day of the month
    const endDay = endOfMonth.getDay(); // Day of the week (0-6) for the last day of the month
    
    // Calculate number of weeks: full weeks + partial week at the start + partial week at the end
    const numberOfWeeks = Math.ceil((totalDays + startDay) / 7);
    return numberOfWeeks;
  };

  // Handle week navigation
  const handlePreviousWeek = () => {
    setCurrentWeek(currentWeek - 1);
  };

  const handleNextWeek = () => {
    setCurrentWeek(currentWeek + 1);
  };

  // Export attendance data to CSV format
  const exportAttendanceData = () => {
    // Only allow export if there are records
    if (attendanceRecords.length === 0) {
      Alert.alert('No Data', 'There are no attendance records to export.');
      return;
    }
    
    // Create CSV header
    let csvContent = 'Date,Day,Check In,Check Out,Duration\n';
    
    // Add each record
    attendanceRecords.forEach(record => {
      const date = new Date(record.date).toLocaleDateString('es-ES');
      const day = getDayName(record.date);
      const checkIn = record.checkIn || 'N/A';
      const checkOut = record.checkOut || 'Not checked out';
      const duration = record.duration || 'In progress';
      
      csvContent += `${date},${day},${checkIn},${checkOut},${duration}\n`;
    });
    
    // Show confirmation with data
    Alert.alert(
      'Export Attendance Data',
      'Your attendance data is ready to export. In a real app, this would save to a file or share via email.',
      [
        { 
          text: 'View Data', 
          onPress: () => {
            Alert.alert('Attendance Data Preview', csvContent.substring(0, 500) + '...');
          } 
        },
        { text: 'Cancel' },
        { 
          text: 'Export', 
          onPress: () => {
            Alert.alert('Success', 'Data exported successfully! (Simulated)');
          } 
        },
      ]
    );
  };
  
  // Render attendance records based on the current view mode
  const renderAttendanceRecords = () => {
    const recordsToShow = searchQuery ? filteredRecords : attendanceRecords;
    
    if (viewMode === 'monthly') {
      return recordsToShow.map((record, index) => (
        <ThemedView key={index} style={getRecordCardStyle(record)}>
          {/* Date column (with day name and number) */}
          <View style={styles.dateColumn}>
            <ThemedText style={styles.dayName}>{getDayName(record.date)}</ThemedText>
            <View style={styles.dayNumberContainer}>
              <ThemedText style={styles.dayNumber}>{getDayNumber(record.date)}</ThemedText>
            </View>
          </View>
          
          {/* Main content */}
          <View style={styles.contentContainer}>
            {/* Status badge */}
            <View style={styles.statusContainer}>
              {!record.checkOut ? (
                <View style={[styles.statusBadge, {backgroundColor: warningColor}]}>
                  <AntDesign name="clockcircle" size={12} color="white" />
                  <ThemedText style={styles.statusText}>Active</ThemedText>
                </View>
              ) : (
                <View style={[styles.completedBadge, {backgroundColor: successColor}]}>
                  <AntDesign name="checkcircle" size={12} color="white" />
                  <ThemedText style={styles.statusText}>Completed</ThemedText>
                </View>
              )}
            </View>
            
            <View style={styles.dateContainer}>
              <ThemedText style={styles.dateText}>{formatDate(record.date)}</ThemedText>
              <ThemedText style={styles.dateSubText}>
                {new Date(record.date).toLocaleDateString('es-ES')}
              </ThemedText>
            </View>
            
            <View style={styles.timeContainer}>
              <View style={styles.timeColumn}>
                <ThemedText style={styles.timeLabel}>Check In</ThemedText>
                <View style={styles.timeValueContainer}>
                  <AntDesign name="login" size={14} color={successColor} style={styles.timeIcon} />
                  <ThemedText style={styles.timeValue}>{record.checkIn}</ThemedText>
                </View>
              </View>
              <View style={styles.timeColumn}>
                <ThemedText style={styles.timeLabel}>Check Out</ThemedText>
                {record.checkOut ? (
                  <View style={styles.timeValueContainer}>
                    <AntDesign name="logout" size={14} color={dangerColor} style={styles.timeIcon} />
                    <ThemedText style={styles.timeValue}>{record.checkOut}</ThemedText>
                  </View>
                ) : (
                  <View style={styles.timeValueContainer}>
                    <AntDesign name="hourglass" size={14} color={warningColor} style={styles.timeIcon} />
                    <ThemedText style={[styles.pendingValue, {color: warningColor}]}>Not checked out</ThemedText>
                  </View>
                )}
              </View>
              <View style={styles.timeColumn}>
                <ThemedText style={styles.timeLabel}>Duration</ThemedText>
                {record.duration ? (
                  <View style={styles.timeValueContainer}>
                    <AntDesign name="clockcircleo" size={14} color={primaryColor} style={styles.timeIcon} />
                    <ThemedText style={styles.timeValue}>{record.duration}</ThemedText>
                  </View>
                ) : (
                  <View style={styles.timeValueContainer}>
                    <AntDesign name="sync" size={14} color={warningColor} style={styles.timeIcon} />
                    <ThemedText style={[styles.pendingValue, {color: warningColor}]}>In progress</ThemedText>
                  </View>
                )}
              </View>
            </View>
          </View>
        </ThemedView>
      ));
    } else if (viewMode === 'weekly') {
      const weeklyRecords = getWeeklyRecords();
      
      return weeklyRecords.length > 0 ? (
        weeklyRecords.map((record, index) => (
          <ThemedView key={index} style={getRecordCardStyle(record)}>
            {/* Date column (with day name and number) */}
            <View style={styles.dateColumn}>
              <ThemedText style={styles.dayName}>{getDayName(record.date)}</ThemedText>
              <View style={styles.dayNumberContainer}>
                <ThemedText style={styles.dayNumber}>{getDayNumber(record.date)}</ThemedText>
              </View>
            </View>
            
            {/* Main content */}
            <View style={styles.contentContainer}>
              {/* Status badge */}
              <View style={styles.statusContainer}>
                {!record.checkOut ? (
                  <View style={[styles.statusBadge, {backgroundColor: warningColor}]}>
                    <AntDesign name="clockcircle" size={12} color="white" />
                    <ThemedText style={styles.statusText}>Active</ThemedText>
                  </View>
                ) : (
                  <View style={[styles.completedBadge, {backgroundColor: successColor}]}>
                    <AntDesign name="checkcircle" size={12} color="white" />
                    <ThemedText style={styles.statusText}>Completed</ThemedText>
                  </View>
                )}
              </View>
              
              <View style={styles.dateContainer}>
                <ThemedText style={styles.dateText}>{formatDate(record.date)}</ThemedText>
                <ThemedText style={styles.dateSubText}>
                  {new Date(record.date).toLocaleDateString('es-ES')}
                </ThemedText>
              </View>
              
              <View style={styles.timeContainer}>
                <View style={styles.timeColumn}>
                  <ThemedText style={styles.timeLabel}>Check In</ThemedText>
                  <View style={styles.timeValueContainer}>
                    <AntDesign name="login" size={14} color={successColor} style={styles.timeIcon} />
                    <ThemedText style={styles.timeValue}>{record.checkIn}</ThemedText>
                  </View>
                </View>
                <View style={styles.timeColumn}>
                  <ThemedText style={styles.timeLabel}>Check Out</ThemedText>
                  {record.checkOut ? (
                    <View style={styles.timeValueContainer}>
                      <AntDesign name="logout" size={14} color={dangerColor} style={styles.timeIcon} />
                      <ThemedText style={styles.timeValue}>{record.checkOut}</ThemedText>
                    </View>
                  ) : (
                    <View style={styles.timeValueContainer}>
                      <AntDesign name="hourglass" size={14} color={warningColor} style={styles.timeIcon} />
                      <ThemedText style={[styles.pendingValue, {color: warningColor}]}>Not checked out</ThemedText>
                    </View>
                  )}
                </View>
                <View style={styles.timeColumn}>
                  <ThemedText style={styles.timeLabel}>Duration</ThemedText>
                  {record.duration ? (
                    <View style={styles.timeValueContainer}>
                      <AntDesign name="clockcircleo" size={14} color={primaryColor} style={styles.timeIcon} />
                      <ThemedText style={styles.timeValue}>{record.duration}</ThemedText>
                    </View>
                  ) : (
                    <View style={styles.timeValueContainer}>
                      <AntDesign name="sync" size={14} color={warningColor} style={styles.timeIcon} />
                      <ThemedText style={[styles.pendingValue, {color: warningColor}]}>In progress</ThemedText>
                    </View>
                  )}
                </View>
              </View>
            </View>
          </ThemedView>
        ))
      ) : (
        <ThemedView style={styles.noRecordsContainer}>
          <View style={styles.emptyStateIcon}>
            <FontAwesome name="calendar-times-o" size={64} color="#ccc" style={styles.noRecordsIcon} />
            <View style={styles.emptyStateBackground} />
          </View>
          <ThemedText style={styles.noRecordsTitle}>No Attendance Records</ThemedText>
          <ThemedText style={styles.noRecordsText}>
            There are no attendance records for the selected week
          </ThemedText>
          <TouchableOpacity 
            style={[styles.refreshButton, {backgroundColor: primaryColor}]} 
            onPress={handleRefresh}
          >
            <ThemedText style={styles.refreshButtonText}>Refresh</ThemedText>
            <AntDesign name="reload1" size={16} color="white" style={{marginLeft: 5}} />
          </TouchableOpacity>
          
          <View style={styles.emptyStateHelp}>
            <ThemedText style={styles.emptyStateHelpTitle}>
              <AntDesign name="infocirlceo" size={14} color={primaryColor} /> How attendance works
            </ThemedText>
            <ThemedText style={styles.emptyStateHelpText}>
              Your attendance is automatically recorded when you check in and out using the system.
            </ThemedText>
          </View>
        </ThemedView>
      );
    }
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'My Attendance', headerLargeTitle: true }} />
      
      {/* View selector and month/week navigation */}
      <ThemedView style={styles.headerControlsContainer}>
        {/* View mode toggle */}
        <TouchableOpacity 
          style={styles.viewModeToggle} 
          onPress={toggleViewMode}
        >
          <View style={styles.viewModeButton}>
            {viewMode === 'monthly' ? (
              <FontAwesome name="calendar" size={16} color={textColor} />
            ) : (
              <MaterialIcons name="date-range" size={16} color={textColor} />
            )}
            <ThemedText style={styles.viewModeText}>
              {viewMode === 'monthly' ? 'Monthly' : 'Weekly'}
            </ThemedText>
            <MaterialIcons name="arrow-drop-down" size={16} color={textColor} />
          </View>
        </TouchableOpacity>
        
        {/* Month/Week selector */}
        <ThemedView style={styles.monthSelector}>
          <TouchableOpacity onPress={handlePreviousMonth} style={styles.monthButton}>
            <FontAwesome name="chevron-left" size={16} color={primaryColor} />
          </TouchableOpacity>
          <ThemedText style={styles.monthTitle}>
            {viewMode === 'monthly' ? formatMonth() : formatWeek()}
          </ThemedText>
          <TouchableOpacity onPress={handleNextMonth} style={styles.monthButton}>
            <FontAwesome name="chevron-right" size={16} color={primaryColor} />
          </TouchableOpacity>
        </ThemedView>
        
        {/* Search toggle button */}
        {attendanceRecords.length > 0 && (
          <TouchableOpacity 
            style={styles.filterButton}
            onPress={() => setShowSearch(!showSearch)}
          >
            <AntDesign name="search1" size={20} color={textColor} />
          </TouchableOpacity>
        )}
      </ThemedView>
      
      {/* Search bar - conditionally shown */}
      {showSearch && !loading && attendanceRecords.length > 0 && (
        <View style={styles.searchContainer}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by date..."
            value={searchQuery}
            onChangeText={handleSearch}
            placeholderTextColor="#999"
          />
          <TouchableOpacity 
            style={styles.filterButton}
            onPress={() => setShowSearch(false)}
          >
            <AntDesign name="close" size={20} color={textColor} />
          </TouchableOpacity>
        </View>
      )}
      
      {loading ? (
        <ThemedView style={styles.loadingContainer}>
          {/* Skeleton loading UI */}
          {[1, 2, 3].map((_, index) => {
            // Create different animation delays for each card
            const animationDelay = index * 0.15;
            const interpolatedBackground = shimmerValue.interpolate({
              inputRange: [0, 1],
              outputRange: ['#f0f0f0', '#e0e0e0']
            });
            
            return (
              <Animated.View 
                key={index}
                style={[
                  styles.skeletonCard,
                  { backgroundColor: interpolatedBackground }
                ]}
              >
                <View style={styles.skeletonHeader}>
                  <Animated.View 
                    style={[
                      styles.skeletonBadge,
                      { opacity: Animated.add(0.5, Animated.multiply(shimmerValue, 0.5)) }
                    ]} 
                  />
                  <Animated.View 
                    style={[
                      styles.skeletonTitle,
                      { opacity: Animated.add(0.5, Animated.multiply(shimmerValue, 0.5)) }
                    ]} 
                  />
                </View>
                <View style={styles.skeletonContent}>
                  {[1, 2, 3].map((_, rowIndex) => (
                    <Animated.View 
                      key={rowIndex}
                      style={[
                        styles.skeletonRow,
                        { 
                          opacity: Animated.add(0.5, Animated.multiply(shimmerValue, 0.5)),
                          width: `${85 - (rowIndex * 10)}%`
                        }
                      ]} 
                    />
                  ))}
                </View>
              </Animated.View>
            );
          })}
        </ThemedView>
      ) : (
        <ScrollView 
          style={styles.scrollView}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[primaryColor]}
              tintColor={primaryColor}
            />
          }>
          
          {/* Monthly summary */}
          {attendanceRecords.length > 0 && (
            <ThemedView style={styles.summaryCard}>
              <ThemedText style={styles.summaryTitle}>Monthly Summary</ThemedText>
              
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <ThemedText style={styles.summaryValue}>{summary.totalDays}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Days</ThemedText>
                </View>
                <View style={styles.summaryItem}>
                  <ThemedText style={[styles.summaryValue, {color: successColor}]}>{summary.completedDays}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Completed</ThemedText>
                </View>
                <View style={styles.summaryItem}>
                  <ThemedText style={[styles.summaryValue, {color: warningColor}]}>{summary.pendingDays}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Active</ThemedText>
                </View>
              </View>
              
              <View style={styles.summaryDivider} />
              
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <ThemedText style={styles.summaryValue}>{summary.totalHours}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Total Hours</ThemedText>
                </View>
                <View style={styles.summaryItem}>
                  <ThemedText style={styles.summaryValue}>{summary.averageHoursPerDay}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Avg Hours/Day</ThemedText>
                </View>
                <View style={styles.summaryItem}>
                  <ThemedText style={styles.summaryValue}>{attendanceRecords.length > 0 ? 
                    new Date(attendanceRecords[0].date).getDate() : 0}</ThemedText>
                  <ThemedText style={styles.summaryLabel}>Last Active</ThemedText>
                </View>
              </View>
              
              {/* Progress bar */}
              <View style={styles.progressContainer}>
                <View style={styles.progressBackground}>
                  <View 
                    style={[
                      styles.progressFill, 
                      {
                        width: `${(summary.completedDays / summary.totalDays) * 100}%`,
                        backgroundColor: successColor
                      }
                    ]} 
                  />
                </View>
                <ThemedText style={styles.progressText}>
                  {summary.completedDays} of {summary.totalDays} days completed
                </ThemedText>
              </View>
              
              {/* Attendance chart visualization temporarily removed due to viewManagerResolver issue */}
              {attendanceRecords.length > 1 && (
                <View style={styles.chartContainer}>
                  <ThemedText style={styles.chartTitle}>
                    {viewMode === 'monthly' ? 'Weekly Hours' : 'Daily Hours'}
                  </ThemedText>
                  
                  <View style={styles.chartWrapper}>
                    <View style={{
                      width: getAttendanceChartData().screenWidth,
                      height: 180,
                      backgroundColor: backgroundColor,
                      borderRadius: 16,
                      justifyContent: 'center',
                      alignItems: 'center'
                    }}>
                      <ThemedText style={{fontSize: 16, fontWeight: 'bold'}}>
                        Chart temporarily unavailable
                      </ThemedText>
                      <ThemedText style={{fontSize: 14, marginTop: 8, color: subtleColor, textAlign: 'center'}}>
                        We're working on resolving chart display issues
                      </ThemedText>
                    </View>
                  </View>
                </View>
              )}
              
              {/* Export button */}
              <TouchableOpacity 
                style={styles.exportButton}
                onPress={exportAttendanceData}
              >
                <View style={styles.exportButtonContent}>
                  <AntDesign name="export" size={16} color={primaryColor} />
                  <ThemedText style={styles.exportButtonText}>Export Attendance Data</ThemedText>
                </View>
              </TouchableOpacity>
            </ThemedView>
          )}
          
          {/* Attendance records */}
          {(searchQuery ? filteredRecords : attendanceRecords).length > 0 ? (
            (searchQuery ? filteredRecords : attendanceRecords).map((record, index) => (
              <ThemedView key={index} style={getRecordCardStyle(record)}>
                {/* Date column (with day name and number) */}
                <View style={styles.dateColumn}>
                  <ThemedText style={styles.dayName}>{getDayName(record.date)}</ThemedText>
                  <View style={styles.dayNumberContainer}>
                    <ThemedText style={styles.dayNumber}>{getDayNumber(record.date)}</ThemedText>
                  </View>
                </View>
                
                {/* Main content */}
                <View style={styles.contentContainer}>
                  {/* Status badge */}
                  <View style={styles.statusContainer}>
                    {!record.checkOut ? (
                      <View style={[styles.statusBadge, {backgroundColor: warningColor}]}>
                        <AntDesign name="clockcircle" size={12} color="white" />
                        <ThemedText style={styles.statusText}>Active</ThemedText>
                      </View>
                    ) : (
                      <View style={[styles.completedBadge, {backgroundColor: successColor}]}>
                        <AntDesign name="checkcircle" size={12} color="white" />
                        <ThemedText style={styles.statusText}>Completed</ThemedText>
                      </View>
                    )}
                  </View>
                  
                  <View style={styles.dateContainer}>
                    <ThemedText style={styles.dateText}>{formatDate(record.date)}</ThemedText>
                    <ThemedText style={styles.dateSubText}>
                      {new Date(record.date).toLocaleDateString('es-ES')}
                    </ThemedText>
                  </View>
                  
                  <View style={styles.timeContainer}>
                    <View style={styles.timeColumn}>
                      <ThemedText style={styles.timeLabel}>Check In</ThemedText>
                      <View style={styles.timeValueContainer}>
                        <AntDesign name="login" size={14} color={successColor} style={styles.timeIcon} />
                        <ThemedText style={styles.timeValue}>{record.checkIn}</ThemedText>
                      </View>
                    </View>
                    <View style={styles.timeColumn}>
                      <ThemedText style={styles.timeLabel}>Check Out</ThemedText>
                      {record.checkOut ? (
                        <View style={styles.timeValueContainer}>
                          <AntDesign name="logout" size={14} color={dangerColor} style={styles.timeIcon} />
                          <ThemedText style={styles.timeValue}>{record.checkOut}</ThemedText>
                        </View>
                      ) : (
                        <View style={styles.timeValueContainer}>
                          <AntDesign name="hourglass" size={14} color={warningColor} style={styles.timeIcon} />
                          <ThemedText style={[styles.pendingValue, {color: warningColor}]}>Not checked out</ThemedText>
                        </View>
                      )}
                    </View>
                    <View style={styles.timeColumn}>
                      <ThemedText style={styles.timeLabel}>Duration</ThemedText>
                      {record.duration ? (
                        <View style={styles.timeValueContainer}>
                          <AntDesign name="clockcircleo" size={14} color={primaryColor} style={styles.timeIcon} />
                          <ThemedText style={styles.timeValue}>{record.duration}</ThemedText>
                        </View>
                      ) : (
                        <View style={styles.timeValueContainer}>
                          <AntDesign name="sync" size={14} color={warningColor} style={styles.timeIcon} />
                          <ThemedText style={[styles.pendingValue, {color: warningColor}]}>In progress</ThemedText>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              </ThemedView>
            ))
          ) : (
            <ThemedView style={styles.noRecordsContainer}>
              <View style={styles.emptyStateIcon}>
                <FontAwesome name="calendar-times-o" size={64} color="#ccc" style={styles.noRecordsIcon} />
                <View style={styles.emptyStateBackground} />
              </View>
              <ThemedText style={styles.noRecordsTitle}>No Attendance Records</ThemedText>
              <ThemedText style={styles.noRecordsText}>
                There are no attendance records for the selected period
              </ThemedText>
              <TouchableOpacity 
                style={[styles.refreshButton, {backgroundColor: primaryColor}]} 
                onPress={handleRefresh}
              >
                <ThemedText style={styles.refreshButtonText}>Refresh</ThemedText>
                <AntDesign name="reload1" size={16} color="white" style={{marginLeft: 5}} />
              </TouchableOpacity>
              
              <View style={styles.emptyStateHelp}>
                <ThemedText style={styles.emptyStateHelpTitle}>
                  <AntDesign name="infocirlceo" size={14} color={primaryColor} /> How attendance works
                </ThemedText>
                <ThemedText style={styles.emptyStateHelpText}>
                  Your attendance is automatically recorded when you check in and out using the system.
                </ThemedText>
              </View>
            </ThemedView>
          )}
        </ScrollView>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  headerControlsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  viewModeToggle: {
    paddingHorizontal: 8,
  },
  viewModeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eaeaea',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  viewModeText: {
    fontSize: 14,
    fontWeight: '500',
    marginHorizontal: 5,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  monthButton: {
    padding: 10,
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    minWidth: 150,
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    padding: 16,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  // Skeleton loading UI
  skeletonCard: {
    height: 180,
    backgroundColor: '#f0f0f0',
    borderRadius: 12,
    marginBottom: 12,
    padding: 16,
    overflow: 'hidden',
  },
  skeletonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  skeletonBadge: {
    width: 80,
    height: 24,
    backgroundColor: '#e0e0e0',
    borderRadius: 12,
  },
  skeletonTitle: {
    width: 150,
    height: 24,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
  },
  skeletonContent: {
    flex: 1,
  },
  skeletonRow: {
    height: 30,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginBottom: 10,
  },
  scrollView: {
    flex: 1,
  },
  // Monthly summary card
  summaryCard: {
    marginBottom: 20,
    borderRadius: 12,
    padding: 16,
    backgroundColor: '#f8f9fa',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryValue: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginVertical: 10,
  },
  // Progress bar
  progressContainer: {
    marginTop: 16,
  },
  progressBackground: {
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 4,
  },
  progressFill: {
    height: 8,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  // Attendance record cards
  recordCard: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    marginBottom: 12,
    padding: 0, // Adjusted padding
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row', // Changed to row for side-by-side layout
  },
  activeRecordCard: {
    backgroundColor: '#E8F5E9', // Light green background for active attendance
    borderLeftWidth: 0, // Removed left border in favor of the date column
  },
  weekendRecordCard: {
    backgroundColor: '#F3E5AB', // Light yellow background for weekends
  },
  dateColumn: {
    width: 50,
    backgroundColor: '#f1f1f1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  dayName: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  dayNumberContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e0e0e0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNumber: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  contentContainer: {
    flex: 1,
    padding: 12,
  },
  statusContainer: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 12,
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 12,
  },
  statusText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
    marginLeft: 4,
  },
  dateContainer: {
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingBottom: 8,
  },
  dateText: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  dateSubText: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeColumn: {
    alignItems: 'center',
    flex: 1,
  },
  timeLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  timeValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeIcon: {
    marginRight: 4,
  },
  timeValue: {
    fontSize: 16,
    fontWeight: '500',
  },
  pendingValue: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  noRecordsContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyStateIcon: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  emptyStateBackground: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#f2f2f2',
    opacity: 0.5,
    zIndex: -1,
  },
  noRecordsIcon: {
    marginBottom: 0,
  },
  noRecordsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  noRecordsText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 16,
    textAlign: 'center',
  },
  emptyStateHelp: {
    marginTop: 30,
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    padding: 16,
    width: '90%',
    alignSelf: 'center',
    borderLeftWidth: 3,
    borderLeftColor: '#0A84FF',
  },
  emptyStateHelpTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  emptyStateHelpText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 10,
  },
  refreshButtonText: {
    color: 'white',
    fontWeight: '500',
  },
  // Chart styles
  chartContainer: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  chartTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  chartWrapper: {
    alignItems: 'center',
    borderRadius: 16,
    overflow: 'hidden',
  },
  // Export button
  exportButton: {
    marginTop: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#0A84FF',
    alignSelf: 'center',
  },
  exportButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0A84FF',
    marginLeft: 6,
  },
  // Search and filter styles
  searchContainer: {
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    height: 40,
    backgroundColor: '#f2f2f2',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 14,
  },
  filterButton: {
    marginLeft: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f2f2f2',
  },
});