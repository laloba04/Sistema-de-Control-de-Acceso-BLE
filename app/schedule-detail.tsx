import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  View, 
  ActivityIndicator, 
  Alert, 
  ScrollView, 
  TextInput, 
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  Text,
  Switch
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { useAuth } from '@/context/AuthContext';
import { 
  getScheduleDetails, 
  addWorkSchedule, 
  updateWorkSchedule, 
  deleteWorkSchedule,
  Schedule 
} from '@/firebase/firestore';
import { FontAwesome } from '@expo/vector-icons';
import { getGroupColor } from '@/utils/calendarHelpers';

// Add interface for User type
interface User {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  [key: string]: any;
}

// Recurring days component
interface WeekDayButtonProps {
  day: number;
  label: string;
  selected: boolean;
  onToggle: (day: number) => void;
}

const WeekDayButton = ({ day, label, selected, onToggle }: WeekDayButtonProps) => (
  <TouchableOpacity
    style={[styles.weekDayButton, selected && styles.weekDayButtonSelected]}
    onPress={() => onToggle(day)}
  >
    <Text style={[styles.weekDayText, selected && styles.weekDayTextSelected]}>
      {label}
    </Text>
  </TouchableOpacity>
);

// Helper function to validate time strings in format HH:MM
const isValidTimeFormat = (time: string): boolean => {
  // Check if the time is in format HH:MM (24-hour)
  const timeRegex = /^([0-1]?[0-9]|2[0-3]):([0-5][0-9])$/;
  return timeRegex.test(time);
};

// Helper function to format time display
const formatTimeDisplay = (time: string | undefined): string => {
  if (!time) return '';
  
  // If it's already in the correct format, just return it
  if (isValidTimeFormat(time)) {
    // Ensure 2-digit hours and minutes
    const [hours, minutes] = time.split(':').map(Number);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  }
  
  // Otherwise return the original value
  return time;
};

// Helper to get day name in Spanish
const getDayName = (day: number): string => {
  const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return days[day];
};

// Helper to get short day name
const getShortDayName = (day: number): string => {
  const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return days[day];
};

