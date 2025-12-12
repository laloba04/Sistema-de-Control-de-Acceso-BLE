import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator, 
  Alert,
  View,
  TextInput,
  Modal,
  Animated
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useFinance } from '@/context/FinanceContext';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import * as Haptics from 'expo-haptics';

// Datos mock para la demostración
const mockFinances: FinanceEntry[] = [
  { 
    id: '1', 
    teamId: 'mock-team-id',
    type: 'income', 
    amount: 1200, 
    concept: 'Pago de cliente',
    date: '2025-05-15',
    category: 'sales',
    description: 'Pago por servicios de diseño web',
    createdBy: 'mock-user-id',
    createdAt: { seconds: (new Date().getTime() / 1000), nanoseconds: 0 }
  },
  { 
    id: '2', 
    teamId: 'mock-team-id',
    type: 'expense', 
    amount: 350, 
    concept: 'Material de oficina',
    date: '2025-05-10',
    category: 'supplies',
    description: 'Compra de material para el equipo',
    createdBy: 'mock-user-id',
    createdAt: { seconds: (new Date().getTime() / 1000), nanoseconds: 0 }
  },
  { 
    id: '3', 
    teamId: 'mock-team-id',
    type: 'expense', 
    amount: 150, 
    concept: 'Suscripción software',
    date: '2025-05-05',
    category: 'services',
    description: 'Licencia mensual de software',
    createdBy: 'mock-user-id',
    createdAt: { seconds: (new Date().getTime() / 1000), nanoseconds: 0 }
  },
];

// Categorías para ingresos y gastos
const categories = {
  income: [
    { id: 'sales', name: 'Ventas' },
    { id: 'services', name: 'Servicios' },
    { id: 'investments', name: 'Inversiones' },
    { id: 'other_income', name: 'Otros ingresos' },
  ],
  expense: [
    { id: 'supplies', name: 'Suministros' },
    { id: 'services', name: 'Servicios' },
    { id: 'salaries', name: 'Salarios' },
    { id: 'rent', name: 'Alquiler' },
    { id: 'marketing', name: 'Marketing' },
    { id: 'other_expense', name: 'Otros gastos' },
  ]
};

import { FinanceEntry } from '@/firebase/finance';

