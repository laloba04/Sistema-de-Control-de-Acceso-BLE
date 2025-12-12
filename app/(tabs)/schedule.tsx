import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  StyleSheet, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Text, 
  ActivityIndicator,
  RefreshControl,
  Modal,
  Platform,
  TextInput,
  FlatList,
  Alert
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { 
  format, 
  parse, 
  isValid, 
  startOfWeek, 
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  addWeeks,
  addMonths,
  subWeeks,
  subMonths,
  isWithinInterval,
  isToday,
  addDays,
  subDays,
  getWeek,
  differenceInMinutes,
  isSameMonth
} from 'date-fns';
import { es } from 'date-fns/locale';
import { FontAwesome, MaterialIcons, Ionicons, Feather } from '@expo/vector-icons';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useWork } from '@/context/WorkContext';
import { adaptFirestoreWorkSchedule } from '@/utils/adapters';
import { 
  getGroupColor, 
  formatDateRange, 
  getMonthGrid, 
  getRecurrencePattern,
  getMonthName
} from '@/utils/calendarHelpers';

// Define interfaces for schedule data
interface Schedule {
  id: string;
  title?: string;
  groupName?: string;
  groupId?: string;
  startTime: any;
  endTime: any;
  weekDays?: number[];
  location?: string;
  description?: string;
  isRecurring?: boolean;
  [key: string]: any;
}

// Interface for grouped schedules by day
interface SchedulesByDay {
  [key: string]: Schedule[];
}

// Interface for weekly view data
interface WeekData {
  dates: Date[];
  startDate: Date;
  endDate: Date;
  weekNumber: number;
}

// Interface for monthly view data
interface MonthData {
  grid: (Date | null)[][];
  monthDate: Date;
  monthName: string;
  year: number;
}

// Helper function to safely parse dates
const safeParseDate = (dateValue: string | Date | number | any): Date => {
  try {
    // Check if value is undefined/null
    if (!dateValue) {
      console.warn(`Received undefined/null date value`);
      return new Date(); // Return current date as fallback
    }
    
    // If it's already a Date object, return it
    if (dateValue instanceof Date && !isNaN(dateValue.getTime())) return dateValue;
    
    // If it's a Firestore timestamp
    if (dateValue && dateValue.seconds) {
      return new Date(dateValue.seconds * 1000);
    }
    
    // Check if it's a time string like "09:00"
    if (typeof dateValue === 'string' && /^\d{1,2}:\d{2}$/.test(dateValue)) {
      // Create today's date with the specified time
      const [hours, minutes] = dateValue.split(':').map(Number);
      const today = new Date();
      today.setHours(hours, minutes, 0, 0);
      return today;
    }
    
    // Try to create a new Date
    const date = new Date(dateValue);
    
    // Check if the date is valid
    if (isNaN(date.getTime())) {
      console.warn(`Invalid date value: ${dateValue}`);
      // Return current date as fallback
      return new Date();
    }
    
    return date;
  } catch (error) {
    console.error(`Error parsing date: ${dateValue}`, error);
    // Return current date as fallback
    return new Date();
  }
};

// Helper function to format time strings
const formatTimeString = (timeStr: string | Date | any): string => {
  try {
    if (!timeStr) {
      return "--:--";
    }
    
    if (typeof timeStr === 'string' && /^\d{1,2}:\d{2}$/.test(timeStr)) {
      // It's already in the right format, just ensure it's padded correctly
      const [hours, minutes] = timeStr.split(':').map(Number);
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    }
    
    // If it's a Firestore timestamp
    if (timeStr && timeStr.seconds) {
      const date = new Date(timeStr.seconds * 1000);
      return format(date, 'HH:mm');
    }
    
    // Otherwise use the date object formatting
    const date = safeParseDate(timeStr);
    return format(date, 'HH:mm');
  } catch (e) {
    console.error(`Error formatting time: ${timeStr}`, e);
    return "--:--";
  }
};

// Helper to get schedule status
const getScheduleStatus = (schedule: Schedule): 'upcoming' | 'ongoing' | 'completed' => {
  try {
    if (!schedule || !schedule.startTime || !schedule.endTime) {
      return 'upcoming'; // Default status if necessary data is missing
    }
    
    const now = new Date();
    const startTime = safeParseDate(schedule.startTime);
    const endTime = safeParseDate(schedule.endTime);
    
    // Set only the time portion, using today's date
    const todayStart = new Date();
    todayStart.setHours(startTime.getHours(), startTime.getMinutes(), 0, 0);
    
    const todayEnd = new Date();
    todayEnd.setHours(endTime.getHours(), endTime.getMinutes(), 0, 0);
    
    if (now < todayStart) return 'upcoming';
    if (now > todayEnd) return 'completed';
    return 'ongoing';
  } catch (error) {
    console.error('Error determining schedule status:', error);
    return 'upcoming'; // Default to upcoming in case of error
  }
};

