import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  Alert, 
  Modal,
  TextInput
} from 'react-native';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { ThemedText } from '../../components/ThemedText';
import { ThemedView } from '../../components/ThemedView';
import { useAuth } from '../../context/AuthContext';
import {
  getTeamDirectly,
  getTeamMembers,
  getWorkGroupSchedules,
  createWorkSchedule,
  deleteWorkGroupSchedule
} from '../../firebase/firestore';

interface User {
  uid: string;
  email: string | null;
  displayName?: string | null;
}

interface TeamMember {
  id: string;
  displayName?: string;
  email?: string | null | undefined;
  role?: string;
}

interface Schedule {
  id: string;
  groupId: string;
  weekDays: string[];
  startTime: string;
  endTime: string;
  isRecurring: boolean;
  description?: string;
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export default function ScheduleManagementScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { user } = useAuth() as { user: User | null };
  
  const [teamData, setTeamData] = useState<any>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [newSchedule, setNewSchedule] = useState({
    weekDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
    startTime: '09:00',
    endTime: '17:00',
    description: '',
    isRecurring: true
  });

  useEffect(() => {
    loadTeamData();
    loadSchedules();
  }, [id]);

  const loadTeamData = async () => {
    try {
      if (!id) return;
      
      const team = await getTeamDirectly(id as string);
      setTeamData(team);
      
      const teamMembers = await getTeamMembers(id as string);
      setMembers(teamMembers);
    } catch (error) {
      console.error('Error loading team data:', error);
      Alert.alert('Error', 'No se pudo cargar la información del equipo.');
    } finally {
      setLoading(false);
    }
  };

  const loadSchedules = async () => {
    try {
      if (!id) return;
      
      // Cast the result to Schedule[] to ensure type safety
      const teamSchedules = await getWorkGroupSchedules(id as string) as unknown as Schedule[];
      setSchedules(teamSchedules);
    } catch (error) {
      console.error('Error loading schedules:', error);
      Alert.alert('Error', 'No se pudieron cargar los horarios.');
    }
  };