export default function TeamFinancesScreen() {
  const { teamId } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { entries, stats, refreshFinances, addFinanceEntry, updateFinanceEntry, deleteFinanceEntry } = useFinance();
  
  const [finances, setFinances] = useState<FinanceEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [entryType, setEntryType] = useState<'income' | 'expense'>('income');
  const [amount, setAmount] = useState('');
  const [concept, setConcept] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]); // Formato YYYY-MM-DD
  const [editingEntry, setEditingEntry] = useState<FinanceEntry | null>(null);
  const [successAnimation] = useState(new Animated.Value(0));
  const [successMessage, setSuccessMessage] = useState('');
  
  // Estadísticas financieras
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalExpense, setTotalExpense] = useState(0);
  const [balance, setBalance] = useState(0);
  
  useEffect(() => {
    if (teamId) {
      loadFinances();
    }
  }, [teamId]);
  
  useEffect(() => {
    const income = finances
      .filter(entry => entry.type === 'income')
      .reduce((sum, entry) => sum + entry.amount, 0);
      
    const expense = finances
      .filter(entry => entry.type === 'expense')
      .reduce((sum, entry) => sum + entry.amount, 0);
      
    setTotalIncome(income);0
    setTotalExpense(expense);
    setBalance(income - expense);
  }, [finances]);
  
  const loadFinances = async () => {
    if (!teamId) return;
    
    try {
      setLoading(true);
      await refreshFinances(teamId as string);
      // Use mock data as fallback if no real data is available
      if (entries && entries.filter(entry => entry.teamId === teamId).length > 0) {
        setFinances(entries.filter(entry => entry.teamId === teamId));
      } else {
        setFinances(mockFinances);
      }
    } catch (error) {
      console.error('Error loading finances:', error);
      Alert.alert('Error', 'No se pudieron cargar los datos financieros');
    } finally {
      setLoading(false);
    }
  };
  
  const handleCreateEntry = () => {
    setEditingEntry(null);
    setEntryType('income');
    setAmount('');
    setConcept('');
    setCategory('');
    setDescription('');
    setDate(new Date().toISOString().split('T')[0]);
    setModalVisible(true);
  };
  
  const handleEditEntry = (entry: FinanceEntry) => {
    setEditingEntry(entry);
    setEntryType(entry.type);
    setAmount(entry.amount.toString());
    setConcept(entry.concept);
    setCategory(entry.category);
    setDescription(entry.description || '');
    setDate(entry.date);
    setModalVisible(true);
  };
  
  const handleSaveEntry = async () => {
    if (!concept.trim() || !amount || parseFloat(amount) <= 0 || !category) {
      Alert.alert('Error', 'Por favor complete todos los campos obligatorios');
      return;
    }
    
    if (!user || !teamId) {
      Alert.alert('Error', 'No se pudo identificar el equipo o usuario');
      return;
    }
    
    try {
      const entryData: Omit<FinanceEntry, 'id' | 'createdAt' | 'updatedAt'> = {
        teamId: teamId as string,
        type: entryType,
        amount: parseFloat(amount),
        concept: concept.trim(),
        category,
        date,
        description: description.trim(),
        createdBy: user.uid
      };
      
      if (editingEntry && editingEntry.id) {
        // Actualizar entrada existente
        await updateFinanceEntry(editingEntry.id, entryData);
        setSuccessMessage('Registro actualizado correctamente');
      } else {
        // Crear nueva entrada
        await addFinanceEntry(entryData);
        setSuccessMessage('Registro añadido correctamente');
      }
      
      // Refrescar los datos
      await refreshFinances(teamId as string);
      
      setModalVisible(false);
      
      // Mostrar animación de éxito
      Animated.timing(successAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true
      }).start(() => {
        setTimeout(() => {
          Animated.timing(successAnimation, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true
          }).start(() => {
            setSuccessMessage('');
          });
        }, 2000);
      });
      
    } catch (error) {
      console.error('Error saving finance entry:', error);
      Alert.alert('Error', 'No se pudo guardar el registro');
    }
  };
  
  const handleDeleteEntry = (entryId: string) => {
    Alert.alert(
      'Confirmar eliminación',
      '¿Estás seguro de que quieres eliminar este registro?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteFinanceEntry(entryId);
              if (teamId) {
                await refreshFinances(teamId as string);
              }
              
              setSuccessMessage('Registro eliminado correctamente');
              
              Animated.timing(successAnimation, {
                toValue: 1,
                duration: 300,
                useNativeDriver: true
              }).start(() => {
                setTimeout(() => {
                  Animated.timing(successAnimation, {
                    toValue: 0,
                    duration: 300,
                    useNativeDriver: true
                  }).start(() => {
                    setSuccessMessage('');
                  });
                }, 2000);
              });
            } catch (error) {
              console.error('Error deleting finance entry:', error);
              Alert.alert('Error', 'No se pudo eliminar el registro');
            }
          }
        }
      ]
    );
  };
  
  const getCategoryName = (categoryId: string | undefined, type: 'income' | 'expense') => {
    if (!categoryId) return 'Sin categoría';
    
    const categoryList = type === 'income' ? categories.income : categories.expense;
    const found = categoryList.find(c => c.id === categoryId);
    return found ? found.name : categoryId;
  };
  
  const renderFinanceItem = ({ item }: { item: FinanceEntry }) => {
    if (!item) return null;
    
    const entryId = item.id || '';
    
    return (
      <TouchableOpacity
        style={styles.financeItem}
        onPress={() => handleEditEntry(item)}
      >
        <View style={styles.financeHeader}>
          <View style={styles.conceptContainer}>
            <ThemedText style={styles.concept}>{item.concept}</ThemedText>
            <ThemedText style={styles.date}>{item.date}</ThemedText>
          </View>
          
          <View style={styles.amountContainer}>
            <ThemedText style={[
              styles.amount,
              item.type === 'income' ? styles.incomeText : styles.expenseText
            ]}>
              {item.type === 'income' ? '+' : '-'} {item.amount.toFixed(2)} €
            </ThemedText>
            
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => entryId && handleDeleteEntry(entryId)}
            >
              <FontAwesome name="trash" size={16} color="#FF3B30" />
            </TouchableOpacity>
          </View>
        </View>
        
        <View style={styles.financeDetails}>
          <View style={styles.categoryTag}>
            <ThemedText style={styles.categoryText}>
              {getCategoryName(item.category, item.type)}
            </ThemedText>
          </View>
          
          {item.description ? (
            <ThemedText style={styles.description}>{item.description}</ThemedText>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };
  
  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={styles.loadingText}>Cargando datos financieros...</ThemedText>
      </ThemedView>
    );
  }
  
  return (
    <>
      <Stack.Screen options={{ title: 'Finanzas del Equipo' }} />
      <ThemedView style={styles.container}>
        {successMessage ? (
          <Animated.View 
            style={[
              styles.successMessage, 
              { opacity: successAnimation }
            ]}
          >
            <FontAwesome name="check-circle" size={20} color="#4CAF50" />
            <ThemedText style={styles.successText}>{successMessage}</ThemedText>
          </Animated.View>
        ) : null}
        
        {/* Dashboard de finanzas */}
        <ThemedView style={styles.dashboard}>
          <View style={styles.dashboardItem}>
            <ThemedText style={styles.dashboardTitle}>Ingresos</ThemedText>
            <ThemedText style={[styles.dashboardAmount, styles.incomeText]}>
              {totalIncome.toFixed(2)} €
            </ThemedText>
          </View>
          
          <View style={styles.dashboardDivider} />
          
          <View style={styles.dashboardItem}>
            <ThemedText style={styles.dashboardTitle}>Gastos</ThemedText>
            <ThemedText style={[styles.dashboardAmount, styles.expenseText]}>
              {totalExpense.toFixed(2)} €
            </ThemedText>
          </View>
          
          <View style={styles.dashboardDivider} />
          
          <View style={styles.dashboardItem}>
            <ThemedText style={styles.dashboardTitle}>Balance</ThemedText>
            <ThemedText style={[
              styles.dashboardAmount, 
              balance >= 0 ? styles.incomeText : styles.expenseText
            ]}>
              {balance.toFixed(2)} €
            </ThemedText>
          </View>
        </ThemedView>
        
        {/* Acciones rápidas */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity 
            style={[styles.actionButton, styles.incomeButton]}
            onPress={() => {
              setEntryType('income');
              handleCreateEntry();
            }}
          >
            <FontAwesome name="plus" size={16} color="#fff" />
            <ThemedText style={styles.actionButtonText}>Ingreso</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.expenseButton]}
            onPress={() => {
              setEntryType('expense');
              handleCreateEntry();
            }}
          >
            <FontAwesome name="minus" size={16} color="#fff" />
            <ThemedText style={styles.actionButtonText}>Gasto</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.reportButton]}
            onPress={() => {
              Alert.alert('Informes', 'Función de informes próximamente');
            }}
          >
            <FontAwesome name="file-text-o" size={16} color="#fff" />
            <ThemedText style={styles.actionButtonText}>Informes</ThemedText>
          </TouchableOpacity>
        </View>
        
        {/* Lista de transacciones */}
        <View style={styles.listHeader}>
          <ThemedText style={styles.listTitle}>Transacciones</ThemedText>
        </View>
        
        {finances.length > 0 ? (
          <FlatList
            data={finances}
            renderItem={renderFinanceItem}
            keyExtractor={(item) => item.id || String(Date.now())}
            style={styles.financesList}
            contentContainerStyle={styles.financeListContent}
          />
        ) : (
          <ThemedView style={styles.emptyContainer}>
            <FontAwesome name="money" size={50} color="#ccc" />
            <ThemedText style={styles.emptyText}>No hay registros financieros</ThemedText>
            <ThemedText style={styles.emptySubtext}>
              Añade ingresos y gastos para empezar a gestionar las finanzas del equipo
            </ThemedText>
          </ThemedView>
        )}
        
        {/* Modal para crear/editar entradas */}
        <Modal
          visible={modalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setModalVisible(false)}
        >
          <ThemedView style={styles.modalContainer}>
            <ThemedView style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <ThemedText type="subtitle">
                  {editingEntry ? 'Editar Registro' : 'Nuevo Registro'}
                </ThemedText>
                
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setModalVisible(false)}
                >
                  <FontAwesome name="times" size={20} color="#666" />
                </TouchableOpacity>
              </View>
              
              {/* Tipo de entrada */}
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Tipo de registro</ThemedText>
                <View style={styles.segmentedControl}>
                  <TouchableOpacity
                    style={[
                      styles.segmentButton,
                      entryType === 'income' && styles.activeSegment,
                      { borderTopLeftRadius: 6, borderBottomLeftRadius: 6 }
                    ]}
                    onPress={() => setEntryType('income')}
                  >
                    <ThemedText style={[
                      styles.segmentText,
                      entryType === 'income' && styles.activeSegmentText
                    ]}>Ingreso</ThemedText>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={[
                      styles.segmentButton,
                      entryType === 'expense' && styles.activeSegment,
                      { borderTopRightRadius: 6, borderBottomRightRadius: 6 }
                    ]}
                    onPress={() => setEntryType('expense')}
                  >
                    <ThemedText style={[
                      styles.segmentText,
                      entryType === 'expense' && styles.activeSegmentText
                    ]}>Gasto</ThemedText>
                  </TouchableOpacity>
                </View>
              </View>
              
              {/* Cantidad */}
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Cantidad (€) *</ThemedText>
                <View style={styles.amountInputContainer}>
                  <TextInput
                    style={styles.input}
                    value={amount}
                    onChangeText={setAmount}
                    placeholder="0.00"
                    placeholderTextColor="#999"
                    keyboardType="decimal-pad"
                  />
                  <ThemedText style={styles.currencySymbol}>€</ThemedText>
                </View>
              </View>
              
              {/* Concepto */}
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Concepto *</ThemedText>
                <TextInput
                  style={styles.input}
                  value={concept}
                  onChangeText={setConcept}
                  placeholder="Ej: Pago de cliente"
                  placeholderTextColor="#999"
                />
              </View>
              
              {/* Categoría */}
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Categoría *</ThemedText>
                <View style={styles.categoriesContainer}>
                  {(entryType === 'income' ? categories.income : categories.expense).map((cat) => (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.categoryOption,
                        category === cat.id && styles.selectedCategory
                      ]}
                      onPress={() => setCategory(cat.id)}
                    >
                      <ThemedText style={[
                        styles.categoryOptionText,
                        category === cat.id && styles.selectedCategoryText
                      ]}>
                        {cat.name}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              
              {/* Fecha */}
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Fecha</ThemedText>
                <TextInput
                  style={styles.input}
                  value={date}
                  onChangeText={setDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#999"
                />
              </View>
              
              {/* Descripción */}
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Descripción (opcional)</ThemedText>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Añade detalles adicionales..."
                  placeholderTextColor="#999"
                  multiline
                  numberOfLines={3}
                />
              </View>
              
              {/* Botones */}
              <View style={styles.modalFooter}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setModalVisible(false)}
                >
                  <ThemedText>Cancelar</ThemedText>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[
                    styles.saveButton,
                    (!concept.trim() || !amount || parseFloat(amount) <= 0 || !category) && styles.disabledButton
                  ]}
                  onPress={handleSaveEntry}
                  disabled={!concept.trim() || !amount || parseFloat(amount) <= 0 || !category}
                >
                  <ThemedText style={styles.saveButtonText}>Guardar</ThemedText>
                </TouchableOpacity>
              </View>
            </ThemedView>
          </ThemedView>
        </Modal>
      </ThemedView>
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
  loadingText: {
    marginTop: 16,
    color: '#666',
  },
  dashboard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
  },
  dashboardItem: {
    flex: 1,
    alignItems: 'center',
  },
  dashboardDivider: {
    width: 1,
    backgroundColor: '#eee',
  },
  dashboardTitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  dashboardAmount: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  incomeText: {
    color: '#4CAF50',
  },
  expenseText: {
    color: '#F44336',
  },
  actionsContainer: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  incomeButton: {
    backgroundColor: '#4CAF50',
  },
  expenseButton: {
    backgroundColor: '#F44336',
  },
  reportButton: {
    backgroundColor: '#607D8B',
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: '500',
    marginLeft: 6,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  listTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  financesList: {
    flex: 1,
  },
  financeListContent: {
    paddingBottom: 20,
  },
  financeItem: {
    backgroundColor: '#f8f8f8',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  financeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  conceptContainer: {
    flex: 1,
  },
  concept: {
    fontSize: 16,
    fontWeight: '500',
  },
  date: {
    fontSize: 12,
    color: '#666',
  },
  amountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  amount: {
    fontSize: 16,
    fontWeight: 'bold',
    marginRight: 10,
  },
  deleteButton: {
    padding: 4,
  },
  financeDetails: {
    marginTop: 4,
  },
  categoryTag: {
    backgroundColor: '#E3F2FD',
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 12,
    marginBottom: 4,
  },
  categoryText: {
    color: '#0D47A1',
    fontSize: 12,
  },
  description: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    textAlign: 'center',
    color: '#666',
  },
  successMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  successText: {
    color: '#4CAF50',
    marginLeft: 8,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalContent: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  closeButton: {
    padding: 6,
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
  },
  currencySymbol: {
    paddingRight: 12,
    fontSize: 16,
    fontWeight: '500',
  },
  categoriesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  categoryOption: {
    backgroundColor: '#f2f2f2',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginRight: 8,
    marginBottom: 8,
  },
  categoryOptionText: {
    fontSize: 14,
  },
  selectedCategory: {
    backgroundColor: '#007BFF',
  },
  selectedCategoryText: {
    color: '#fff',
  },
  segmentedControl: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    overflow: 'hidden',
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segmentText: {
    color: '#666',
  },
  activeSegment: {
    backgroundColor: '#007BFF',
  },
  activeSegmentText: {
    color: '#fff',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 10,
  },
  cancelButton: {
    padding: 10,
    marginRight: 10,
  },
  saveButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  disabledButton: {
    backgroundColor: '#ccc',
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
