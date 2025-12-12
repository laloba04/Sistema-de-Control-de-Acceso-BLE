import React, { createContext, useState, useContext, useEffect } from 'react';
import { 
  FinanceEntry, 
  Invoice,
  Budget,
  getTeamFinanceEntries,
  getTeamInvoices,
  getTeamBudgets,
  getTeamFinanceStats,
  createFinanceEntry,
  updateFinanceEntry,
  deleteFinanceEntry,
  createInvoice,
  updateInvoice,
  deleteInvoice,
  createBudget,
  updateBudget,
  deleteBudget,
  convertBudgetToInvoice
} from '../firebase/finance';
import { useAuth } from './AuthContext';

interface TeamFinanceStats {
  income: number;
  expense: number;
  balance: number;
  topIncomeCategories: Array<{ category: string, amount: number }>;
  topExpenseCategories: Array<{ category: string, amount: number }>;
}

interface FinanceContextType {
  entries: FinanceEntry[];
  invoices: Invoice[];
  budgets: Budget[];
  stats: TeamFinanceStats | null;
  loading: boolean;
  refreshFinances: (teamId: string) => Promise<void>;
  refreshInvoices: (teamId: string) => Promise<void>;
  refreshBudgets: (teamId: string) => Promise<void>;
  refreshStats: (teamId: string, period?: 'month' | 'quarter' | 'year') => Promise<void>;
  addFinanceEntry: (entry: Omit<FinanceEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateFinanceEntry: (entryId: string, entry: Partial<FinanceEntry>) => Promise<boolean>;
  deleteFinanceEntry: (entryId: string) => Promise<boolean>;
  addInvoice: (invoice: Omit<Invoice, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateInvoice: (invoiceId: string, invoice: Partial<Invoice>) => Promise<boolean>;
  deleteInvoice: (invoiceId: string) => Promise<boolean>;
  addBudget: (budget: Omit<Budget, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateBudget: (budgetId: string, budget: Partial<Budget>) => Promise<boolean>;
  deleteBudget: (budgetId: string) => Promise<boolean>;
  convertBudgetToInvoice: (budgetId: string) => Promise<string>;
}

// Crear contexto con valores predeterminados
const FinanceContext = createContext<FinanceContextType>({
  entries: [],
  invoices: [],
  budgets: [],
  stats: null,
  loading: false,
  refreshFinances: () => Promise.resolve(),
  refreshInvoices: () => Promise.resolve(),
  refreshBudgets: () => Promise.resolve(),
  refreshStats: () => Promise.resolve(),
  addFinanceEntry: () => Promise.resolve(''),
  updateFinanceEntry: () => Promise.resolve(false),
  deleteFinanceEntry: () => Promise.resolve(false),
  addInvoice: () => Promise.resolve(''),
  updateInvoice: () => Promise.resolve(false),
  deleteInvoice: () => Promise.resolve(false),
  addBudget: () => Promise.resolve(''),
  updateBudget: () => Promise.resolve(false),
  deleteBudget: () => Promise.resolve(false),
  convertBudgetToInvoice: () => Promise.resolve('')
});

export const FinanceProvider: React.FC<{children: React.ReactNode}> = ({ children }) => {
  const [entries, setEntries] = useState<FinanceEntry[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [stats, setStats] = useState<TeamFinanceStats | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const { user } = useAuth();
  
  // Función para cargar las entradas financieras de un equipo
  const refreshFinances = async (teamId: string) => {
    if (!user || !teamId) return;
    
    try {
      setLoading(true);
      const financeEntries = await getTeamFinanceEntries(teamId);
      setEntries(financeEntries);
    } catch (error) {
      console.error('Error refreshing finances:', error);
    } finally {
      setLoading(false);
    }
  };
  
  // Función para cargar las facturas de un equipo
  const refreshInvoices = async (teamId: string) => {
    if (!user || !teamId) return;
    
    try {
      setLoading(true);
      const teamInvoices = await getTeamInvoices(teamId);
      setInvoices(teamInvoices);
    } catch (error) {
      console.error('Error refreshing invoices:', error);
    } finally {
      setLoading(false);
    }
  };
  
  // Función para cargar los presupuestos de un equipo
  const refreshBudgets = async (teamId: string) => {
    if (!user || !teamId) return;
    
    try {
      setLoading(true);
      const teamBudgets = await getTeamBudgets(teamId);
      setBudgets(teamBudgets);
    } catch (error) {
      console.error('Error refreshing budgets:', error);
    } finally {
      setLoading(false);
    }
  };
  
  // Función para cargar las estadísticas financieras
  const refreshStats = async (teamId: string, period: 'month' | 'quarter' | 'year' = 'month') => {
    if (!user || !teamId) return;
    
    try {
      setLoading(true);
      const teamStats = await getTeamFinanceStats(teamId, period);
      setStats(teamStats);
    } catch (error) {
      console.error('Error refreshing finance stats:', error);
    } finally {
      setLoading(false);
    }
  };

  // Función para añadir una entrada financiera
  const addFinanceEntryHandler = async (entry: Omit<FinanceEntry, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!user) return '';
    
    try {
      setLoading(true);
      const entryId = await createFinanceEntry(entry);
      
      // Actualizar el estado local
      setEntries(prev => [
        { 
          id: entryId, 
          ...entry
        } as FinanceEntry,
        ...prev
      ]);
      
      return entryId;
    } catch (error) {
      console.error('Error adding finance entry:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para actualizar una entrada financiera
  const updateFinanceEntryHandler = async (entryId: string, entryData: Partial<FinanceEntry>) => {
    if (!user) return false;
    
    try {
      setLoading(true);
      const success = await updateFinanceEntry(entryId, entryData);
      
      if (success) {
        // Actualizar el estado local
        setEntries(prev => 
          prev.map(entry => 
            entry.id === entryId 
              ? { ...entry, ...entryData } 
              : entry
          )
        );
      }
      
      return success;
    } catch (error) {
      console.error('Error updating finance entry:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para eliminar una entrada financiera
  const deleteFinanceEntryHandler = async (entryId: string) => {
    if (!user) return false;
    
    try {
      setLoading(true);
      const success = await deleteFinanceEntry(entryId);
      
      if (success) {
        // Actualizar el estado local
        setEntries(prev => prev.filter(entry => entry.id !== entryId));
      }
      
      return success;
    } catch (error) {
      console.error('Error deleting finance entry:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para añadir una factura
  const addInvoiceHandler = async (invoice: Omit<Invoice, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!user) return '';
    
    try {
      setLoading(true);
      const invoiceId = await createInvoice(invoice);
      
      // Actualizar el estado local
      setInvoices(prev => [
        { 
          id: invoiceId, 
          ...invoice
        } as Invoice,
        ...prev
      ]);
      
      return invoiceId;
    } catch (error) {
      console.error('Error adding invoice:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para actualizar una factura
  const updateInvoiceHandler = async (invoiceId: string, invoiceData: Partial<Invoice>) => {
    if (!user) return false;
    
    try {
      setLoading(true);
      const success = await updateInvoice(invoiceId, invoiceData);
      
      if (success) {
        // Actualizar el estado local
        setInvoices(prev => 
          prev.map(invoice => 
            invoice.id === invoiceId 
              ? { ...invoice, ...invoiceData } 
              : invoice
          )
        );
        
        // Si cambiamos a estado pagado, refrescar entradas financieras
        if (invoiceData.status === 'paid' && invoiceData.teamId) {
          await refreshFinances(invoiceData.teamId);
        }
      }
      
      return success;
    } catch (error) {
      console.error('Error updating invoice:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para eliminar una factura
  const deleteInvoiceHandler = async (invoiceId: string) => {
    if (!user) return false;
    
    try {
      setLoading(true);
      const success = await deleteInvoice(invoiceId);
      
      if (success) {
        // Actualizar el estado local
        setInvoices(prev => prev.filter(invoice => invoice.id !== invoiceId));
      }
      
      return success;
    } catch (error) {
      console.error('Error deleting invoice:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para añadir un presupuesto
  const addBudgetHandler = async (budget: Omit<Budget, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (!user) return '';
    
    try {
      setLoading(true);
      const budgetId = await createBudget(budget);
      
      // Actualizar el estado local
      setBudgets(prev => [
        { 
          id: budgetId, 
          ...budget
        } as Budget,
        ...prev
      ]);
      
      return budgetId;
    } catch (error) {
      console.error('Error adding budget:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para actualizar un presupuesto
  const updateBudgetHandler = async (budgetId: string, budgetData: Partial<Budget>) => {
    if (!user) return false;
    
    try {
      setLoading(true);
      const success = await updateBudget(budgetId, budgetData);
      
      if (success) {
        // Actualizar el estado local
        setBudgets(prev => 
          prev.map(budget => 
            budget.id === budgetId 
              ? { ...budget, ...budgetData } 
              : budget
          )
        );
      }
      
      return success;
    } catch (error) {
      console.error('Error updating budget:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para eliminar un presupuesto
  const deleteBudgetHandler = async (budgetId: string) => {
    if (!user) return false;
    
    try {
      setLoading(true);
      const success = await deleteBudget(budgetId);
      
      if (success) {
        // Actualizar el estado local
        setBudgets(prev => prev.filter(budget => budget.id !== budgetId));
      }
      
      return success;
    } catch (error) {
      console.error('Error deleting budget:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  // Función para convertir un presupuesto en factura
  const convertBudgetToInvoiceHandler = async (budgetId: string) => {
    if (!user) return '';
    
    try {
      setLoading(true);
      
      // Encontrar el presupuesto para saber a qué equipo pertenece
      const budget = budgets.find(b => b.id === budgetId);
      
      if (!budget) {
        throw new Error('Presupuesto no encontrado');
      }
      
      const invoiceId = await convertBudgetToInvoice(budgetId, user.uid);
      
      // Actualizar el estado local
      await Promise.all([
        refreshBudgets(budget.teamId),
        refreshInvoices(budget.teamId)
      ]);
      
      return invoiceId;
    } catch (error) {
      console.error('Error converting budget to invoice:', error);
      throw error;
    } finally {
      setLoading(false);
    }
  };
  
  const value = {
    entries,
    invoices,
    budgets,
    stats,
    loading,
    refreshFinances,
    refreshInvoices,
    refreshBudgets,
    refreshStats,
    addFinanceEntry: addFinanceEntryHandler,
    updateFinanceEntry: updateFinanceEntryHandler,
    deleteFinanceEntry: deleteFinanceEntryHandler,
    addInvoice: addInvoiceHandler,
    updateInvoice: updateInvoiceHandler,
    deleteInvoice: deleteInvoiceHandler,
    addBudget: addBudgetHandler,
    updateBudget: updateBudgetHandler,
    deleteBudget: deleteBudgetHandler,
    convertBudgetToInvoice: convertBudgetToInvoiceHandler
  };
  
  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
};

export const useFinance = () => useContext(FinanceContext);
