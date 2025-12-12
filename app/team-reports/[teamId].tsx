import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  ActivityIndicator, 
  View,
  Alert
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import * as Haptics from 'expo-haptics';

// Información mock para la demostración
const mockReports = {
  attendance: {
    total: 95,
    onTime: 85,
    late: 8,
    absent: 2,
  },
  performance: {
    overall: 87,
    tasks: 92,
    deadlines: 78,
    quality: 90,
  },
  timeTracking: {
    weeklyHours: 38.5,
    overtime: 3.2,
    projectTime: 76,
    meetingTime: 12,
    breakTime: 8,
    otherTime: 4,
  },
  financialMetrics: {
    revenue: 15000,
    expenses: 9000,
    profit: 6000,
    profitMargin: 40,
  },
  projectStatus: {
    completed: 12,
    inProgress: 5,
    delayed: 2,
    notStarted: 1,
  }
};

export default function TeamReportsScreen() {
  const { teamId } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState('month'); // week, month, quarter, year
  
  useEffect(() => {
    setTimeout(() => {
      setLoading(false);
    }, 1000);
  }, []);

  const renderPerformanceChart = () => (
    <View style={styles.chartContainer}>
      <View style={styles.barChart}>
        <View style={styles.chartLegend}>
          <ThemedText style={styles.legendText}>Tareas</ThemedText>
          <ThemedText style={styles.legendText}>Plazos</ThemedText>
          <ThemedText style={styles.legendText}>Calidad</ThemedText>
          <ThemedText style={styles.legendText}>Global</ThemedText>
        </View>
        
        <View style={styles.chartBars}>
          <View style={styles.barContainer}>
            <View style={[styles.bar, { height: `${mockReports.performance.tasks}%`, backgroundColor: '#4CAF50' }]} />
            <ThemedText style={styles.barLabel}>{mockReports.performance.tasks}%</ThemedText>
          </View>
          
          <View style={styles.barContainer}>
            <View style={[styles.bar, { height: `${mockReports.performance.deadlines}%`, backgroundColor: '#FF9800' }]} />
            <ThemedText style={styles.barLabel}>{mockReports.performance.deadlines}%</ThemedText>
          </View>
          
          <View style={styles.barContainer}>
            <View style={[styles.bar, { height: `${mockReports.performance.quality}%`, backgroundColor: '#2196F3' }]} />
            <ThemedText style={styles.barLabel}>{mockReports.performance.quality}%</ThemedText>
          </View>
          
          <View style={styles.barContainer}>
            <View style={[styles.bar, { height: `${mockReports.performance.overall}%`, backgroundColor: '#9C27B0' }]} />
            <ThemedText style={styles.barLabel}>{mockReports.performance.overall}%</ThemedText>
          </View>
        </View>
      </View>
    </View>
  );

  const renderTimeDistribution = () => (
    <View style={styles.pieChartContainer}>
      <View style={styles.pieChart}>
        <View style={[styles.pieSlice, styles.projectTimeSlice, { transform: [{ rotate: '0deg' }] }]} />
        <View style={[styles.pieSlice, styles.meetingTimeSlice, { transform: [{ rotate: '273.6deg' }] }]} />
        <View style={[styles.pieSlice, styles.breakTimeSlice, { transform: [{ rotate: '316.8deg' }] }]} />
        <View style={[styles.pieSlice, styles.otherTimeSlice, { transform: [{ rotate: '345.6deg' }] }]} />
      </View>
      
      <View style={styles.pieLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#2196F3' }]} />
          <ThemedText style={styles.legendItemText}>Proyecto (76%)</ThemedText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#FF9800' }]} />
          <ThemedText style={styles.legendItemText}>Reuniones (12%)</ThemedText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#4CAF50' }]} />
          <ThemedText style={styles.legendItemText}>Descansos (8%)</ThemedText>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#9C27B0' }]} />
          <ThemedText style={styles.legendItemText}>Otros (4%)</ThemedText>
        </View>
      </View>
    </View>
  );

  const renderAttendanceStats = () => (
    <ThemedView style={styles.statsContainer}>
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.attendance.total}%</ThemedText>
          <ThemedText style={styles.statLabel}>Asistencia</ThemedText>
        </View>
        
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.attendance.onTime}%</ThemedText>
          <ThemedText style={styles.statLabel}>A tiempo</ThemedText>
        </View>
      </View>
      
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.attendance.late}%</ThemedText>
          <ThemedText style={styles.statLabel}>Tardanza</ThemedText>
        </View>
        
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.attendance.absent}%</ThemedText>
          <ThemedText style={styles.statLabel}>Ausencia</ThemedText>
        </View>
      </View>
    </ThemedView>
  );

  const renderFinancialMetrics = () => (
    <ThemedView style={styles.statsContainer}>
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.financialMetrics.revenue}€</ThemedText>
          <ThemedText style={styles.statLabel}>Ingresos</ThemedText>
        </View>
        
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.financialMetrics.expenses}€</ThemedText>
          <ThemedText style={styles.statLabel}>Gastos</ThemedText>
        </View>
      </View>
      
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.financialMetrics.profit}€</ThemedText>
          <ThemedText style={styles.statLabel}>Beneficio</ThemedText>
        </View>
        
        <View style={styles.statItem}>
          <ThemedText style={styles.statValue}>{mockReports.financialMetrics.profitMargin}%</ThemedText>
          <ThemedText style={styles.statLabel}>Margen</ThemedText>
        </View>
      </View>
    </ThemedView>
  );

  const renderProjectStatus = () => (
    <ThemedView style={styles.projectStatusContainer}>
      <View style={styles.projectStatusItem}>
        <View style={[styles.statusIndicator, { backgroundColor: '#4CAF50' }]}>
          <FontAwesome name="check" size={14} color="#fff" />
        </View>
        <ThemedText style={styles.statusValue}>{mockReports.projectStatus.completed}</ThemedText>
        <ThemedText style={styles.statusLabel}>Completados</ThemedText>
      </View>
      
      <View style={styles.projectStatusItem}>
        <View style={[styles.statusIndicator, { backgroundColor: '#2196F3' }]}>
          <FontAwesome name="spinner" size={14} color="#fff" />
        </View>
        <ThemedText style={styles.statusValue}>{mockReports.projectStatus.inProgress}</ThemedText>
        <ThemedText style={styles.statusLabel}>En progreso</ThemedText>
      </View>
      
      <View style={styles.projectStatusItem}>
        <View style={[styles.statusIndicator, { backgroundColor: '#FF9800' }]}>
          <FontAwesome name="exclamation" size={14} color="#fff" />
        </View>
        <ThemedText style={styles.statusValue}>{mockReports.projectStatus.delayed}</ThemedText>
        <ThemedText style={styles.statusLabel}>Retrasados</ThemedText>
      </View>
      
      <View style={styles.projectStatusItem}>
        <View style={[styles.statusIndicator, { backgroundColor: '#9E9E9E' }]}>
          <FontAwesome name="clock-o" size={14} color="#fff" />
        </View>
        <ThemedText style={styles.statusValue}>{mockReports.projectStatus.notStarted}</ThemedText>
        <ThemedText style={styles.statusLabel}>Por iniciar</ThemedText>
      </View>
    </ThemedView>
  );

  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={styles.loadingText}>Generando informes...</ThemedText>
      </ThemedView>
    );
  }
  
  return (
    <>
      <Stack.Screen options={{ title: 'Informes del Equipo' }} />
      <ScrollView style={styles.container}>
        {/* Filtros de periodo */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          style={styles.periodFilters}
          contentContainerStyle={styles.periodFiltersContent}
        >
          <TouchableOpacity 
            style={[styles.periodFilter, selectedPeriod === 'week' && styles.activePeriod]}
            onPress={() => {
              setSelectedPeriod('week');
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <ThemedText style={[styles.periodText, selectedPeriod === 'week' && styles.activePeriodText]}>
              Esta semana
            </ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.periodFilter, selectedPeriod === 'month' && styles.activePeriod]}
            onPress={() => {
              setSelectedPeriod('month');
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <ThemedText style={[styles.periodText, selectedPeriod === 'month' && styles.activePeriodText]}>
              Este mes
            </ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.periodFilter, selectedPeriod === 'quarter' && styles.activePeriod]}
            onPress={() => {
              setSelectedPeriod('quarter');
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <ThemedText style={[styles.periodText, selectedPeriod === 'quarter' && styles.activePeriodText]}>
              Este trimestre
            </ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.periodFilter, selectedPeriod === 'year' && styles.activePeriod]}
            onPress={() => {
              setSelectedPeriod('year');
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <ThemedText style={[styles.periodText, selectedPeriod === 'year' && styles.activePeriodText]}>
              Este año
            </ThemedText>
          </TouchableOpacity>
        </ScrollView>

        {/* Sección de informes */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <FontAwesome name="users" size={18} color="#007BFF" style={styles.sectionIcon} />
            <ThemedText style={styles.sectionTitle}>Asistencia</ThemedText>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={() => Alert.alert('Exportar', 'Función de exportación próximamente')}
            >
              <FontAwesome name="download" size={16} color="#007BFF" />
            </TouchableOpacity>
          </View>
          
          {renderAttendanceStats()}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <FontAwesome name="line-chart" size={18} color="#007BFF" style={styles.sectionIcon} />
            <ThemedText style={styles.sectionTitle}>Rendimiento del equipo</ThemedText>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={() => Alert.alert('Exportar', 'Función de exportación próximamente')}
            >
              <FontAwesome name="download" size={16} color="#007BFF" />
            </TouchableOpacity>
          </View>
          
          {renderPerformanceChart()}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <FontAwesome name="clock-o" size={18} color="#007BFF" style={styles.sectionIcon} />
            <ThemedText style={styles.sectionTitle}>Distribución del tiempo</ThemedText>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={() => Alert.alert('Exportar', 'Función de exportación próximamente')}
            >
              <FontAwesome name="download" size={16} color="#007BFF" />
            </TouchableOpacity>
          </View>
          
          {renderTimeDistribution()}
          
          <View style={styles.totalHours}>
            <ThemedText style={styles.totalHoursText}>
              Total semanal: {mockReports.timeTracking.weeklyHours} horas (incluye {mockReports.timeTracking.overtime} horas extra)
            </ThemedText>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <FontAwesome name="money" size={18} color="#007BFF" style={styles.sectionIcon} />
            <ThemedText style={styles.sectionTitle}>Métricas financieras</ThemedText>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={() => Alert.alert('Exportar', 'Función de exportación próximamente')}
            >
              <FontAwesome name="download" size={16} color="#007BFF" />
            </TouchableOpacity>
          </View>
          
          {renderFinancialMetrics()}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <FontAwesome name="tasks" size={18} color="#007BFF" style={styles.sectionIcon} />
            <ThemedText style={styles.sectionTitle}>Estado de proyectos</ThemedText>
            <TouchableOpacity 
              style={styles.exportButton}
              onPress={() => Alert.alert('Exportar', 'Función de exportación próximamente')}
            >
              <FontAwesome name="download" size={16} color="#007BFF" />
            </TouchableOpacity>
          </View>
          
          {renderProjectStatus()}
        </View>

        {/* Acciones de exportación */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity 
            style={[styles.actionButton, styles.printButton]}
            onPress={() => Alert.alert('Imprimir', 'Función de impresión próximamente')}
          >
            <FontAwesome name="print" size={16} color="#fff" />
            <ThemedText style={styles.actionButtonText}>Imprimir</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.exportAllButton]}
            onPress={() => Alert.alert('Exportar todo', 'Función de exportación próximamente')}
          >
            <FontAwesome name="file-pdf-o" size={16} color="#fff" />
            <ThemedText style={styles.actionButtonText}>Exportar PDF</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.shareButton]}
            onPress={() => Alert.alert('Compartir', 'Función de compartir próximamente')}
          >
            <FontAwesome name="share-alt" size={16} color="#fff" />
            <ThemedText style={styles.actionButtonText}>Compartir</ThemedText>
          </TouchableOpacity>
        </View>
        
        <View style={styles.footer}>
          <ThemedText style={styles.footerText}>
            Datos actualizados el {new Date().toLocaleDateString()}
          </ThemedText>
        </View>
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
  loadingText: {
    marginTop: 16,
    color: '#666',
  },
  periodFilters: {
    marginBottom: 16,
  },
  periodFiltersContent: {
    paddingRight: 16,
  },
  periodFilter: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginRight: 8,
    backgroundColor: '#f0f0f0',
  },
  activePeriod: {
    backgroundColor: '#007BFF',
  },
  periodText: {
    color: '#666',
    fontWeight: '500',
  },
  activePeriodText: {
    color: '#fff',
  },
  section: {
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionIcon: {
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    flex: 1,
  },
  exportButton: {
    padding: 8,
  },
  statsContainer: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  statsRow: {
    flexDirection: 'row',
  },
  statItem: {
    flex: 1,
    padding: 16,
    alignItems: 'center',
    borderWidth: 0.5,
    borderColor: '#eee',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: '#666',
  },
  chartContainer: {
    height: 220,
    marginBottom: 16,
  },
  barChart: {
    flex: 1,
    flexDirection: 'row',
  },
  chartLegend: {
    width: 60,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingVertical: 10,
  },
  legendText: {
    fontSize: 12,
    color: '#666',
  },
  chartBars: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    paddingBottom: 30,
  },
  barContainer: {
    alignItems: 'center',
    width: 40,
  },
  bar: {
    width: 20,
    backgroundColor: '#007BFF',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barLabel: {
    position: 'absolute',
    bottom: 5,
    fontSize: 12,
  },
  pieChartContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  pieChart: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: '#e0e0e0',
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 16,
  },
  pieSlice: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
  },
  projectTimeSlice: {
    backgroundColor: '#2196F3', // Project time slice (76%)
  },
  meetingTimeSlice: {
    backgroundColor: '#FF9800', // Meeting time slice (12%)
  },
  breakTimeSlice: {
    backgroundColor: '#4CAF50', // Break time slice (8%)
  },
  otherTimeSlice: {
    backgroundColor: '#9C27B0', // Other time slice (4%)
  },
  pieLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 8,
  },
  legendColor: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 4,
  },
  legendItemText: {
    fontSize: 12,
    color: '#666',
  },
  totalHours: {
    alignItems: 'center',
    paddingTop: 8,
  },
  totalHoursText: {
    fontSize: 14,
    color: '#666',
  },
  projectStatusContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  projectStatusItem: {
    alignItems: 'center',
  },
  statusIndicator: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusValue: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statusLabel: {
    fontSize: 12,
    color: '#666',
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  printButton: {
    backgroundColor: '#607D8B',
  },
  exportAllButton: {
    backgroundColor: '#FF5722',
  },
  shareButton: {
    backgroundColor: '#4CAF50',
  },
  actionButtonText: {
    color: '#fff',
    marginLeft: 6,
    fontWeight: '500',
  },
  footer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  footerText: {
    fontSize: 12,
    color: '#999',
  },
});
