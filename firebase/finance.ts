import { db, auth } from './config';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp,
  limit
} from 'firebase/firestore';

// Interfaces para datos financieros
export interface FinanceEntry {
  id?: string;
  teamId: string;
  type: 'income' | 'expense';
  amount: number;
  concept: string;
  date: string;
  category: string;
  description?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Invoice {
  id?: string;
  teamId: string;
  invoiceNumber: string;
  client: {
    name: string;
    email?: string;
    address?: string;
    taxId?: string;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    tax?: number;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';
  issueDate: string;
  dueDate: string;
  paymentDate?: string;
  notes?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Budget {
  id?: string;
  teamId: string;
  budgetNumber: string;
  client: {
    name: string;
    email?: string;
    address?: string;
    taxId?: string;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    tax?: number;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
  issueDate: string;
  validUntil: string;
  acceptedDate?: string;
  notes?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

// Función para crear una entrada financiera (ingreso o gasto)
export const createFinanceEntry = async (entryData: FinanceEntry): Promise<string> => {
  try {
    const financeRef = collection(db, 'teamFinances');
    
    const dataToSave = {
      ...entryData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(financeRef, dataToSave);
    return docRef.id;
  } catch (error) {
    console.error('Error creating finance entry:', error);
    throw error;
  }
};

// Función para actualizar una entrada financiera
export const updateFinanceEntry = async (entryId: string, entryData: Partial<FinanceEntry>): Promise<boolean> => {
  try {
    const entryRef = doc(db, 'teamFinances', entryId);
    
    await updateDoc(entryRef, {
      ...entryData,
      updatedAt: serverTimestamp()
    });
    
    return true;
  } catch (error) {
    console.error('Error updating finance entry:', error);
    throw error;
  }
};

// Función para eliminar una entrada financiera
export const deleteFinanceEntry = async (entryId: string): Promise<boolean> => {
  try {
    await deleteDoc(doc(db, 'teamFinances', entryId));
    return true;
  } catch (error) {
    console.error('Error deleting finance entry:', error);
    throw error;
  }
};

// Función para obtener todas las entradas financieras de un equipo
export const getTeamFinanceEntries = async (teamId: string): Promise<FinanceEntry[]> => {
  try {
    const q = query(
      collection(db, 'teamFinances'),
      where('teamId', '==', teamId),
      orderBy('date', 'desc')
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as FinanceEntry));
  } catch (error) {
    console.error('Error getting team finance entries:', error);
    return [];
  }
};

// Función para crear una factura
export const createInvoice = async (invoiceData: Invoice): Promise<string> => {
  try {
    const invoicesRef = collection(db, 'teamInvoices');
    
    // Si no se proporciona un número de factura, lo generamos
    if (!invoiceData.invoiceNumber) {
      const date = new Date();
      const year = date.getFullYear().toString();
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      
      // Contar facturas existentes para generar un número único
      const q = query(
        collection(db, 'teamInvoices'),
        where('teamId', '==', invoiceData.teamId)
      );
      
      const existingInvoices = await getDocs(q);
      const number = (existingInvoices.size + 1).toString().padStart(3, '0');
      
      invoiceData.invoiceNumber = `INV-${year}${month}-${number}`;
    }
    
    const dataToSave = {
      ...invoiceData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(invoicesRef, dataToSave);
    
    // Si la factura está pagada, registrar también como entrada financiera
    if (invoiceData.status === 'paid' && invoiceData.paymentDate) {
      await createFinanceEntry({
        teamId: invoiceData.teamId,
        type: 'income',
        amount: invoiceData.total,
        concept: `Pago de factura ${invoiceData.invoiceNumber} - ${invoiceData.client.name}`,
        date: invoiceData.paymentDate,
        category: 'sales',
        description: `Pago recibido por factura ${invoiceData.invoiceNumber}`,
        createdBy: invoiceData.createdBy
      });
    }
    
    return docRef.id;
  } catch (error) {
    console.error('Error creating invoice:', error);
    throw error;
  }
};

// Función para actualizar una factura
export const updateInvoice = async (invoiceId: string, invoiceData: Partial<Invoice>): Promise<boolean> => {
  try {
    const invoiceRef = doc(db, 'teamInvoices', invoiceId);
    
    // Si estamos cambiando el estado a pagado, registrar el ingreso
    if (invoiceData.status === 'paid' && invoiceData.paymentDate) {
      // Primero obtener la factura completa
      const invoiceDoc = await getDoc(invoiceRef);
      
      if (invoiceDoc.exists()) {
        const currentInvoice = invoiceDoc.data() as Invoice;
        
        // Solo crear entrada financiera si la factura no estaba pagada antes
        if (currentInvoice.status !== 'paid') {
          await createFinanceEntry({
            teamId: currentInvoice.teamId,
            type: 'income',
            amount: invoiceData.total || currentInvoice.total,
            concept: `Pago de factura ${currentInvoice.invoiceNumber} - ${currentInvoice.client.name}`,
            date: invoiceData.paymentDate,
            category: 'sales',
            description: `Pago recibido por factura ${currentInvoice.invoiceNumber}`,
            createdBy: invoiceData.createdBy || currentInvoice.createdBy
          });
        }
      }
    }
    
    await updateDoc(invoiceRef, {
      ...invoiceData,
      updatedAt: serverTimestamp()
    });
    
    return true;
  } catch (error) {
    console.error('Error updating invoice:', error);
    throw error;
  }
};

// Función para eliminar una factura
export const deleteInvoice = async (invoiceId: string): Promise<boolean> => {
  try {
    await deleteDoc(doc(db, 'teamInvoices', invoiceId));
    return true;
  } catch (error) {
    console.error('Error deleting invoice:', error);
    throw error;
  }
};

// Función para obtener todas las facturas de un equipo
export const getTeamInvoices = async (teamId: string): Promise<Invoice[]> => {
  try {
    const q = query(
      collection(db, 'teamInvoices'),
      where('teamId', '==', teamId),
      orderBy('issueDate', 'desc')
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Invoice));
  } catch (error) {
    console.error('Error getting team invoices:', error);
    return [];
  }
};

// Función para crear un presupuesto
export const createBudget = async (budgetData: Budget): Promise<string> => {
  try {
    const budgetsRef = collection(db, 'teamBudgets');
    
    // Si no se proporciona un número de presupuesto, lo generamos
    if (!budgetData.budgetNumber) {
      const date = new Date();
      const year = date.getFullYear().toString();
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      
      // Contar presupuestos existentes para generar un número único
      const q = query(
        collection(db, 'teamBudgets'),
        where('teamId', '==', budgetData.teamId)
      );
      
      const existingBudgets = await getDocs(q);
      const number = (existingBudgets.size + 1).toString().padStart(3, '0');
      
      budgetData.budgetNumber = `BUD-${year}${month}-${number}`;
    }
    
    const dataToSave = {
      ...budgetData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(budgetsRef, dataToSave);
    return docRef.id;
  } catch (error) {
    console.error('Error creating budget:', error);
    throw error;
  }
};

// Función para actualizar un presupuesto
export const updateBudget = async (budgetId: string, budgetData: Partial<Budget>): Promise<boolean> => {
  try {
    const budgetRef = doc(db, 'teamBudgets', budgetId);
    
    // Si el estado cambió a aceptado, actualizamos acceptedDate
    if (budgetData.status === 'accepted' && !budgetData.acceptedDate) {
      budgetData.acceptedDate = new Date().toISOString().split('T')[0];
    }
    
    await updateDoc(budgetRef, {
      ...budgetData,
      updatedAt: serverTimestamp()
    });
    
    return true;
  } catch (error) {
    console.error('Error updating budget:', error);
    throw error;
  }
};

// Función para eliminar un presupuesto
export const deleteBudget = async (budgetId: string): Promise<boolean> => {
  try {
    await deleteDoc(doc(db, 'teamBudgets', budgetId));
    return true;
  } catch (error) {
    console.error('Error deleting budget:', error);
    throw error;
  }
};

// Función para obtener todos los presupuestos de un equipo
export const getTeamBudgets = async (teamId: string): Promise<Budget[]> => {
  try {
    const q = query(
      collection(db, 'teamBudgets'),
      where('teamId', '==', teamId),
      orderBy('issueDate', 'desc')
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Budget));
  } catch (error) {
    console.error('Error getting team budgets:', error);
    return [];
  }
};

// Función para convertir un presupuesto en factura
export const convertBudgetToInvoice = async (budgetId: string, userId: string): Promise<string> => {
  try {
    const budgetRef = doc(db, 'teamBudgets', budgetId);
    const budgetDoc = await getDoc(budgetRef);
    
    if (!budgetDoc.exists()) {
      throw new Error('El presupuesto no existe');
    }
    
    const budgetData = budgetDoc.data() as Budget;
    
    // Crear una nueva factura a partir del presupuesto
    const invoiceData: Invoice = {
      teamId: budgetData.teamId,
      invoiceNumber: '', // Se generará automáticamente
      client: budgetData.client,
      items: budgetData.items,
      subtotal: budgetData.subtotal,
      tax: budgetData.tax,
      total: budgetData.total,
      status: 'draft',
      issueDate: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 días después
      notes: budgetData.notes,
      createdBy: userId
    };
    
    // Crear la factura
    const invoiceId = await createInvoice(invoiceData);
    
    // Actualizar el estado del presupuesto
    await updateBudget(budgetId, {
      status: 'accepted',
      acceptedDate: new Date().toISOString().split('T')[0]
    });
    
    return invoiceId;
  } catch (error) {
    console.error('Error converting budget to invoice:', error);
    throw error;
  }
};

// Función para obtener estadísticas financieras del equipo
export const getTeamFinanceStats = async (teamId: string, period: 'month' | 'quarter' | 'year' = 'month'): Promise<{
  income: number;
  expense: number;
  balance: number;
  topIncomeCategories: Array<{ category: string, amount: number }>;
  topExpenseCategories: Array<{ category: string, amount: number }>;
}> => {
  try {
    // Calcular fechas para el periodo seleccionado
    const endDate = new Date();
    const startDate = new Date();
    
    if (period === 'month') {
      startDate.setMonth(endDate.getMonth() - 1);
    } else if (period === 'quarter') {
      startDate.setMonth(endDate.getMonth() - 3);
    } else if (period === 'year') {
      startDate.setFullYear(endDate.getFullYear() - 1);
    }
    
    const startDateStr = startDate.toISOString().split('T')[0];
    const endDateStr = endDate.toISOString().split('T')[0];
    
    // Obtener entradas financieras para el periodo
    const q = query(
      collection(db, 'teamFinances'),
      where('teamId', '==', teamId),
      where('date', '>=', startDateStr),
      where('date', '<=', endDateStr)
    );
    
    const querySnapshot = await getDocs(q);
    const entries = querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as FinanceEntry));
    
    // Calcular totales
    let income = 0;
    let expense = 0;
    
    // Para categorías
    const incomeCategories: Record<string, number> = {};
    const expenseCategories: Record<string, number> = {};
    
    entries.forEach(entry => {
      if (entry.type === 'income') {
        income += entry.amount;
        incomeCategories[entry.category] = (incomeCategories[entry.category] || 0) + entry.amount;
      } else {
        expense += entry.amount;
        expenseCategories[entry.category] = (expenseCategories[entry.category] || 0) + entry.amount;
      }
    });
    
    // Ordenar categorías por monto
    const topIncomeCategories = Object.entries(incomeCategories)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
      
    const topExpenseCategories = Object.entries(expenseCategories)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
    
    return {
      income,
      expense,
      balance: income - expense,
      topIncomeCategories,
      topExpenseCategories
    };
  } catch (error) {
    console.error('Error getting team finance stats:', error);
    throw error;
  }
};