export default function ScheduleDetailScreen() {
  const params = useLocalSearchParams();
  const scheduleId = params.id as string;
  const mode = params.mode as string;
  const dateParam = params.date as string;
  
  // Fix the useAuth hook usage to include proper typing
  const { user } = useAuth() as { user: User | null };
  const router = useRouter();
  
  // Properly type the schedule state
  const [schedule, setSchedule] = useState<Schedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form state for creating/editing a schedule
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [isRecurring, setIsRecurring] = useState(false);
  const [selectedWeekDays, setSelectedWeekDays] = useState<number[]>([1, 2, 3, 4, 5]); // Monday to Friday by default
  const [groupId, setGroupId] = useState<string | undefined>(undefined);
  const [groupName, setGroupName] = useState<string | undefined>(undefined);

  // Form input focus tracking
  const [focusedInput, setFocusedInput] = useState<string | null>(null);
  const onFocus = (inputName: string) => setFocusedInput(inputName);
  const onBlur = () => setFocusedInput(null);

  useEffect(() => {
    // In view mode or edit mode, load the schedule details
    if (scheduleId && (mode !== 'create')) {
      loadScheduleDetails();
    }
    // In create mode, just clear loading state
    else if (mode === 'create' || (!scheduleId && dateParam)) {
      setLoading(false);
    }
  }, [scheduleId, mode, dateParam]);

  // When schedule details are loaded, populate the form fields
  useEffect(() => {
    if (schedule && (mode === 'edit' || mode === undefined)) {
      setTitle(schedule.title || '');
      setDescription(schedule.description || '');
      setLocation(schedule.location || '');
      setStartTime(formatTimeDisplay(schedule.startTime) || '09:00');
      setEndTime(formatTimeDisplay(schedule.endTime) || '17:00');
      setIsRecurring(schedule.isRecurring || false);
      setSelectedWeekDays(schedule.weekDays || [1, 2, 3, 4, 5]);
      setGroupId(schedule.groupId);
      setGroupName(schedule.groupName);
    }
  }, [schedule, mode]);

  // Debug the state of form inputs
  useEffect(() => {
    console.log('Form state:', { 
      title, 
      description, 
      location, 
      startTime, 
      endTime, 
      isRecurring, 
      selectedWeekDays,
      groupId,
      groupName
    });
  }, [title, description, location, startTime, endTime, isRecurring, selectedWeekDays, groupId, groupName]);

  // Toggle weekday selection
  const toggleWeekDay = (day: number) => {
    if (selectedWeekDays.includes(day)) {
      setSelectedWeekDays(selectedWeekDays.filter(d => d !== day));
    } else {
      setSelectedWeekDays([...selectedWeekDays, day].sort());
    }
  };

  // Set common weekday patterns
  const setWeekdaysPattern = (pattern: 'weekdays' | 'weekends' | 'allDays' | 'clearAll') => {
    switch (pattern) {
      case 'weekdays':
        setSelectedWeekDays([1, 2, 3, 4, 5]);
        break;
      case 'weekends':
        setSelectedWeekDays([0, 6]);
        break;
      case 'allDays':
        setSelectedWeekDays([0, 1, 2, 3, 4, 5, 6]);
        break;
      case 'clearAll':
        setSelectedWeekDays([]);
        break;
    }
  };

  const handleCreateSchedule = async () => {
    if (!title.trim()) {
      Alert.alert('Error', 'El título es requerido');
      return;
    }

    if (!user?.uid) {
      Alert.alert('Error', 'Debes estar conectado para crear horarios');
      return;
    }
    
    // Validate time formats
    if (!isValidTimeFormat(startTime)) {
      Alert.alert('Error', 'La hora de inicio debe estar en formato HH:MM');
      return;
    }
    
    if (!isValidTimeFormat(endTime)) {
      Alert.alert('Error', 'La hora de fin debe estar en formato HH:MM');
      return;
    }

    // For recurring schedules, require at least one day selected
    if (isRecurring && selectedWeekDays.length === 0) {
      Alert.alert('Error', 'Selecciona al menos un día de la semana para horarios recurrentes');
      return;
    }

    setSaving(true);
    try {
      const scheduleData: Schedule = {
        title: title.trim(),
        description: description.trim(),
        location: location.trim(),
        date: dateParam,
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        userId: user.uid,
        status: 'active',
        isRecurring: isRecurring,
        weekDays: isRecurring ? selectedWeekDays : []
      };

      // Only add the groupId and groupName if they are defined
      if (groupId) {
        scheduleData.groupId = groupId;
      }
      
      if (groupName) {
        scheduleData.groupName = groupName;
      }

      console.log('Creating schedule with data:', scheduleData);
      
      if (mode === 'edit' && scheduleId) {
        console.log(`Updating schedule with ID: ${scheduleId}`);
        await updateWorkSchedule(scheduleId, scheduleData);
        console.log(`Schedule updated successfully: ${scheduleId}`);
        Alert.alert('Éxito', 'Horario actualizado correctamente', [
          { text: 'OK', onPress: () => router.back() }
        ]);
      } else {
        console.log('Creating new schedule...');
        const newScheduleId = await addWorkSchedule(scheduleData);
        console.log(`New schedule created with ID: ${newScheduleId}`);
        Alert.alert('Éxito', 'Horario creado correctamente', [
          { text: 'OK', onPress: () => router.back() }
        ]);
      }
    } catch (error) {
      console.error('Error creating/updating schedule:', error);
      setError('No se pudo guardar el horario. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSchedule = async () => {
    if (!scheduleId) return;
    
    Alert.alert(
      'Confirmar Eliminación',
      '¿Estás seguro de que deseas eliminar este horario?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { 
          text: 'Eliminar', 
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              await deleteWorkSchedule(scheduleId);
              Alert.alert('Éxito', 'Horario eliminado correctamente', [
                { text: 'OK', onPress: () => router.back() }
              ]);
            } catch (error) {
              console.error('Error deleting schedule:', error);
              Alert.alert('Error', 'No se pudo eliminar el horario');
            } finally {
              setSaving(false);
            }
          }
        }
      ]
    );
  };

  const loadScheduleDetails = async () => {
    try {
      setLoading(true);
      console.log(`Loading schedule details for ID: ${scheduleId}`);
      const scheduleData = await getScheduleDetails(scheduleId);
      console.log(`Schedule details loaded:`, scheduleData);
      if (scheduleData) {
        setSchedule(scheduleData as Schedule);
      } else {
        setError('Horario no encontrado');
      }
    } catch (error) {
      console.error('Error loading schedule:', error);
      setError('No se pudieron cargar los detalles del horario');
    } finally {
      setLoading(false);
    }
  };

  // Show loading indicator while data is being fetched
  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={styles.loadingText}>Cargando...</ThemedText>
      </ThemedView>
    );
  }

  // Show error message if something went wrong
  if (error && !schedule && mode !== 'create') {
    return (
      <ThemedView style={styles.errorContainer}>
        <ThemedText style={styles.errorText}>{error}</ThemedText>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <ThemedText style={styles.backButtonText}>Volver</ThemedText>
        </TouchableOpacity>
      </ThemedView>
    );
  }

  // Create/Edit mode UI
  if (mode === 'create' || mode === 'edit' || (!scheduleId && dateParam)) {
    const isEditMode = mode === 'edit';
    const screenTitle = isEditMode ? 'Editar Horario' : 'Nuevo Horario';
    
    return (
      <>
        <Stack.Screen options={{ title: screenTitle, headerShown: true }} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
          keyboardVerticalOffset={100}
        >
          <ScrollView 
            contentContainerStyle={{ flexGrow: 1 }}
            keyboardShouldPersistTaps="handled"
          >
            <ThemedView style={styles.container}>
              <ThemedText style={styles.title}>{screenTitle}</ThemedText>
              {dateParam && <ThemedText style={styles.subtitle}>Fecha: {dateParam}</ThemedText>}
              
              {error ? <ThemedText style={styles.errorText}>{error}</ThemedText> : null}
              
              <View style={styles.inputWrapper}>
                <Text style={styles.label}>Título:</Text>
                <TextInput
                  style={[
                    styles.input,
                    focusedInput === 'title' && styles.focusedInput
                  ]}
                  placeholder="Ingresa un título"
                  placeholderTextColor="#999"
                  value={title}
                  onChangeText={setTitle}
                  onFocus={() => onFocus('title')}
                  onBlur={onBlur}
                  editable={true}
                  autoCapitalize="sentences"
                />
              </View>
              
              <View style={styles.inputWrapper}>
                <Text style={styles.label}>Descripción:</Text>
                <TextInput
                  style={[
                    styles.input,
                    styles.multilineInput,
                    focusedInput === 'description' && styles.focusedInput
                  ]}
                  placeholder="Ingresa una descripción (opcional)"
                  placeholderTextColor="#999"
                  value={description}
                  onChangeText={setDescription}
                  onFocus={() => onFocus('description')}
                  onBlur={onBlur}
                  multiline
                  numberOfLines={3}
                  editable={true}
                  autoCapitalize="sentences"
                  textAlignVertical="top"
                />
              </View>
              
              <View style={styles.inputWrapper}>
                <Text style={styles.label}>Ubicación:</Text>
                <TextInput
                  style={[
                    styles.input,
                    focusedInput === 'location' && styles.focusedInput
                  ]}
                  placeholder="Ingresa una ubicación (opcional)"
                  placeholderTextColor="#999"
                  value={location}
                  onChangeText={setLocation}
                  onFocus={() => onFocus('location')}
                  onBlur={onBlur}
                  editable={true}
                  autoCapitalize="sentences"
                />
              </View>
              
              <View style={styles.timeContainer}>
                <View style={[styles.timeField, styles.inputWrapper]}>
                  <Text style={styles.label}>Hora inicio:</Text>
                  <TextInput
                    style={[
                      styles.timeInput,
                      focusedInput === 'startTime' && styles.focusedInput
                    ]}
                    placeholder="09:00"
                    placeholderTextColor="#999"
                    value={startTime}
                    onChangeText={setStartTime}
                    onFocus={() => onFocus('startTime')}
                    onBlur={onBlur}
                    editable={true}
                    keyboardType="default"
                  />
                </View>
                
                <View style={[styles.timeField, styles.inputWrapper]}>
                  <Text style={styles.label}>Hora fin:</Text>
                  <TextInput
                    style={[
                      styles.timeInput,
                      focusedInput === 'endTime' && styles.focusedInput
                    ]}
                    placeholder="17:00"
                    placeholderTextColor="#999"
                    value={endTime}
                    onChangeText={setEndTime}
                    onFocus={() => onFocus('endTime')}
                    onBlur={onBlur}
                    editable={true}
                    keyboardType="default"
                  />
                </View>
              </View>
              
              <View style={styles.switchContainer}>
                <Text style={styles.label}>Evento recurrente:</Text>
                <Switch
                  value={isRecurring}
                  onValueChange={setIsRecurring}
                  trackColor={{ false: '#ddd', true: '#a8d0ff' }}
                  thumbColor={isRecurring ? '#007BFF' : '#f4f3f4'}
                />
              </View>
              
              {isRecurring && (
                <View style={styles.recurrenceContainer}>
                  <View style={styles.recurrenceHeader}>
                    <Text style={styles.label}>Días de la semana:</Text>
                    <View style={styles.recurrencePatterns}>
                      <TouchableOpacity 
                        style={styles.patternButton}
                        onPress={() => setWeekdaysPattern('weekdays')}
                      >
                        <Text style={styles.patternText}>Lun-Vie</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={styles.patternButton}
                        onPress={() => setWeekdaysPattern('weekends')}
                      >
                        <Text style={styles.patternText}>Fines de semana</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={styles.patternButton}
                        onPress={() => setWeekdaysPattern('allDays')}
                      >
                        <Text style={styles.patternText}>Todos</Text>
                      </TouchableOpacity>
                      <TouchableOpacity 
                        style={styles.patternButton}
                        onPress={() => setWeekdaysPattern('clearAll')}
                      >
                        <Text style={styles.patternText}>Ninguno</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  
                  <View style={styles.weekDaysContainer}>
                    {[0, 1, 2, 3, 4, 5, 6].map((day) => (
                      <WeekDayButton
                        key={day}
                        day={day}
                        label={getShortDayName(day)}
                        selected={selectedWeekDays.includes(day)}
                        onToggle={toggleWeekDay}
                      />
                    ))}
                  </View>
                </View>
              )}
              
              <View style={styles.buttonContainer}>
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={handleCreateSchedule}
                  disabled={saving}
                  activeOpacity={0.7}
                >
                  {saving ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <ThemedText style={styles.saveButtonText}>
                      {isEditMode ? 'Actualizar' : 'Guardar'}
                    </ThemedText>
                  )}
                </TouchableOpacity>
                
                {isEditMode && (
                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={handleDeleteSchedule}
                    disabled={saving}
                  >
                    <FontAwesome name="trash" size={18} color="#fff" style={styles.buttonIcon} />
                    <ThemedText style={styles.deleteButtonText}>Eliminar</ThemedText>
                  </TouchableOpacity>
                )}
              </View>

              {/* Button to dismiss keyboard if needed */}
              {Platform.OS === 'ios' && focusedInput && (
                <TouchableOpacity
                  style={styles.dismissKeyboardButton}
                  onPress={() => Keyboard.dismiss()}
                >
                  <ThemedText style={styles.dismissKeyboardText}>Listo</ThemedText>
                </TouchableOpacity>
              )}
            </ThemedView>
          </ScrollView>
        </KeyboardAvoidingView>
      </>
    );
  }

  // View mode UI (existing schedule details)
  return (
    <>
      <Stack.Screen options={{ title: 'Detalles del Horario', headerShown: true }} />
      <ScrollView>
        <ThemedView style={styles.container}>
          {schedule && (
            <>
              <View style={styles.headerContainer}>
                <ThemedText style={styles.title}>{schedule.title}</ThemedText>
                
                {schedule.groupName && (
                  <View style={[styles.groupTag, { backgroundColor: schedule.groupId ? getGroupColor(schedule.groupId) + '30' : '#e0e0e0' }]}>
                    <View style={[styles.groupDot, { backgroundColor: schedule.groupId ? getGroupColor(schedule.groupId) : '#999' }]} />
                    <ThemedText style={styles.groupTagText}>{schedule.groupName}</ThemedText>
                  </View>
                )}
                
                <View style={styles.detailActions}>
                  <TouchableOpacity 
                    style={styles.editButton}
                    onPress={() => router.push({
                      pathname: '/schedule-detail' as any,
                      params: { id: schedule.id, mode: 'edit' }
                    })}
                  >
                    <FontAwesome name="edit" size={16} color="#007BFF" />
                    <ThemedText style={styles.editButtonText}>Editar</ThemedText>
                  </TouchableOpacity>
                </View>
              </View>
              
              <View style={styles.infoContainer}>
                {schedule.date && (
                  <View style={styles.detailRow}>
                    <View style={styles.detailIconContainer}>
                      <FontAwesome name="calendar" size={16} color="#666" />
                    </View>
                    <ThemedText style={styles.detailText}>
                      {new Date(schedule.date).toLocaleDateString()}
                    </ThemedText>
                  </View>
                )}
                
                {schedule.startTime && (
                  <View style={styles.detailRow}>
                    <View style={styles.detailIconContainer}>
                      <FontAwesome name="clock-o" size={16} color="#666" />
                    </View>
                    <ThemedText style={styles.detailText}>
                      {formatTimeDisplay(schedule.startTime)} - {formatTimeDisplay(schedule.endTime) || 'No especificado'}
                    </ThemedText>
                  </View>
                )}
                
                {schedule.location && (
                  <View style={styles.detailRow}>
                    <View style={styles.detailIconContainer}>
                      <FontAwesome name="map-marker" size={16} color="#666" />
                    </View>
                    <ThemedText style={styles.detailText}>{schedule.location}</ThemedText>
                  </View>
                )}
                
                {schedule.isRecurring && schedule.weekDays && schedule.weekDays.length > 0 && (
                  <View style={styles.detailRow}>
                    <View style={styles.detailIconContainer}>
                      <FontAwesome name="repeat" size={16} color="#666" />
                    </View>
                    <View style={styles.recurrenceTags}>
                      {schedule.weekDays.map(day => (
                        <View key={day} style={styles.recurrenceTag}>
                          <ThemedText style={styles.recurrenceTagText}>
                            {getShortDayName(day)}
                          </ThemedText>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </View>
              
              {schedule.description && (
                <View style={styles.descriptionContainer}>
                  <ThemedText style={styles.descriptionLabel}>Descripción:</ThemedText>
                  <ThemedText style={styles.descriptionText}>{schedule.description}</ThemedText>
                </View>
              )}
              
              <View style={styles.statusContainer}>
                <ThemedText style={styles.statusLabel}>Estado:</ThemedText>
                <ThemedText style={[
                  styles.statusText,
                  schedule.status === 'active' ? styles.activeStatus : styles.inactiveStatus
                ]}>
                  {schedule.status === 'active' ? 'Activo' : 'Inactivo'}
                </ThemedText>
              </View>
              
              <TouchableOpacity
                style={styles.backButton}
                onPress={() => router.back()}
              >
                <ThemedText style={styles.backButtonText}>Volver</ThemedText>
              </TouchableOpacity>
            </>
          )}
        </ThemedView>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorText: {
    color: 'red',
    marginBottom: 15,
    textAlign: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 16,
    flex: 1,
  },
  subtitle: {
    fontSize: 16,
    marginBottom: 16,
    color: '#666',
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 5,
    color: '#333',
  },
  inputWrapper: {
    marginBottom: 16,
    width: '100%',
  },
  input: {
    backgroundColor: '#f2f2f2',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 5,
    padding: 12,
    minHeight: 50,
    color: '#000000',
    fontSize: 16,
    width: '100%',
    zIndex: 1,
    marginTop: 4,
  },
  multilineInput: {
    minHeight: 100,
    textAlignVertical: 'top',
    paddingTop: 12,
  },
  focusedInput: {
    borderColor: '#007BFF',
    borderWidth: 2,
    backgroundColor: '#fff',
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 10,
  },
  timeField: {
    flex: 1,
    maxWidth: '48%',
  },
  timeInput: {
    backgroundColor: '#f2f2f2',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 5,
    padding: 12,
    minHeight: 50,
    color: '#000000',
    fontSize: 16,
    width: '100%',
    textAlign: 'center',
  },
  switchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingVertical: 8,
  },
  recurrenceContainer: {
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    backgroundColor: '#f9f9f9',
  },
  recurrenceHeader: {
    marginBottom: 12,
  },
  recurrencePatterns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  patternButton: {
    backgroundColor: '#e6f2ff',
    borderRadius: 16,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginRight: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#cce5ff',
  },
  patternText: {
    fontSize: 12,
    color: '#007BFF',
  },
  weekDaysContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  weekDayButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f2f2f2',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  weekDayButtonSelected: {
    backgroundColor: '#007BFF',
    borderColor: '#007BFF',
  },
  weekDayText: {
    fontSize: 12,
    fontWeight: '500',
  },
  weekDayTextSelected: {
    color: '#fff',
  },
  buttonContainer: {
    marginTop: 20,
    marginBottom: 20,
  },
  saveButton: {
    backgroundColor: '#007BFF',
    borderRadius: 5,
    padding: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  deleteButton: {
    backgroundColor: '#F44336',
    borderRadius: 5,
    padding: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  deleteButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  buttonIcon: {
    marginRight: 8,
  },
  backButton: {
    backgroundColor: '#007BFF',
    borderRadius: 5,
    padding: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    width: '60%',
    alignSelf: 'center',
  },
  backButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  dismissKeyboardButton: {
    backgroundColor: '#f0f0f0',
    borderRadius: 5,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  dismissKeyboardText: {
    color: '#666',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  // Detail view styles
  headerContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  groupTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 10,
    marginTop: 5,
  },
  groupDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  groupTagText: {
    fontSize: 14,
    fontWeight: '500',
  },
  detailActions: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
  },
  editButtonText: {
    color: '#007BFF',
    marginLeft: 4,
  },
  infoContainer: {
    marginBottom: 20,
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    padding: 12,
  },
  detailRow: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  detailIconContainer: {
    width: 24,
    alignItems: 'center',
    marginRight: 10,
  },
  detailText: {
    flex: 1,
    fontSize: 16,
  },
  recurrenceTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  recurrenceTag: {
    backgroundColor: '#e6f2ff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 16,
    marginRight: 6,
    marginBottom: 6,
  },
  recurrenceTagText: {
    fontSize: 12,
    color: '#007BFF',
  },
  descriptionContainer: {
    marginBottom: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#eee',
    borderRadius: 8,
    padding: 12,
  },
  descriptionLabel: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 8,
  },
  descriptionText: {
    fontSize: 16,
    lineHeight: 22,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  statusLabel: {
    fontSize: 16,
    fontWeight: '500',
    marginRight: 8,
  },
  statusText: {
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  activeStatus: {
    color: 'green',
  },
  inactiveStatus: {
    color: 'red',
  },
});