// Helper to convert week day numbers to dates for this week
const getActualDatesForWeekDays = (weekDays: number[], weekStartDate: Date): Date[] => {
  // Create a date for each weekday number
  return weekDays.map(dayNum => {
    // Since our week starts with Sunday (0), we can add dayNum days to startOfWeek
    return addDays(weekStartDate, dayNum);
  });
};

export default function ScheduleScreen() {
  const { schedules: workSchedules, loading, refreshTeams } = useWork();
  const [groupedSchedules, setGroupedSchedules] = useState<SchedulesByDay>({});
  const [currentWeek, setCurrentWeek] = useState<WeekData>({
    dates: [],
    startDate: new Date(),
    endDate: new Date(),
    weekNumber: 0
  });
  const [currentMonth, setCurrentMonth] = useState<MonthData>({
    grid: [],
    monthDate: new Date(),
    monthName: '',
    year: new Date().getFullYear()
  });
  const [viewMode, setViewMode] = useState<'week' | 'month' | 'list'>('week');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [quickActionsVisible, setQuickActionsVisible] = useState(false);
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [groups, setGroups] = useState<{ id: string, name: string }[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const router = useRouter();

  // Initialize current week and month on component mount
  useEffect(() => {
    initializeCurrentWeek(new Date());
    initializeCurrentMonth(new Date());
  }, []);

  // Initialize the current week data
  const initializeCurrentWeek = (baseDate: Date) => {
    const start = startOfWeek(baseDate, { weekStartsOn: 0 }); // Sunday as first day
    const end = endOfWeek(baseDate, { weekStartsOn: 0 });
    const datesArray = eachDayOfInterval({ start, end });
    const weekNum = getWeek(baseDate, { weekStartsOn: 0 });
    
    setCurrentWeek({
      dates: datesArray,
      startDate: start,
      endDate: end,
      weekNumber: weekNum
    });
  };

  // Initialize the current month data
  const initializeCurrentMonth = (baseDate: Date) => {
    const monthGrid = getMonthGrid(baseDate);
    
    setCurrentMonth({
      grid: monthGrid,
      monthDate: baseDate,
      monthName: getMonthName(baseDate.getMonth()),
      year: baseDate.getFullYear()
    });
  };

  // Navigate to previous week
  const goToPreviousWeek = () => {
    const newStartDate = subWeeks(currentWeek.startDate, 1);
    initializeCurrentWeek(newStartDate);
  };

  // Navigate to next week
  const goToNextWeek = () => {
    const newStartDate = addWeeks(currentWeek.startDate, 1);
    initializeCurrentWeek(newStartDate);
  };

  // Navigate to previous month
  const goToPreviousMonth = () => {
    const newDate = subMonths(currentMonth.monthDate, 1);
    initializeCurrentMonth(newDate);
  };

  // Navigate to next month
  const goToNextMonth = () => {
    const newDate = addMonths(currentMonth.monthDate, 1);
    initializeCurrentMonth(newDate);
  };

  // Reset to current week/month
  const goToCurrent = () => {
    const today = new Date();
    if (viewMode === 'week') {
      initializeCurrentWeek(today);
    } else if (viewMode === 'month') {
      initializeCurrentMonth(today);
    }
  };

  // Process schedules to group them by day and apply filters
  useEffect(() => {
    // Extract unique groups to build filter options
    const uniqueGroups = new Map();
    workSchedules.forEach((schedule: Schedule) => {
      if (schedule.groupId && schedule.groupName) {
        uniqueGroups.set(schedule.groupId, { id: schedule.groupId, name: schedule.groupName });
      }
    });
    setGroups(Array.from(uniqueGroups.values()));
    
    // Initialize selected groups with all groups if empty
    if (selectedGroups.length === 0 && uniqueGroups.size > 0) {
      setSelectedGroups(Array.from(uniqueGroups.keys()));
    }
    
    // Group schedules by day
    const grouped: SchedulesByDay = {};
    
    // Apply search filter first
    const filteredSchedules = searchQuery 
      ? workSchedules.filter((schedule: Schedule) => {
          const title = schedule.title || schedule.groupName || '';
          const description = schedule.description || '';
          const location = schedule.location || '';
          const searchText = `${title} ${description} ${location}`.toLowerCase();
          return searchText.includes(searchQuery.toLowerCase());
        })
      : workSchedules;
    
    // Now process the filtered schedules
    filteredSchedules.forEach((schedule: Schedule) => {
      try {
        // Apply group filters
        if (selectedGroups.length > 0 && schedule.groupId && !selectedGroups.includes(schedule.groupId)) {
          return; // Skip this schedule as it's filtered out
        }
        
        // For recurring schedules, we need to check if any of the weekdays fall within the current week/month
        if (schedule.isRecurring && schedule.weekDays && schedule.weekDays.length > 0) {
          let relevantDates: Date[] = [];
          
          if (viewMode === 'week') {
            // For week view, get dates within the current week
            relevantDates = getActualDatesForWeekDays(schedule.weekDays, currentWeek.startDate);
          } else {
            // For month view or list, get dates for multiple weeks
            // Start from the beginning of the displayed month
            const startDate = startOfMonth(currentMonth.monthDate);
            const endDate = endOfMonth(currentMonth.monthDate);
            
            // For each week day in the schedule, add all occurrences in the month
            for (let day = new Date(startDate); day <= endDate; day = addDays(day, 1)) {
              if (schedule.weekDays.includes(day.getDay())) {
                relevantDates.push(new Date(day));
              }
            }
          }
          
          // Add a schedule instance for each day it occurs
          relevantDates.forEach(date => {
            const day = format(date, 'yyyy-MM-dd');
            if (!grouped[day]) {
              grouped[day] = [];
            }
            
            // Create a clone of the schedule with this specific date
            const dateSpecificSchedule = {
              ...schedule,
              date, // Add the specific date this schedule occurs on
              actualDate: date
            };
            
            grouped[day].push(dateSpecificSchedule);
          });
        } else {
          // Handle non-recurring schedules
          try {
            if (!schedule.startTime) {
              console.warn(`Schedule ${schedule.id} has no startTime, skipping`);
              return; // Skip schedules without startTime
            }
            
            const startDate = safeParseDate(schedule.startTime);
            const day = format(startDate, 'yyyy-MM-dd');
            if (!grouped[day]) {
              grouped[day] = [];
            }
            grouped[day].push({
              ...schedule,
              date: startDate,
              actualDate: startDate
            });
          } catch (error) {
            console.error(`Error processing non-recurring schedule ${schedule.id}:`, error);
          }
        }
      } catch (error) {
        console.error(`Error processing schedule: ${schedule.id}`, error);
      }
    });
    
    // Sort each day's schedules by start time
    Object.keys(grouped).forEach(day => {
      grouped[day].sort((a, b) => {
        try {
          const timeA = safeParseDate(a.startTime).getHours() * 60 + safeParseDate(a.startTime).getMinutes();
          const timeB = safeParseDate(b.startTime).getHours() * 60 + safeParseDate(b.startTime).getMinutes();
          return timeA - timeB;
        } catch (error) {
          console.error('Error sorting schedules', error);
          return 0;
        }
      });
    });
    
    setGroupedSchedules(grouped);
  }, [workSchedules, currentWeek, currentMonth, selectedGroups, viewMode, searchQuery]);

  // Handle refresh
  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await refreshTeams();
    } catch (error) {
      console.error('Error refreshing schedules:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [refreshTeams]);

  // Format day for display
  const formatDay = (day: string | Date) => {
    try {
      const date = typeof day === 'string' ? safeParseDate(day) : day;
      return format(date, 'EEEE, d MMMM', { locale: es });
    } catch (error) {
      console.error(`Error formatting day: ${day}`, error);
      return typeof day === 'string' ? day : format(day, 'yyyy-MM-dd');
    }
  };

  // Handle add schedule
  const handleAddSchedule = (date?: Date) => {
    if (date) {
      router.push({
        pathname: '/schedule-detail' as any,
        params: { 
          mode: 'create',
          date: format(date, 'yyyy-MM-dd')
        }
      });
    } else {
      router.push('/schedule-detail' as any);
    }
  };

  // Calculate schedule duration in hours and minutes
  const calculateDuration = (startTime: any, endTime: any) => {
    try {
      if (!startTime || !endTime) {
        return "N/A";
      }
      
      const start = safeParseDate(startTime);
      const end = safeParseDate(endTime);
      const diffMinutes = differenceInMinutes(end, start);
      
      const hours = Math.floor(diffMinutes / 60);
      const minutes = diffMinutes % 60;
      
      if (hours === 0) return `${minutes}min`;
      if (minutes === 0) return `${hours}h`;
      return `${hours}h ${minutes}min`;
    } catch (error) {
      console.error('Error calculating duration:', error);
      return "N/A";
    }
  };

  // Toggle a group in the filter
  const toggleGroupFilter = (groupId: string) => {
    if (selectedGroups.includes(groupId)) {
      setSelectedGroups(selectedGroups.filter(id => id !== groupId));
    } else {
      setSelectedGroups([...selectedGroups, groupId]);
    }
  };

  // Select all groups
  const selectAllGroups = () => {
    setSelectedGroups(groups.map(group => group.id));
  };

  // Clear all group selections
  const clearAllGroups = () => {
    setSelectedGroups([]);
  };
  
  // Handle long press on schedule item
  const handleScheduleLongPress = (schedule: Schedule) => {
    setSelectedSchedule(schedule);
    setQuickActionsVisible(true);
  };

  // Clear search and close search bar
  const clearSearch = () => {
    setSearchQuery('');
    setIsSearchVisible(false);
  };

  // Open schedule details
  const openScheduleDetails = (schedule: Schedule) => {
    router.push({
      pathname: '/schedule-detail' as any,
      params: { id: schedule.id }
    });
  };

  // Render a single schedule item
  const renderScheduleItem = (schedule: Schedule, isMonthView: boolean = false) => {
    try {
      if (!schedule) {
        console.warn("Attempted to render null or undefined schedule");
        return null;
      }
      
      const startTime = formatTimeString(schedule.startTime);
      const endTime = formatTimeString(schedule.endTime);
      const duration = calculateDuration(schedule.startTime, schedule.endTime);
      const status = getScheduleStatus(schedule);
      const groupColor = schedule.groupId ? getGroupColor(schedule.groupId) : '#ddd';
    
      // Status colors
      const statusColors = {
        upcoming: '#007BFF',
        ongoing: '#4CAF50',
        completed: '#757575'
      };
    
    // Status indicators
    const statusIcons = {
      upcoming: <FontAwesome name="clock-o" size={14} color={statusColors.upcoming} />,
      ongoing: <FontAwesome name="play-circle-o" size={14} color={statusColors.ongoing} />,
      completed: <FontAwesome name="check-circle-o" size={14} color={statusColors.completed} />
    };
    
    // Simplified view for month calendar
    if (isMonthView) {
      return (
        <TouchableOpacity 
          style={[
            styles.monthScheduleItem, 
            { borderLeftColor: groupColor }
          ]}
          onPress={() => openScheduleDetails(schedule)}
          onLongPress={() => handleScheduleLongPress(schedule)}
        >
          <View style={styles.monthScheduleDot}>
            <View style={[styles.statusDot, { backgroundColor: statusColors[status] }]} />
          </View>
          <ThemedText 
            style={styles.monthScheduleText} 
            numberOfLines={1}
          >
            {startTime} {schedule.title || schedule.groupName || 'Sin título'}
          </ThemedText>
        </TouchableOpacity>
      );
    }
    
    // Regular detailed view
    return (
      <TouchableOpacity 
        style={[
          styles.scheduleItem, 
          isToday(schedule.actualDate) && styles.todayScheduleItem,
          { borderLeftColor: groupColor }
        ]}
        onPress={() => openScheduleDetails(schedule)}
        onLongPress={() => handleScheduleLongPress(schedule)}
      >
        <View style={styles.timeContainer}>
          <ThemedText style={styles.timeText}>{startTime}</ThemedText>
          <ThemedText style={styles.timeText}>{endTime}</ThemedText>
          <ThemedText style={styles.durationText}>{duration}</ThemedText>
        </View>
        <View style={styles.contentContainer}>
          <View style={styles.titleRow}>
            <ThemedText style={styles.scheduleTitle}>
              {schedule.title || schedule.groupName || 'Sin título'}
            </ThemedText>
            <View style={styles.statusContainer}>
              {statusIcons[status]}
              <ThemedText style={[styles.statusText, { color: statusColors[status] }]}>
                {status === 'upcoming' ? 'Próximo' : status === 'ongoing' ? 'En curso' : 'Completado'}
              </ThemedText>
            </View>
          </View>
          
          {schedule.groupName && schedule.title !== schedule.groupName && (
            <ThemedText style={styles.groupText}>
              <FontAwesome name="users" size={12} /> {schedule.groupName}
            </ThemedText>
          )}
          
          {schedule.location && (
            <ThemedText style={styles.locationText}>
              <FontAwesome name="map-marker" size={12} /> {schedule.location}
            </ThemedText>
          )}
          
          {schedule.isRecurring && schedule.weekDays && schedule.weekDays.length > 0 && (
            <ThemedText style={styles.recurrenceText}>
              <FontAwesome name="repeat" size={12} /> {getRecurrencePattern(schedule.weekDays)}
            </ThemedText>
          )}
          
          {schedule.description && (
            <ThemedText style={styles.descriptionText} numberOfLines={2}>
              {schedule.description}
            </ThemedText>
          )}
        </View>
      </TouchableOpacity>
    );
    } catch (error) {
      console.error(`Error rendering schedule item: ${schedule?.id}`, error);
      return null;
    }
  };

  // Render monthly view
  const renderMonthView = () => {
    return (
      <View style={styles.monthContainer}>
        <View style={styles.monthHeader}>
          <TouchableOpacity onPress={goToPreviousMonth}>
            <FontAwesome name="chevron-left" size={20} color="#007BFF" />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={goToCurrent} style={styles.currentMonthButton}>
            <ThemedText style={styles.monthTitle}>
              {currentMonth.monthName} {currentMonth.year}
              {isSameMonth(new Date(), currentMonth.monthDate) && ' (actual)'}
            </ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity onPress={goToNextMonth}>
            <FontAwesome name="chevron-right" size={20} color="#007BFF" />
          </TouchableOpacity>
        </View>
        
        {/* Day names header */}
        <View style={styles.monthDayNames}>
          {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((dayName, index) => (
            <ThemedText key={index} style={styles.monthDayName}>
              {dayName}
            </ThemedText>
          ))}
        </View>
        
        {/* Month grid */}
        <ScrollView 
          style={styles.monthGrid}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
          }
        >
          <View style={styles.monthGridContainer}>
            {currentMonth.grid.map((week, weekIndex) => (
              <View key={`week-${weekIndex}`} style={styles.monthRow}>
                {week.map((date, dayIndex) => {
                  if (!date) return <View key={`empty-${dayIndex}`} style={styles.monthDay} />;
                  
                  const dateStr = format(date, 'yyyy-MM-dd');
                  const daySchedules = groupedSchedules[dateStr] || [];
                  const isCurrentMonth = date.getMonth() === currentMonth.monthDate.getMonth();
                  const isCurrentDay = isToday(date);
                  
                  return (
                    <TouchableOpacity
                      key={`day-${dayIndex}`}
                      style={[
                        styles.monthDay,
                        !isCurrentMonth && styles.outsideMonthDay,
                        isCurrentDay && styles.currentMonthDay
                      ]}
                      onPress={() => handleAddSchedule(date)}
                    >
                      <ThemedText style={[
                        styles.monthDayNumber,
                        !isCurrentMonth && styles.outsideMonthDayText,
                        isCurrentDay && styles.currentMonthDayText
                      ]}>
                        {date.getDate()}
                      </ThemedText>
                      
                      <ScrollView 
                        style={styles.monthDaySchedules}
                        showsVerticalScrollIndicator={false}
                      >
                        {/* Show only first 3 schedules with a +X more indicator if there are more */}
                        {daySchedules.slice(0, 3).map((schedule, index) => (
                          <View key={`schedule-${index}`}>
                            {renderScheduleItem(schedule, true)}
                          </View>
                        ))}
                        
                        {daySchedules.length > 3 && (
                          <ThemedText style={styles.moreSchedules}>
                            +{daySchedules.length - 3} más
                          </ThemedText>
                        )}
                      </ScrollView>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>
          
          {Object.keys(groupedSchedules).length === 0 && (
            <ThemedView style={styles.emptyMonthContainer}>
              <FontAwesome name="calendar-o" size={60} color="#ccc" />
              <ThemedText style={styles.emptyText}>No hay horarios este mes</ThemedText>
              <TouchableOpacity 
                style={styles.createButton}
                onPress={() => handleAddSchedule()}
              >
                <FontAwesome name="plus" size={16} color="#fff" style={styles.buttonIcon} />
                <Text style={styles.createButtonText}>Crear Horario</Text>
              </TouchableOpacity>
            </ThemedView>
          )}
        </ScrollView>
      </View>
    );
  };

  // Render weekly view
  const renderWeekView = () => {
    return (
      <View style={styles.weekContainer}>
        <View style={styles.weekHeader}>
          <TouchableOpacity onPress={goToPreviousWeek}>
            <FontAwesome name="chevron-left" size={20} color="#007BFF" />
          </TouchableOpacity>
          
          <TouchableOpacity onPress={goToCurrent} style={styles.currentWeekButton}>
            <ThemedText style={styles.weekTitle}>
              {formatDateRange(currentWeek.startDate, currentWeek.endDate, es)}
              {isWithinInterval(new Date(), {start: currentWeek.startDate, end: currentWeek.endDate}) && ' (actual)'}
            </ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity onPress={goToNextWeek}>
            <FontAwesome name="chevron-right" size={20} color="#007BFF" />
          </TouchableOpacity>
        </View>
        
        <View style={styles.daysContainer}>
          {currentWeek.dates.map(date => {
            const dayKey = format(date, 'yyyy-MM-dd');
            const isCurrentDay = isToday(date);
            const hasSchedules = groupedSchedules[dayKey] && groupedSchedules[dayKey].length > 0;
            
            return (
              <TouchableOpacity 
                key={dayKey} 
                style={styles.dayColumn}
                onPress={() => handleAddSchedule(date)}
              >
                <ThemedText style={[
                  styles.dayName, 
                  isCurrentDay && styles.currentDayName
                ]}>
                  {format(date, 'EEE', {locale: es})}
                </ThemedText>
                <View style={[
                  styles.dayNumber, 
                  isCurrentDay && styles.currentDayNumber,
                  hasSchedules && styles.hasSchedulesIndicator
                ]}>
                  <ThemedText style={[
                    styles.dayNumberText,
                    isCurrentDay && styles.currentDayNumberText
                  ]}>
                    {format(date, 'd')}
                  </ThemedText>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        
        <ScrollView 
          style={styles.weekSchedulesContainer}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
          }
        >
          {currentWeek.dates.map(date => {
            const dayKey = format(date, 'yyyy-MM-dd');
            const daySchedules = groupedSchedules[dayKey] || [];
            
            if (daySchedules.length === 0) {
              return null;
            }
            
            return (
              <View key={dayKey} style={styles.daySchedules}>
                <ThemedText style={[
                  styles.dayScheduleHeader,
                  isToday(date) && styles.todayHeader
                ]}>
                  {format(date, 'EEEE, d', {locale: es})}
                </ThemedText>
                
                {daySchedules.map((schedule, index) => (
                  <React.Fragment key={`schedule-${schedule.id || index}`}>
                    {renderScheduleItem(schedule)}
                  </React.Fragment>
                ))}
              </View>
            );
          })}
          
          {Object.keys(groupedSchedules).length === 0 && (
            <ThemedView style={styles.emptyWeekContainer}>
              <FontAwesome name="calendar-o" size={60} color="#ccc" />
              <ThemedText style={styles.emptyText}>No hay horarios esta semana</ThemedText>
              <TouchableOpacity 
                style={styles.createButton}
                onPress={() => handleAddSchedule()}
              >
                <FontAwesome name="plus" size={16} color="#fff" style={styles.buttonIcon} />
                <Text style={styles.createButtonText}>Crear Horario</Text>
              </TouchableOpacity>
            </ThemedView>
          )}
        </ScrollView>
      </View>
    );
  };

  // Render list view
  const renderListView = () => {
    return (
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }
      >
        {Object.keys(groupedSchedules).length === 0 ? (
          <ThemedView style={styles.emptyContainer}>
            <FontAwesome name="calendar-o" size={60} color="#ccc" />
            <ThemedText style={styles.emptyText}>No hay horarios todavía</ThemedText>
            <TouchableOpacity 
              style={styles.createButton}
              onPress={() => handleAddSchedule()}
            >
              <FontAwesome name="plus" size={16} color="#fff" style={styles.buttonIcon} />
              <Text style={styles.createButtonText}>Crear Horario</Text>
            </TouchableOpacity>
          </ThemedView>
        ) : (
          Object.keys(groupedSchedules)
            .sort()
            .map(day => (
              <View key={day} style={styles.daySection}>
                <ThemedText type="subtitle" style={[
                  styles.dayTitle,
                  isToday(new Date(day)) && styles.todayTitle
                ]}>
                  {formatDay(day)}
                  {isToday(new Date(day)) && ' (Hoy)'}
                </ThemedText>
                {groupedSchedules[day].map((schedule, index) => (
                  <React.Fragment key={`list-schedule-${schedule.id || index}`}>
                    {renderScheduleItem(schedule)}
                  </React.Fragment>
                ))}
              </View>
            ))
        )}
      </ScrollView>
    );
  };

  // Render search bar
  const renderSearchBar = () => {
    if (!isSearchVisible) return null;
    
    return (
      <View style={styles.searchBarContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar horarios..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoFocus
        />
        <TouchableOpacity style={styles.searchClearButton} onPress={clearSearch}>
          <FontAwesome name="times" size={20} color="#999" />
        </TouchableOpacity>
      </View>
    );
  };

  // Render filter modal
  const renderFilterModal = () => {
    return (
      <Modal
        animationType="slide"
        transparent={true}
        visible={filterModalVisible}
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <ThemedText style={styles.modalTitle}>Filtrar por grupos</ThemedText>
              <TouchableOpacity onPress={() => setFilterModalVisible(false)}>
                <FontAwesome name="times" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            <View style={styles.filterActions}>
              <TouchableOpacity onPress={selectAllGroups} style={styles.filterAction}>
                <ThemedText style={styles.filterActionText}>Seleccionar todos</ThemedText>
              </TouchableOpacity>
              <TouchableOpacity onPress={clearAllGroups} style={styles.filterAction}>
                <ThemedText style={styles.filterActionText}>Limpiar</ThemedText>
              </TouchableOpacity>
            </View>
            
            <ScrollView style={styles.groupsList}>
              {groups.map(group => (
                <TouchableOpacity 
                  key={group.id} 
                  style={styles.groupItem}
                  onPress={() => toggleGroupFilter(group.id)}
                >
                  <View style={styles.checkboxContainer}>
                    <View style={[
                      styles.checkbox,
                      selectedGroups.includes(group.id) && styles.checkboxSelected
                    ]}>
                      {selectedGroups.includes(group.id) && (
                        <FontAwesome name="check" size={14} color="#fff" />
                      )}
                    </View>
                  </View>
                  <View style={[styles.groupColorDot, { backgroundColor: getGroupColor(group.id) }]} />
                  <ThemedText style={styles.groupName}>{group.name}</ThemedText>
                </TouchableOpacity>
              ))}
            </ScrollView>
            
            <TouchableOpacity 
              style={styles.applyFiltersButton}
              onPress={() => setFilterModalVisible(false)}
            >
              <ThemedText style={styles.applyFiltersText}>Aplicar filtros</ThemedText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  // Render quick actions modal
  const renderQuickActionsModal = () => {
    if (!selectedSchedule) return null;
    
    return (
      <Modal
        animationType="slide"
        transparent={true}
        visible={quickActionsVisible}
        onRequestClose={() => setQuickActionsVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.quickActionsContainer}>
            <View style={styles.modalHeader}>
              <ThemedText style={styles.modalTitle}>Acciones rápidas</ThemedText>
              <TouchableOpacity onPress={() => setQuickActionsVisible(false)}>
                <FontAwesome name="times" size={24} color="#666" />
              </TouchableOpacity>
            </View>
            
            <ThemedText style={styles.quickActionsTitle}>
              {selectedSchedule.title || selectedSchedule.groupName || 'Sin título'}
            </ThemedText>
            
            <View style={styles.quickActionsButtons}>
              <TouchableOpacity 
                style={styles.quickActionButton}
                onPress={() => {
                  setQuickActionsVisible(false);
                  openScheduleDetails(selectedSchedule);
                }}
              >
                <FontAwesome name="eye" size={24} color="#007BFF" />
                <ThemedText style={styles.quickActionText}>Ver detalles</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.quickActionButton}
                onPress={() => {
                  // Implementation for edit would go here
                  setQuickActionsVisible(false);
                  router.push({
                    pathname: '/schedule-detail' as any,
                    params: { id: selectedSchedule.id, mode: 'edit' }
                  });
                }}
              >
                <FontAwesome name="edit" size={24} color="#4CAF50" />
                <ThemedText style={styles.quickActionText}>Editar</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.quickActionButton}
                onPress={() => {
                  // Implementation for delete would go here
                  Alert.alert(
                    'Confirmar eliminación',
                    '¿Estás seguro de que deseas eliminar este horario?',
                    [
                      { text: 'Cancelar', style: 'cancel', onPress: () => setQuickActionsVisible(false) },
                      { 
                        text: 'Eliminar', 
                        style: 'destructive', 
                        onPress: () => {
                          // Delete implementation
                          setQuickActionsVisible(false);
                        }
                      }
                    ]
                  );
                }}
              >
                <FontAwesome name="trash" size={24} color="#F44336" />
                <ThemedText style={styles.quickActionText}>Eliminar</ThemedText>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen 
        options={{ 
          title: 'Horarios',
          headerRight: () => (
            <View style={styles.headerButtons}>
              <TouchableOpacity 
                style={styles.headerButton} 
                onPress={() => setIsSearchVisible(!isSearchVisible)}
              >
                <FontAwesome name="search" size={20} color="#007BFF" />
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.headerButton} 
                onPress={() => setFilterModalVisible(true)}
              >
                <FontAwesome name="filter" size={20} color="#007BFF" />
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.headerButton} 
                onPress={() => handleAddSchedule()}
              >
                <FontAwesome name="plus" size={20} color="#007BFF" />
              </TouchableOpacity>
            </View>
          ),
        }} 
      />

      {renderSearchBar()}

      <View style={styles.viewToggle}>
        <TouchableOpacity 
          style={[styles.viewToggleButton, viewMode === 'week' && styles.viewToggleActive]}
          onPress={() => setViewMode('week')}
        >
          <MaterialIcons 
            name="view-week" 
            size={20} 
            color={viewMode === 'week' ? "#007BFF" : "#666"} 
          />
          <ThemedText style={[
            styles.viewToggleText,
            viewMode === 'week' && styles.viewToggleTextActive
          ]}>
            Semana
          </ThemedText>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.viewToggleButton, viewMode === 'month' && styles.viewToggleActive]}
          onPress={() => setViewMode('month')}
        >
          <MaterialIcons 
            name="calendar-today" 
            size={20} 
            color={viewMode === 'month' ? "#007BFF" : "#666"} 
          />
          <ThemedText style={[
            styles.viewToggleText,
            viewMode === 'month' && styles.viewToggleTextActive
          ]}>
            Mes
          </ThemedText>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.viewToggleButton, viewMode === 'list' && styles.viewToggleActive]}
          onPress={() => setViewMode('list')}
        >
          <MaterialIcons 
            name="view-list" 
            size={20} 
            color={viewMode === 'list' ? "#007BFF" : "#666"} 
          />
          <ThemedText style={[
            styles.viewToggleText,
            viewMode === 'list' && styles.viewToggleTextActive
          ]}>
            Lista
          </ThemedText>
        </TouchableOpacity>
      </View>

      {viewMode === 'week' && renderWeekView()}
      {viewMode === 'month' && renderMonthView()}
      {viewMode === 'list' && renderListView()}
      
      {renderFilterModal()}
      {renderQuickActionsModal()}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerButton: {
    padding: 10,
    marginLeft: 5,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    margin: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 4,
  },
  searchClearButton: {
    padding: 4,
  },
  viewToggle: {
    flexDirection: 'row',
    padding: 10,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  viewToggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 6,
    borderRadius: 20,
    marginHorizontal: 5,
  },
  viewToggleActive: {
    backgroundColor: '#e6f2ff',
  },
  viewToggleText: {
    marginLeft: 5,
    fontSize: 14,
    color: '#666',
  },
  viewToggleTextActive: {
    color: '#007BFF',
    fontWeight: '500',
  },
  weekContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  weekHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  currentWeekButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
    backgroundColor: '#f0f0f0',
  },
  weekTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  daysContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#f9f9f9',
  },
  dayColumn: {
    alignItems: 'center',
    flex: 1,
    padding: 5
  },
  dayName: {
    fontSize: 12,
    marginBottom: 5,
    textTransform: 'capitalize',
    color: '#666',
  },
  currentDayName: {
    color: '#007BFF',
    fontWeight: '600',
  },
  dayNumber: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayNumberText: {
    fontSize: 14,
  },
  currentDayNumber: {
    backgroundColor: '#007BFF',
  },
  currentDayNumberText: {
    color: '#fff',
    fontWeight: '500',
  },
  hasSchedulesIndicator: {
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  weekSchedulesContainer: {
    flex: 1,
    padding: 10,
  },
  daySchedules: {
    marginBottom: 15,
  },
  dayScheduleHeader: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
    textTransform: 'capitalize',
  },
  todayHeader: {
    color: '#007BFF',
    fontWeight: '500',
  },
  emptyWeekContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    marginTop: 50,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 20,
  },
  daySection: {
    marginBottom: 20,
  },
  dayTitle: {
    marginBottom: 10,
    fontSize: 18,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  todayTitle: {
    color: '#007BFF',
  },
  scheduleItem: {
    backgroundColor: '#f8f8f8',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
    borderLeftWidth: 3,
    borderLeftColor: '#ddd',
  },
  todayScheduleItem: {
    backgroundColor: '#f0f8ff',
    borderLeftColor: '#007BFF',
  },
  timeContainer: {
    borderRightWidth: 1,
    borderColor: '#ddd',
    paddingRight: 10,
    marginRight: 12,
    justifyContent: 'flex-start',
    alignItems: 'center',
    minWidth: 55,
  },
  timeText: {
    color: '#666',
    fontSize: 14,
    marginBottom: 4,
  },
  durationText: {
    color: '#999',
    fontSize: 12,
    marginTop: 4,
  },
  contentContainer: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  scheduleTitle: {
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    marginLeft: 5,
  },
  statusText: {
    fontSize: 11,
    marginLeft: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#007BFF',
  },
  groupText: {
    color: '#666',
    fontSize: 13,
    marginBottom: 4,
  },
  locationText: {
    color: '#666',
    fontSize: 13,
    marginBottom: 4,
  },
  recurrenceText: {
    color: '#666',
    fontSize: 12,
    marginBottom: 4,
  },
  descriptionText: {
    color: '#777',
    fontSize: 12,
    marginTop: 4,
    fontStyle: 'italic',
  },
  addButton: {
    padding: 10,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    fontSize: 18,
    color: '#666',
    marginVertical: 16,
  },
  createButton: {
    backgroundColor: '#007BFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginTop: 10,
  },
  buttonIcon: {
    marginRight: 8,
  },
  createButtonText: {
    color: '#fff',
    fontWeight: '500',
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 15,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  filterActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  filterAction: {
    padding: 8,
  },
  filterActionText: {
    color: '#007BFF',
    fontSize: 14,
  },
  groupsList: {
    maxHeight: 300,
  },
  groupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  checkboxContainer: {
    marginRight: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#007BFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#007BFF',
  },
  groupName: {
    fontSize: 16,
  },
  groupColorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 10,
  },
  applyFiltersButton: {
    backgroundColor: '#007BFF',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  applyFiltersText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  // Month view styles
  monthContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  currentMonthButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
    backgroundColor: '#f0f0f0',
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  monthDayNames: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#f9f9f9',
  },
  monthDayName: {
    fontSize: 12,
    textAlign: 'center',
    width: '14.28%',
  },
  monthGrid: {
    flex: 1,
  },
  monthGridContainer: {
    flexGrow: 1,
  },
  monthRow: {
    flexDirection: 'row',
    height: 100,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  monthDay: {
    width: '14.28%',
    padding: 5,
    borderRightWidth: 1,
    borderRightColor: '#eee',
  },
  outsideMonthDay: {
    backgroundColor: '#f9f9f9',
  },
  currentMonthDay: {
    backgroundColor: '#e6f2ff',
  },
  monthDayNumber: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 2,
  },
  outsideMonthDayText: {
    color: '#bbb',
  },
  currentMonthDayText: {
    color: '#007BFF',
    fontWeight: 'bold',
  },
  monthDaySchedules: {
    flex: 1,
    marginTop: 2,
  },
  monthScheduleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    borderRadius: 4,
    paddingVertical: 2,
    paddingHorizontal: 4,
    marginBottom: 2,
    borderLeftWidth: 2,
    borderLeftColor: '#007BFF',
  },
  monthScheduleDot: {
    marginRight: 3,
  },
  monthScheduleText: {
    fontSize: 9,
    flex: 1,
  },
  moreSchedules: {
    fontSize: 9,
    color: '#666',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  emptyMonthContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    marginTop: 50,
  },
  // Quick actions modal
  quickActionsContainer: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 20,
    paddingHorizontal: 15,
  },
  quickActionsTitle: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 20,
    textAlign: 'center',
  },
  quickActionsButtons: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
  },
  quickActionButton: {
    alignItems: 'center',
    padding: 10,
  },
  quickActionText: {
    marginTop: 8,
    fontSize: 14,
  }
});