  const handleCreateSchedule = async () => {
    try {
      if (!user || !id) return;
      
      if (!newSchedule.startTime || !newSchedule.endTime) {
        Alert.alert('Error', 'Por favor especifica horarios de inicio y fin.');
        return;
      }
      
      if (newSchedule.weekDays.length === 0) {
        Alert.alert('Error', 'Por favor selecciona al menos un día de la semana.');
        return;
      }
      
      await createWorkSchedule({
        groupId: id as string,
        days: newSchedule.weekDays,
        startDate: newSchedule.startTime,
        endDate: newSchedule.endTime,
        title: 'Team Schedule', // Adding required title
        description: newSchedule.description,
        createdBy: user.uid
      });
      
      setModalVisible(false);
      loadSchedules();
      Alert.alert('Éxito', 'Horario creado correctamente.');
    } catch (error) {
      console.error('Error creating schedule:', error);
      Alert.alert('Error', 'No se pudo crear el horario.');
    }
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    try {
      Alert.alert(
        'Confirmar eliminación',
        '¿Estás seguro de que deseas eliminar este horario?',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Eliminar',
            style: 'destructive',
            onPress: async () => {
              await deleteWorkGroupSchedule(scheduleId);
              loadSchedules();
              Alert.alert('Éxito', 'Horario eliminado correctamente.');
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error deleting schedule:', error);
      Alert.alert('Error', 'No se pudo eliminar el horario.');
    }
  };

  const toggleWeekDay = (day: string) => {
    if (newSchedule.weekDays.includes(day)) {
      setNewSchedule({
        ...newSchedule,
        weekDays: newSchedule.weekDays.filter(d => d !== day)
      });
    } else {
      setNewSchedule({
        ...newSchedule,
        weekDays: [...newSchedule.weekDays, day]
      });
    }
  };

  const getDayName = (day: string) => {
    const days: Record<string, string> = {
      monday: 'Lunes',
      tuesday: 'Martes',
      wednesday: 'Miércoles',
      thursday: 'Jueves',
      friday: 'Viernes',
      saturday: 'Sábado',
      sunday: 'Domingo'
    };
    return days[day] || day;
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen 
        options={{ 
          title: teamData ? `Horarios: ${teamData.name}` : 'Horarios del equipo',
          headerBackTitle: 'Equipos'
        }} 
      />
      
      {loading ? (
        <View style={styles.centered}>
          <ThemedText>Cargando información del equipo...</ThemedText>
        </View>
      ) : (
        <ScrollView style={styles.scrollView}>
          {/* Team info */}
          <ThemedView style={styles.card}>
            <ThemedText style={styles.teamName}>{teamData?.name}</ThemedText>
            <ThemedText style={styles.teamDescription}>
              {teamData?.description || 'Sin descripción'}
            </ThemedText>
            <ThemedText style={styles.memberCount}>
              {members.length} {members.length === 1 ? 'miembro' : 'miembros'}
            </ThemedText>
          </ThemedView>
          
          {/* Schedules */}
          <ThemedView style={styles.card}>
            <View style={styles.cardHeader}>
              <ThemedText style={styles.cardTitle}>Horarios</ThemedText>
              <TouchableOpacity 
                style={styles.addButton} 
                onPress={() => setModalVisible(true)}
              >
                <FontAwesome name="plus" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
            
            {schedules.length === 0 ? (
              <ThemedText style={styles.emptyText}>
                No hay horarios definidos para este equipo.
              </ThemedText>
            ) : (
              schedules.map(schedule => (
                <View key={schedule.id} style={styles.scheduleItem}>
                  <View style={styles.scheduleHeader}>
                    <ThemedText style={styles.scheduleTime}>
                      {schedule.startTime} - {schedule.endTime}
                    </ThemedText>
                    <TouchableOpacity
                      onPress={() => handleDeleteSchedule(schedule.id)}
                    >
                      <FontAwesome name="trash" size={16} color="#ff6b6b" />
                    </TouchableOpacity>
                  </View>
                  
                  <ThemedText style={styles.scheduleDays}>
                    {schedule.weekDays.map(day => getDayName(day)).join(', ')}
                  </ThemedText>
                  
                  {schedule.description && (
                    <ThemedText style={styles.scheduleDescription}>
                      {schedule.description}
                    </ThemedText>
                  )}
                </View>
              ))
            )}
          </ThemedView>
        </ScrollView>
      )}
      
      {/* New Schedule Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <ThemedView style={styles.modalContent}>
            <ThemedText style={styles.modalTitle}>Nuevo horario</ThemedText>
            
            <ThemedText style={styles.inputLabel}>Días de la semana</ThemedText>
            <View style={styles.weekDaysContainer}>
              {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map(day => (
                <TouchableOpacity
                  key={day}
                  style={[
                    styles.dayButton,
                    newSchedule.weekDays.includes(day) && styles.dayButtonSelected
                  ]}
                  onPress={() => toggleWeekDay(day)}
                >
                  <ThemedText style={newSchedule.weekDays.includes(day) ? styles.dayTextSelected : styles.dayText}>
                    {getDayName(day).substring(0, 2)}
                  </ThemedText>
                </TouchableOpacity>
              ))}
            </View>
            
            <View style={styles.timeContainer}>
              <View style={styles.timeInput}>
                <ThemedText style={styles.inputLabel}>Hora inicio</ThemedText>
                <TextInput
                  style={styles.input}
                  value={newSchedule.startTime}
                  onChangeText={(text) => setNewSchedule({...newSchedule, startTime: text})}
                  placeholder="09:00"
                />
              </View>
              
              <View style={styles.timeInput}>
                <ThemedText style={styles.inputLabel}>Hora fin</ThemedText>
                <TextInput
                  style={styles.input}
                  value={newSchedule.endTime}
                  onChangeText={(text) => setNewSchedule({...newSchedule, endTime: text})}
                  placeholder="17:00"
                />
              </View>
            </View>
            
            <ThemedText style={styles.inputLabel}>Descripción (opcional)</ThemedText>
            <TextInput
              style={styles.textArea}
              value={newSchedule.description}
              onChangeText={(text) => setNewSchedule({...newSchedule, description: text})}
              placeholder="Añade una descripción para este horario"
              multiline
            />
            
            <View style={styles.buttonContainer}>
              <TouchableOpacity 
                style={styles.cancelButton}
                onPress={() => setModalVisible(false)}
              >
                <ThemedText style={styles.buttonText}>Cancelar</ThemedText>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.saveButton}
                onPress={handleCreateSchedule}
              >
                <ThemedText style={styles.buttonText}>Guardar</ThemedText>
              </TouchableOpacity>
            </View>
          </ThemedView>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
    padding: 16,
  },
  card: {
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2.22,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  addButton: {
    backgroundColor: '#4CAF50',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  teamName: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  teamDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  memberCount: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  emptyText: {
    fontStyle: 'italic',
    color: '#666',
    textAlign: 'center',
    marginVertical: 20,
  },
  scheduleItem: {
    padding: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.03)',
    marginBottom: 12,
  },
  scheduleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  scheduleTime: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  scheduleDays: {
    marginBottom: 8,
  },
  scheduleDescription: {
    fontStyle: 'italic',
    fontSize: 13,
    color: '#666',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    width: '90%',
    borderRadius: 8,
    padding: 20,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center',
  },
  inputLabel: {
    fontWeight: 'bold',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 4,
    padding: 8,
    marginBottom: 16,
  },
  textArea: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 4,
    padding: 8,
    marginBottom: 16,
    height: 80,
    textAlignVertical: 'top',
  },
  timeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10, // Add gap between fields
    marginBottom: 16,
  },
  timeInput: {
    flex: 1, // Use flex instead of fixed width
    maxWidth: '48%', // Ensure it doesn't exceed 48%
  },
  weekDaysContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  dayButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    margin: 4,
  },
  dayButtonSelected: {
    backgroundColor: '#2196F3',
  },
  dayText: {
    fontWeight: 'bold',
  },
  dayTextSelected: {
    fontWeight: 'bold',
    color: '#fff',
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  cancelButton: {
    flex: 1,
    padding: 12,
    borderRadius: 4,
    backgroundColor: '#9e9e9e',
    alignItems: 'center',
    marginRight: 8,
  },
  saveButton: {
    flex: 1,
    padding: 12,
    borderRadius: 4,
    backgroundColor: '#4CAF50',
    alignItems: 'center',
    marginLeft: 8,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
