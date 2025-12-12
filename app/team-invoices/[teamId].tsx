import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  View, 
  ScrollView, 
  TouchableOpacity, 
  FlatList, 
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  Animated
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useFinance } from '@/context/FinanceContext';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import * as Haptics from 'expo-haptics';
import { Invoice, Budget } from '@/firebase/finance';

export default function TeamInvoicesScreen() {
  const { teamId } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { invoices, budgets, loading, refreshInvoices, refreshBudgets, addInvoice, updateInvoice, deleteInvoice, addBudget, updateBudget, deleteBudget, convertBudgetToInvoice } = useFinance();
  
  const [activeTab, setActiveTab] = useState<'invoices' | 'budgets'>('invoices');
  const [invoiceModalVisible, setInvoiceModalVisible] = useState(false);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [clientModalVisible, setClientModalVisible] = useState(false);
  const [itemModalVisible, setItemModalVisible] = useState(false);
  
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  
  // Fields for invoice/budget
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientTaxId, setClientTaxId] = useState('');
  
  const [items, setItems] = useState<Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    tax?: number;
  }>>([]);
  
  const [currentItem, setCurrentItem] = useState<{
    index: number;
    description: string;
    quantity: number;
    unitPrice: number;
    tax: number;
  } | null>(null);
  
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  
  // Animation for success message
  const [successMessage, setSuccessMessage] = useState('');
  const [successAnimation] = useState(new Animated.Value(0));
  
  useEffect(() => {
    if (!teamId) return;
    
    loadData();
  }, [teamId]);
  
  const loadData = async () => {
    try {
      await Promise.all([
        refreshInvoices(teamId as string),
        refreshBudgets(teamId as string)
      ]);
    } catch (error) {
      console.error('Error loading invoices/budgets:', error);
      Alert.alert('Error', 'No se pudieron cargar las facturas y presupuestos');
    }
  };
  
  const resetForm = () => {
    setClientName('');
    setClientEmail('');
    setClientAddress('');
    setClientTaxId('');
    setItems([]);
    setCurrentItem(null);
    setIssueDate(new Date().toISOString().split('T')[0]);
    setDueDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]); // 30 days later
    setValidUntil(new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]); // 90 days later
    setNotes('');
  };
  
  const handleCreateInvoice = () => {
    setEditingInvoice(null);
    resetForm();
    setInvoiceModalVisible(true);
  };
  
  const handleCreateBudget = () => {
    setEditingBudget(null);
    resetForm();
    setBudgetModalVisible(true);
  };
  
  const handleEditInvoice = (invoice: Invoice) => {
    setEditingInvoice(invoice);
    
    // Fill form with invoice data
    setClientName(invoice.client.name);
    setClientEmail(invoice.client.email || '');
    setClientAddress(invoice.client.address || '');
    setClientTaxId(invoice.client.taxId || '');
    setItems([...invoice.items]);
    setIssueDate(invoice.issueDate);
    setDueDate(invoice.dueDate);
    setNotes(invoice.notes || '');
    
    setInvoiceModalVisible(true);
  };
  
  const handleEditBudget = (budget: Budget) => {
    setEditingBudget(budget);
    
    // Fill form with budget data
    setClientName(budget.client.name);
    setClientEmail(budget.client.email || '');
    setClientAddress(budget.client.address || '');
    setClientTaxId(budget.client.taxId || '');
    setItems([...budget.items]);
    setIssueDate(budget.issueDate);
    setValidUntil(budget.validUntil);
    setNotes(budget.notes || '');
    setBudgetModalVisible(true);
  };
  
  const handleSaveInvoice = async () => {
    if (!clientName || items.length === 0) {
      Alert.alert('Error', 'Por favor complete todos los campos obligatorios y añada al menos un concepto a la factura.');
      return;
    }
    
    try {
      let subtotal = 0;
      let tax = 0;
      
      items.forEach(item => {
        const itemSubtotal = item.quantity * item.unitPrice;
        subtotal += itemSubtotal;
        tax += itemSubtotal * ((item.tax || 0) / 100);
      });
      
      const total = subtotal + tax;
      
      // Creamos los datos básicos de la factura sin incluir campos opcionales con valores undefined
      const invoiceDataBase = {
        teamId: teamId as string,
        invoiceNumber: editingInvoice?.invoiceNumber || '',
        client: {
          name: clientName,
          // Solo incluimos estos campos si tienen valores
          ...(clientEmail ? { email: clientEmail } : {}),
          ...(clientAddress ? { address: clientAddress } : {}),
          ...(clientTaxId ? { taxId: clientTaxId } : {})
        },
        items,
        subtotal,
        tax,
        total,
        status: editingInvoice?.status || 'draft',
        issueDate,
        dueDate,
        // Solo incluimos paymentDate si existe
        ...(editingInvoice?.paymentDate ? { paymentDate: editingInvoice.paymentDate } : {}),
        // Solo incluimos notes si tiene contenido
        ...(notes ? { notes } : {}),
        createdBy: user!.uid
      };
      
      // Solo incluimos el ID si estamos editando una factura existente
      const invoiceData: Invoice = editingInvoice 
        ? { ...invoiceDataBase, id: editingInvoice.id } 
        : invoiceDataBase;
      
      if (editingInvoice) {
        await updateInvoice(editingInvoice.id!, invoiceData);
        setSuccessMessage('Factura actualizada correctamente');
      } else {
        await addInvoice(invoiceData);
        setSuccessMessage('Factura creada correctamente');
      }
      
      setInvoiceModalVisible(false);
      
      // Show success animation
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
      console.error('Error saving invoice:', error);
      Alert.alert('Error', 'No se pudo guardar la factura');
    }
  };
  
  const handleSaveBudget = async () => {
    if (!clientName || items.length === 0) {
      Alert.alert('Error', 'Por favor complete todos los campos obligatorios y añada al menos un concepto al presupuesto.');
      return;
    }
    
    try {
      let subtotal = 0;
      let tax = 0;
      
      items.forEach(item => {
        const itemSubtotal = item.quantity * item.unitPrice;
        subtotal += itemSubtotal;
        tax += itemSubtotal * ((item.tax || 0) / 100);
      });
      
      const total = subtotal + tax;
      
      // Creamos los datos básicos del presupuesto sin incluir campos opcionales con valores undefined
      const budgetDataBase = {
        teamId: teamId as string,
        budgetNumber: editingBudget?.budgetNumber || '',
        client: {
          name: clientName,
          // Solo incluimos estos campos si tienen valores
          ...(clientEmail ? { email: clientEmail } : {}),
          ...(clientAddress ? { address: clientAddress } : {}),
          ...(clientTaxId ? { taxId: clientTaxId } : {})
        },
        items,
        subtotal,
        tax,
        total,
        status: editingBudget?.status || 'draft',
        issueDate,
        validUntil,
        // Solo incluimos acceptedDate si existe
        ...(editingBudget?.acceptedDate ? { acceptedDate: editingBudget.acceptedDate } : {}),
        // Solo incluimos notes si tiene contenido
        ...(notes ? { notes } : {}),
        createdBy: user!.uid
      };
      
      // Solo incluimos el ID si estamos editando un presupuesto existente
      const budgetData: Budget = editingBudget
        ? { ...budgetDataBase, id: editingBudget.id }
        : budgetDataBase;
      
      if (editingBudget) {
        await updateBudget(editingBudget.id!, budgetData);
        setSuccessMessage('Presupuesto actualizado correctamente');
      } else {
        await addBudget(budgetData);
        setSuccessMessage('Presupuesto creado correctamente');
      }
      
      setBudgetModalVisible(false);
      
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
      console.error('Error saving budget:', error);
      Alert.alert('Error', 'No se pudo guardar el presupuesto');
    }
  };
  
  const handleDeleteInvoice = (invoiceId: string) => {
    Alert.alert(
      'Confirmar eliminación',
      '¿Estás seguro de que quieres eliminar esta factura?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteInvoice(invoiceId);
              setSuccessMessage('Factura eliminada correctamente');
              
              // Show success animation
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
              console.error('Error deleting invoice:', error);
              Alert.alert('Error', 'No se pudo eliminar la factura');
            }
          }
        }
      ]
    );
  };
  
  const handleDeleteBudget = (budgetId: string) => {
    Alert.alert(
      'Confirmar eliminación',
      '¿Estás seguro de que quieres eliminar este presupuesto?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteBudget(budgetId);
              setSuccessMessage('Presupuesto eliminado correctamente');
              
              // Show success animation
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
              console.error('Error deleting budget:', error);
              Alert.alert('Error', 'No se pudo eliminar el presupuesto');
            }
          }
        }
      ]
    );
  };
  
  const handleUpdateInvoiceStatus = (invoice: Invoice, newStatus: Invoice['status']) => {
    Alert.alert(
      'Cambiar estado',
      `¿Deseas cambiar el estado de la factura a "${getStatusName(newStatus)}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cambiar',
          onPress: async () => {
            try {
              let updateData: Partial<Invoice> = { status: newStatus };
              
              // If changing to paid, set payment date to today
              if (newStatus === 'paid' && invoice.status !== 'paid') {
                updateData.paymentDate = new Date().toISOString().split('T')[0];
              }
              
              await updateInvoice(invoice.id!, updateData);
              setSuccessMessage(`Estado de factura cambiado a "${getStatusName(newStatus)}"`);
              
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
              console.error('Error updating invoice status:', error);
              Alert.alert('Error', 'No se pudo cambiar el estado de la factura');
            }
          }
        }
      ]
    );
  };
  
  const handleUpdateBudgetStatus = (budget: Budget, newStatus: Budget['status']) => {
    Alert.alert(
      'Cambiar estado',
      `¿Deseas cambiar el estado del presupuesto a "${getStatusName(newStatus)}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cambiar',
          onPress: async () => {
            try {
              let updateData: Partial<Budget> = { status: newStatus };
              
              // If changing to accepted, set accepted date to today
              if (newStatus === 'accepted' && budget.status !== 'accepted') {
                updateData.acceptedDate = new Date().toISOString().split('T')[0];
              }
              
              await updateBudget(budget.id!, updateData);
              setSuccessMessage(`Estado de presupuesto cambiado a "${getStatusName(newStatus)}"`);
              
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
              console.error('Error updating budget status:', error);
              Alert.alert('Error', 'No se pudo cambiar el estado del presupuesto');
            }
          }
        }
      ]
    );
  };
  
  const handleConvertBudgetToInvoice = (budgetId: string) => {
    Alert.alert(
      'Convertir a factura',
      '¿Deseas convertir este presupuesto en factura?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Convertir',
          onPress: async () => {
            try {
              await convertBudgetToInvoice(budgetId);
              setSuccessMessage('Presupuesto convertido a factura correctamente');
              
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
              console.error('Error converting budget to invoice:', error);
              Alert.alert('Error', 'No se pudo convertir el presupuesto en factura');
            }
          }
        }
      ]
    );
  };
  
  const handleAddItem = () => {
    setCurrentItem({
      index: -1,
      description: '',
      quantity: 1,
      unitPrice: 0,
      tax: 21
    });
    setItemModalVisible(true);
  };
  
  const handleEditItem = (index: number) => {
    const item = items[index];
    setCurrentItem({
      index,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      tax: item.tax || 0
    });
    setItemModalVisible(true);
  };
  
  const handleSaveItem = () => {
    if (!currentItem || !currentItem.description || currentItem.quantity <= 0 || currentItem.unitPrice < 0) {
      Alert.alert('Error', 'Por favor complete todos los campos correctamente');
      return;
    }
    
    const newItem = {
      description: currentItem.description,
      quantity: currentItem.quantity,
      unitPrice: currentItem.unitPrice,
      tax: currentItem.tax
    };
    
    if (currentItem.index >= 0) {
      const newItems = [...items];
      newItems[currentItem.index] = newItem;
      setItems(newItems);
    } else {
      // Add new item
      setItems([...items, newItem]);
    }
    
    setItemModalVisible(false);
  };
  
  const handleRemoveItem = (index: number) => {
    const newItems = [...items];
    newItems.splice(index, 1);
    setItems(newItems);
  };
  
  const handleOpenClientModal = () => {
    setClientModalVisible(true);
  };
  
  const handleSaveClient = () => {
    if (!clientName) {
      Alert.alert('Error', 'El nombre del cliente es obligatorio');
      return;
    }
    
    setClientModalVisible(false);
  };
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft':
        return '#FFC107'; // Yellow
      case 'sent':
        return '#2196F3'; // Blue
      case 'paid':
        return '#4CAF50'; // Green
      case 'overdue':
        return '#F44336'; // Red
      case 'cancelled':
        return '#9E9E9E'; // Grey
      case 'accepted':
        return '#4CAF50'; // Green
      case 'rejected':
        return '#F44336'; // Red
      case 'expired':
        return '#9E9E9E'; // Grey
      default:
        return '#9E9E9E'; // Grey
    }
  };
  
  const getStatusName = (status: string) => {
    switch (status) {
      case 'draft':
        return 'Borrador';
      case 'sent':
        return 'Enviada';
      case 'paid':
        return 'Pagada';
      case 'overdue':
        return 'Vencida';
      case 'cancelled':
        return 'Cancelada';
      case 'accepted':
        return 'Aceptado';
      case 'rejected':
        return 'Rechazado';
      case 'expired':
        return 'Expirado';
      default:
        return status;
    }
  };
  
  const renderInvoiceItem = ({ item }: { item: Invoice }) => {
    return (
      <TouchableOpacity
        style={styles.listItem}
        onPress={() => handleEditInvoice(item)}
      >
        <View style={styles.listItemHeader}>
          <View>
            <ThemedText style={styles.listItemNumber}>{item.invoiceNumber}</ThemedText>
            <ThemedText style={styles.listItemClient}>{item.client.name}</ThemedText>
          </View>
          
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
            <ThemedText style={styles.statusText}>{getStatusName(item.status)}</ThemedText>
          </View>
        </View>
        
        <View style={styles.listItemDetails}>
          <View style={styles.listItemDetail}>
            <FontAwesome name="calendar" size={12} color="#666" />
            <ThemedText style={styles.listItemDetailText}>
              {item.issueDate}
            </ThemedText>
          </View>
          
          <View style={styles.listItemDetail}>
            <FontAwesome name="clock-o" size={12} color="#666" />
            <ThemedText style={styles.listItemDetailText}>
              Vence: {item.dueDate}
            </ThemedText>
          </View>
        </View>
        
        <ThemedText style={styles.listItemAmount}>{item.total.toFixed(2)} €</ThemedText>
        
        <View style={styles.listItemActions}>
          {item.status !== 'paid' && (
            <TouchableOpacity 
              style={[styles.actionButton, styles.paidButton]}
              onPress={() => handleUpdateInvoiceStatus(item, 'paid')}
            >
              <FontAwesome name="check" size={14} color="#fff" />
              <ThemedText style={styles.actionButtonText}>Marcar pagada</ThemedText>
            </TouchableOpacity>
          )}
          
          {item.status === 'draft' && (
            <TouchableOpacity 
              style={[styles.actionButton, styles.sentButton]}
              onPress={() => handleUpdateInvoiceStatus(item, 'sent')}
            >
              <FontAwesome name="paper-plane" size={14} color="#fff" />
              <ThemedText style={styles.actionButtonText}>Marcar enviada</ThemedText>
            </TouchableOpacity>
          )}
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => handleDeleteInvoice(item.id!)}
          >
            <FontAwesome name="trash" size={14} color="#fff" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };
  
  const renderBudgetItem = ({ item }: { item: Budget }) => {
    return (
      <TouchableOpacity
        style={styles.listItem}
        onPress={() => handleEditBudget(item)}
      >
        <View style={styles.listItemHeader}>
          <View>
            <ThemedText style={styles.listItemNumber}>{item.budgetNumber}</ThemedText>
            <ThemedText style={styles.listItemClient}>{item.client.name}</ThemedText>
          </View>
          
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
            <ThemedText style={styles.statusText}>{getStatusName(item.status)}</ThemedText>
          </View>
        </View>
        
        <View style={styles.listItemDetails}>
          <View style={styles.listItemDetail}>
            <FontAwesome name="calendar" size={12} color="#666" />
            <ThemedText style={styles.listItemDetailText}>
              {item.issueDate}
            </ThemedText>
          </View>
          
          <View style={styles.listItemDetail}>
            <FontAwesome name="clock-o" size={12} color="#666" />
            <ThemedText style={styles.listItemDetailText}>
              Válido hasta: {item.validUntil}
            </ThemedText>
          </View>
        </View>
        
        <ThemedText style={styles.listItemAmount}>{item.total.toFixed(2)} €</ThemedText>
        
        <View style={styles.listItemActions}>
          {item.status === 'draft' && (
            <TouchableOpacity 
              style={[styles.actionButton, styles.sentButton]}
              onPress={() => handleUpdateBudgetStatus(item, 'sent')}
            >
              <FontAwesome name="paper-plane" size={14} color="#fff" />
              <ThemedText style={styles.actionButtonText}>Marcar enviado</ThemedText>
            </TouchableOpacity>
          )}
          
          {item.status !== 'accepted' && item.status !== 'rejected' && (
            <TouchableOpacity 
              style={[styles.actionButton, styles.paidButton]}
              onPress={() => handleUpdateBudgetStatus(item, 'accepted')}
            >
              <FontAwesome name="check" size={14} color="#fff" />
              <ThemedText style={styles.actionButtonText}>Aceptado</ThemedText>
            </TouchableOpacity>
          )}
          
          {item.status === 'accepted' && (
            <TouchableOpacity 
              style={[styles.actionButton, styles.convertButton]}
              onPress={() => handleConvertBudgetToInvoice(item.id!)}
            >
              <FontAwesome name="exchange" size={14} color="#fff" />
              <ThemedText style={styles.actionButtonText}>Convertir a factura</ThemedText>
            </TouchableOpacity>
          )}
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => handleDeleteBudget(item.id!)}
          >
            <FontAwesome name="trash" size={14} color="#fff" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };
  
  const renderItemRow = ({ item, index }: { item: any, index: number }) => {
    return (
      <View style={styles.itemRow}>
        <View style={styles.itemInfo}>
          <ThemedText style={styles.itemDescription}>{item.description}</ThemedText>
          <ThemedText style={styles.itemDetails}>
            {item.quantity} x {item.unitPrice.toFixed(2)} € {item.tax > 0 ? `(+${item.tax}% IVA)` : ''}
          </ThemedText>
        </View>
        
        <ThemedText style={styles.itemTotal}>
          {(item.quantity * item.unitPrice).toFixed(2)} €
        </ThemedText>
        
        <View style={styles.itemActions}>
          <TouchableOpacity
            style={styles.itemEditButton}
            onPress={() => handleEditItem(index)}
          >
            <FontAwesome name="pencil" size={16} color="#2196F3" />
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.itemDeleteButton}
            onPress={() => handleRemoveItem(index)}
          >
            <FontAwesome name="trash" size={16} color="#F44336" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };
  
  if (loading && !invoices.length && !budgets.length) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={styles.loadingText}>Cargando...</ThemedText>
      </ThemedView>
    );
  }
  
  return (
    <>
      <Stack.Screen options={{ title: 'Facturas y Presupuestos' }} />
      <ThemedView style={styles.container}>
        {/* Success Message */}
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
        
        {/* Tabs */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'invoices' && styles.activeTab]}
            onPress={() => setActiveTab('invoices')}
          >
            <FontAwesome 
              name="file-text-o" 
              size={16} 
              color={activeTab === 'invoices' ? "#007BFF" : "#666"} 
            />
            <ThemedText 
              style={[
                styles.tabText,
                activeTab === 'invoices' && styles.activeTabText
              ]}
            >
              Facturas ({invoices.length})
            </ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.tab, activeTab === 'budgets' && styles.activeTab]}
            onPress={() => setActiveTab('budgets')}
          >
            <FontAwesome 
              name="calculator" 
              size={16} 
              color={activeTab === 'budgets' ? "#007BFF" : "#666"} 
            />
            <ThemedText 
              style={[
                styles.tabText,
                activeTab === 'budgets' && styles.activeTabText
              ]}
            >
              Presupuestos ({budgets.length})
            </ThemedText>
          </TouchableOpacity>
        </View>
        
        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          {activeTab === 'invoices' ? (
            <TouchableOpacity
              style={styles.createButton}
              onPress={handleCreateInvoice}
            >
              <FontAwesome name="plus" size={16} color="#fff" />
              <ThemedText style={styles.createButtonText}>Nueva Factura</ThemedText>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.createButton}
              onPress={handleCreateBudget}
            >
              <FontAwesome name="plus" size={16} color="#fff" />
              <ThemedText style={styles.createButtonText}>Nuevo Presupuesto</ThemedText>
            </TouchableOpacity>
          )}
        </View>
        
        {/* List Content */}
        {activeTab === 'invoices' ? (
          invoices.length > 0 ? (
            <FlatList
              data={invoices}
              renderItem={renderInvoiceItem}
              keyExtractor={item => item.id!}
              contentContainerStyle={styles.listContent}
            />
          ) : (
            <View style={styles.emptyContainer}>
              <FontAwesome name="file-text-o" size={50} color="#ccc" />
              <ThemedText style={styles.emptyText}>No hay facturas</ThemedText>
              <ThemedText style={styles.emptySubText}>
                Crea una nueva factura para comenzar a gestionar tus ventas
              </ThemedText>
            </View>
          )
        ) : (
          budgets.length > 0 ? (
            <FlatList
              data={budgets}
              renderItem={renderBudgetItem}
              keyExtractor={item => item.id!}
              contentContainerStyle={styles.listContent}
            />
          ) : (
            <View style={styles.emptyContainer}>
              <FontAwesome name="calculator" size={50} color="#ccc" />
              <ThemedText style={styles.emptyText}>No hay presupuestos</ThemedText>
              <ThemedText style={styles.emptySubText}>
                Crea un nuevo presupuesto para comenzar a gestionar tus ventas
              </ThemedText>
            </View>
          )
        )}
        
        {/* Invoice Modal */}
        <Modal
          visible={invoiceModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setInvoiceModalVisible(false)}
        >
          <ThemedView style={styles.modalContainer}>
            <ThemedView style={styles.modalContent}>
              <ScrollView>
                <View style={styles.modalHeader}>
                  <ThemedText style={styles.modalTitle}>
                    {editingInvoice ? 'Editar Factura' : 'Nueva Factura'}
                  </ThemedText>
                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={() => setInvoiceModalVisible(false)}
                  >
                    <FontAwesome name="times" size={20} color="#666" />
                  </TouchableOpacity>
                </View>
                
                {/* Client information */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <ThemedText style={styles.sectionTitle}>Cliente</ThemedText>
                    <TouchableOpacity
                      style={styles.sectionButton}
                      onPress={handleOpenClientModal}
                    >
                      <FontAwesome name="pencil" size={14} color="#007BFF" />
                    </TouchableOpacity>
                  </View>
                  
                  {clientName ? (
                    <View style={styles.clientInfo}>
                      <ThemedText style={styles.clientName}>{clientName}</ThemedText>
                      {clientTaxId && <ThemedText style={styles.clientDetail}>NIF/CIF: {clientTaxId}</ThemedText>}
                      {clientEmail && <ThemedText style={styles.clientDetail}>{clientEmail}</ThemedText>}
                      {clientAddress && <ThemedText style={styles.clientDetail}>{clientAddress}</ThemedText>}
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.addClientButton}
                      onPress={handleOpenClientModal}
                    >
                      <FontAwesome name="plus" size={16} color="#007BFF" />
                      <ThemedText style={styles.addClientText}>Añadir cliente</ThemedText>
                    </TouchableOpacity>
                  )}
                </View>
                
                {/* Invoice items */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <ThemedText style={styles.sectionTitle}>Conceptos</ThemedText>
                    <TouchableOpacity
                      style={styles.sectionButton}
                      onPress={handleAddItem}
                    >
                      <FontAwesome name="plus" size={14} color="#007BFF" />
                    </TouchableOpacity>
                  </View>
                  
                  {items.length > 0 ? (
                    <FlatList
                      data={items}
                      renderItem={renderItemRow}
                      keyExtractor={(item, index) => index.toString()}
                      scrollEnabled={false}
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.addItemButton}
                      onPress={handleAddItem}
                    >
                      <FontAwesome name="plus" size={16} color="#007BFF" />
                      <ThemedText style={styles.addItemText}>Añadir concepto</ThemedText>
                    </TouchableOpacity>
                  )}
                  
                  {items.length > 0 && (
                    <View style={styles.totalContainer}>
                      <ThemedText style={styles.totalLabel}>Total:</ThemedText>
                      <ThemedText style={styles.totalAmount}>
                        {items.reduce((sum, item) => {
                          const itemValue = item.quantity * item.unitPrice;
                          const itemTax = itemValue * ((item.tax || 0) / 100);
                          return sum + itemValue + itemTax;
                        }, 0).toFixed(2)} €
                      </ThemedText>
                    </View>
                  )}
                </View>
                
                {/* Dates */}
                <View style={styles.section}>
                  <ThemedText style={styles.sectionTitle}>Fechas</ThemedText>
                  
                  <View style={styles.formGroup}>
                    <ThemedText style={styles.label}>Fecha de emisión</ThemedText>
                    <TextInput
                      style={styles.input}
                      value={issueDate}
                      onChangeText={setIssueDate}
                      placeholder="YYYY-MM-DD"
                    />
                  </View>
                  
                  <View style={styles.formGroup}>
                    <ThemedText style={styles.label}>Fecha de vencimiento</ThemedText>
                    <TextInput
                      style={styles.input}
                      value={dueDate}
                      onChangeText={setDueDate}
                      placeholder="YYYY-MM-DD"
                    />
                  </View>
                </View>
                
                {/* Notes */}
                <View style={styles.section}>
                  <ThemedText style={styles.sectionTitle}>Notas</ThemedText>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Añade notas o condiciones de pago..."
                    multiline
                    numberOfLines={3}
                  />
                </View>
                
                {/* Submit Button */}
                <TouchableOpacity
                  style={[
                    styles.submitButton,
                    (!clientName || items.length === 0) && styles.disabledButton
                  ]}
                  onPress={handleSaveInvoice}
                  disabled={!clientName || items.length === 0}
                >
                  <ThemedText style={styles.submitButtonText}>
                    {editingInvoice ? 'Actualizar Factura' : 'Crear Factura'}
                  </ThemedText>
                </TouchableOpacity>
              </ScrollView>
            </ThemedView>
          </ThemedView>
        </Modal>
        
        {/* Budget Modal */}
        <Modal
          visible={budgetModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setBudgetModalVisible(false)}
        >
          <ThemedView style={styles.modalContainer}>
            <ThemedView style={styles.modalContent}>
              <ScrollView>
                <View style={styles.modalHeader}>
                  <ThemedText style={styles.modalTitle}>
                    {editingBudget ? 'Editar Presupuesto' : 'Nuevo Presupuesto'}
                  </ThemedText>
                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={() => setBudgetModalVisible(false)}
                  >
                    <FontAwesome name="times" size={20} color="#666" />
                  </TouchableOpacity>
                </View>
                
                {/* Client information - same as invoice */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <ThemedText style={styles.sectionTitle}>Cliente</ThemedText>
                    <TouchableOpacity
                      style={styles.sectionButton}
                      onPress={handleOpenClientModal}
                    >
                      <FontAwesome name="pencil" size={14} color="#007BFF" />
                    </TouchableOpacity>
                  </View>
                  
                  {clientName ? (
                    <View style={styles.clientInfo}>
                      <ThemedText style={styles.clientName}>{clientName}</ThemedText>
                      {clientTaxId && <ThemedText style={styles.clientDetail}>NIF/CIF: {clientTaxId}</ThemedText>}
                      {clientEmail && <ThemedText style={styles.clientDetail}>{clientEmail}</ThemedText>}
                      {clientAddress && <ThemedText style={styles.clientDetail}>{clientAddress}</ThemedText>}
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.addClientButton}
                      onPress={handleOpenClientModal}
                    >
                      <FontAwesome name="plus" size={16} color="#007BFF" />
                      <ThemedText style={styles.addClientText}>Añadir cliente</ThemedText>
                    </TouchableOpacity>
                  )}
                </View>
                
                {/* Budget items - same as invoice */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <ThemedText style={styles.sectionTitle}>Conceptos</ThemedText>
                    <TouchableOpacity
                      style={styles.sectionButton}
                      onPress={handleAddItem}
                    >
                      <FontAwesome name="plus" size={14} color="#007BFF" />
                    </TouchableOpacity>
                  </View>
                  
                  {items.length > 0 ? (
                    <FlatList
                      data={items}
                      renderItem={renderItemRow}
                      keyExtractor={(item, index) => index.toString()}
                      scrollEnabled={false}
                    />
                  ) : (
                    <TouchableOpacity
                      style={styles.addItemButton}
                      onPress={handleAddItem}
                    >
                      <FontAwesome name="plus" size={16} color="#007BFF" />
                      <ThemedText style={styles.addItemText}>Añadir concepto</ThemedText>
                    </TouchableOpacity>
                  )}
                  
                  {items.length > 0 && (
                    <View style={styles.totalContainer}>
                      <ThemedText style={styles.totalLabel}>Total:</ThemedText>
                      <ThemedText style={styles.totalAmount}>
                        {items.reduce((sum, item) => {
                          const itemValue = item.quantity * item.unitPrice;
                          const itemTax = itemValue * ((item.tax || 0) / 100);
                          return sum + itemValue + itemTax;
                        }, 0).toFixed(2)} €
                      </ThemedText>
                    </View>
                  )}
                </View>
                
                {/* Dates - slightly different than invoice */}
                <View style={styles.section}>
                  <ThemedText style={styles.sectionTitle}>Fechas</ThemedText>
                  
                  <View style={styles.formGroup}>
                    <ThemedText style={styles.label}>Fecha de emisión</ThemedText>
                    <TextInput
                      style={styles.input}
                      value={issueDate}
                      onChangeText={setIssueDate}
                      placeholder="YYYY-MM-DD"
                    />
                  </View>
                  
                  <View style={styles.formGroup}>
                    <ThemedText style={styles.label}>Válido hasta</ThemedText>
                    <TextInput
                      style={styles.input}
                      value={validUntil}
                      onChangeText={setValidUntil}
                      placeholder="YYYY-MM-DD"
                    />
                  </View>
                </View>
                
                {/* Notes - same as invoice */}
                <View style={styles.section}>
                  <ThemedText style={styles.sectionTitle}>Notas</ThemedText>
                  <TextInput
                    style={[styles.input, styles.textArea]}
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Añade notas o condiciones..."
                    multiline
                    numberOfLines={3}
                  />
                </View>
                
                {/* Submit Button */}
                <TouchableOpacity
                  style={[
                    styles.submitButton,
                    (!clientName || items.length === 0) && styles.disabledButton
                  ]}
                  onPress={handleSaveBudget}
                  disabled={!clientName || items.length === 0}
                >
                  <ThemedText style={styles.submitButtonText}>
                    {editingBudget ? 'Actualizar Presupuesto' : 'Crear Presupuesto'}
                  </ThemedText>
                </TouchableOpacity>
              </ScrollView>
            </ThemedView>
          </ThemedView>
        </Modal>
        
        {/* Client Modal */}
        <Modal
          visible={clientModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setClientModalVisible(false)}
        >
          <ThemedView style={styles.modalContainer}>
            <ThemedView style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <ThemedText style={styles.modalTitle}>Datos del Cliente</ThemedText>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setClientModalVisible(false)}
                >
                  <FontAwesome name="times" size={20} color="#666" />
                </TouchableOpacity>
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Nombre / Razón Social *</ThemedText>
                <TextInput
                  style={styles.input}
                  value={clientName}
                  onChangeText={setClientName}
                  placeholder="Nombre del cliente"
                />
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>NIF/CIF</ThemedText>
                <TextInput
                  style={styles.input}
                  value={clientTaxId}
                  onChangeText={setClientTaxId}
                  placeholder="NIF/CIF del cliente"
                />
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Email</ThemedText>
                <TextInput
                  style={styles.input}
                  value={clientEmail}
                  onChangeText={setClientEmail}
                  placeholder="Email del cliente"
                  keyboardType="email-address"
                />
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Dirección</ThemedText>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={clientAddress}
                  onChangeText={setClientAddress}
                  placeholder="Dirección del cliente"
                  multiline
                  numberOfLines={3}
                />
              </View>
              
              <TouchableOpacity
                style={[
                  styles.submitButton,
                  !clientName && styles.disabledButton
                ]}
                onPress={handleSaveClient}
                disabled={!clientName}
              >
                <ThemedText style={styles.submitButtonText}>Guardar Cliente</ThemedText>
              </TouchableOpacity>
            </ThemedView>
          </ThemedView>
        </Modal>
        
        {/* Item Modal */}
        <Modal
          visible={itemModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setItemModalVisible(false)}
        >
          <ThemedView style={styles.modalContainer}>
            <ThemedView style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <ThemedText style={styles.modalTitle}>
                  {currentItem && currentItem.index >= 0 ? 'Editar Concepto' : 'Nuevo Concepto'}
                </ThemedText>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => setItemModalVisible(false)}
                >
                  <FontAwesome name="times" size={20} color="#666" />
                </TouchableOpacity>
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Descripción *</ThemedText>
                <TextInput
                  style={styles.input}
                  value={currentItem?.description}
                  onChangeText={(text) => setCurrentItem(prev => prev ? {...prev, description: text} : null)}
                  placeholder="Descripción del concepto"
                />
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Cantidad *</ThemedText>
                <TextInput
                  style={styles.input}
                  value={currentItem?.quantity.toString()}
                  onChangeText={(text) => {
                    const quantity = parseFloat(text) || 0;
                    setCurrentItem(prev => prev ? {...prev, quantity} : null);
                  }}
                  placeholder="Cantidad"
                  keyboardType="decimal-pad"
                />
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>Precio unitario (€) *</ThemedText>
                <TextInput
                  style={styles.input}
                  value={currentItem?.unitPrice.toString()}
                  onChangeText={(text) => {
                    const unitPrice = parseFloat(text) || 0;
                    setCurrentItem(prev => prev ? {...prev, unitPrice} : null);
                  }}
                  placeholder="0.00"
                  keyboardType="decimal-pad"
                />
              </View>
              
              <View style={styles.formGroup}>
                <ThemedText style={styles.label}>IVA (%)</ThemedText>
                <TextInput
                  style={styles.input}
                  value={currentItem?.tax.toString()}
                  onChangeText={(text) => {
                    const tax = parseFloat(text) || 0;
                    setCurrentItem(prev => prev ? {...prev, tax} : null);
                  }}
                  placeholder="21"
                  keyboardType="decimal-pad"
                />
              </View>
              
              <TouchableOpacity
                style={[
                  styles.submitButton,
                  (!currentItem?.description || currentItem?.quantity <= 0) && styles.disabledButton
                ]}
                onPress={handleSaveItem}
                disabled={!currentItem?.description || currentItem?.quantity <= 0}
              >
                <ThemedText style={styles.submitButtonText}>
                  {currentItem && currentItem.index >= 0 ? 'Actualizar Concepto' : 'Añadir Concepto'}
                </ThemedText>
              </TouchableOpacity>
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
    marginTop: 10,
    fontSize: 16,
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
    marginLeft: 10,
    color: '#4CAF50',
    fontSize: 16,
  },
  tabBar: {
    flexDirection: 'row',
    marginBottom: 16,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#f0f0f0',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
  },
  activeTab: {
    backgroundColor: '#e0e0e0',
  },
  tabText: {
    marginLeft: 8,
    fontSize: 15,
  },
  activeTabText: {
    color: '#007BFF',
    fontWeight: '500',
  },
  actionsContainer: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007BFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 4,
  },
  createButtonText: {
    color: '#fff',
    marginLeft: 8,
    fontWeight: '500',
  },
  listContent: {
    paddingBottom: 20,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '500',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubText: {
    textAlign: 'center',
    color: '#666',
    paddingHorizontal: 40,
  },
  listItem: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  listItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  listItemNumber: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  listItemClient: {
    fontSize: 16,
    marginBottom: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  statusText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
  listItemDetails: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  listItemDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
  },
  listItemDetailText: {
    fontSize: 13,
    color: '#666',
    marginLeft: 4,
  },
  listItemAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  listItemActions: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    flexWrap: 'wrap',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 4,
    marginRight: 8,
    marginBottom: 8,
  },
  paidButton: {
    backgroundColor: '#4CAF50',
  },
  sentButton: {
    backgroundColor: '#2196F3',
  },
  deleteButton: {
    backgroundColor: '#F44336',
  },
  convertButton: {
    backgroundColor: '#FF9800',
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: '500',
    marginLeft: 6,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    padding: 16,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  closeButton: {
    padding: 4,
  },
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '500',
  },
  sectionButton: {
    padding: 8,
  },
  clientInfo: {
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 4,
  },
  clientName: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 4,
  },
  clientDetail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  addClientButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'dashed',
  },
  addClientText: {
    color: '#007BFF',
    marginLeft: 8,
  },
  addItemButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'dashed',
  },
  addItemText: {
    color: '#007BFF',
    marginLeft: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  itemInfo: {
    flex: 1,
  },
  itemDescription: {
    fontSize: 14,
    marginBottom: 2,
  },
  itemDetails: {
    fontSize: 12,
    color: '#666',
  },
  itemTotal: {
    fontWeight: 'bold',
    marginHorizontal: 10,
  },
  itemActions: {
    flexDirection: 'row',
  },
  itemEditButton: {
    padding: 8,
    marginRight: 4,
  },
  itemDeleteButton: {
    padding: 8,
  },
  totalContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#ddd',
    marginTop: 8,
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '500',
    marginRight: 8,
  },
  totalAmount: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  formGroup: {
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 16,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#007BFF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 4,
    alignItems: 'center',
    marginTop: 16,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
  },
  disabledButton: {
    backgroundColor: '#cccccc',
  },
});
