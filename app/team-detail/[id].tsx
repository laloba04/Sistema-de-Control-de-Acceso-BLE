// filepath: /home/diego/Escritorio/my-firebase-expo-app/app/team-detail/[id].tsx
import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  ActivityIndicator, 
  TouchableOpacity, 
  View, 
  Alert,
  FlatList,
  ScrollView
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { Stack, useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { ThemedView } from '@/components/ThemedView';
import { ThemedText } from '@/components/ThemedText';
import { getTeamDirectly, getTeamMembers } from '@/firebase/firestore';
import * as Haptics from 'expo-haptics';

// Interfaces
interface User {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}

interface TeamMember {
  id: string;
  displayName?: string;
  email?: string | null | undefined;
  role?: string;
}

interface Team {
  id: string;
  name: string;
  description?: string;
  members: string[];
  createdBy: string;
  createdByName?: string;
  memberCount?: number;
  createdAt?: Date | any;
  updatedAt?: Date | any;
}

export default function TeamDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTab, setCurrentTab] = useState('members'); // members, finances, reports, etc.

  useEffect(() => {
    loadTeamData();
  }, [id]);

  const loadTeamData = async () => {
    if (!id) return;
    
    try {
      setLoading(true);
      const teamData = await getTeamDirectly(id as string);
      if (teamData) {
        setTeam(teamData as unknown as Team);
        
        const memberData = await getTeamMembers(id as string);
        setMembers(memberData);
      } else {
        Alert.alert('Error', 'No se pudo encontrar el equipo');
        router.back();
      }
    } catch (error) {
      console.error('Error loading team data:', error);
      Alert.alert('Error', 'Error al cargar los datos del equipo');
    } finally {
      setLoading(false);
    }
  };

  const renderMember = ({ item }: { item: TeamMember }) => {
    return (
      <View style={styles.memberItem}>
        <View style={styles.memberAvatar}>
          <FontAwesome name="user-circle" size={40} color="#7c7c7c" />
        </View>
        <View style={styles.memberInfo}>
          <ThemedText style={styles.memberName}>{item.displayName || (item.email ? item.email.split('@')[0] : 'Usuario')}</ThemedText>
          <ThemedText style={styles.memberEmail}>{item.email || 'Sin email'}</ThemedText>
          <View style={styles.memberRoleBadge}>
            <ThemedText style={styles.memberRole}>{item.role || 'Miembro'}</ThemedText>
          </View>
        </View>
        <TouchableOpacity
          style={styles.memberActionsButton}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            Alert.alert('Opciones', 'Aquí irían opciones como cambiar rol, eliminar, etc.');
          }}
        >
          <FontAwesome name="ellipsis-v" size={20} color="#666" />
        </TouchableOpacity>
      </View>
    );
  };

  const renderTabContent = () => {
    switch (currentTab) {
      case 'members':
        return (
          <View style={styles.tabContent}>
            <View style={styles.sectionHeader}>
              <ThemedText type="subtitle">Miembros del Equipo</ThemedText>
              <TouchableOpacity 
                style={styles.addButton}
                onPress={() => {
                  router.push({
                    pathname: '/add-team-member',
                    params: { teamId: id }
                  } as any);
                }}
              >
                <FontAwesome name="plus" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
            
            {members.length === 0 ? (
              <ThemedView style={styles.emptyContainer}>
                <FontAwesome name="users" size={50} color="#ccc" />
                <ThemedText style={styles.emptyText}>No hay miembros en este equipo</ThemedText>
              </ThemedView>
            ) : (
              <FlatList
                data={members}
                renderItem={renderMember}
                keyExtractor={item => item.id}
                style={styles.membersList}
              />
            )}
          </View>
        );
      case 'finances':
        return (
          <View style={styles.tabContent}>
            <View style={styles.sectionHeader}>
              <ThemedText type="subtitle">Finanzas</ThemedText>
              <TouchableOpacity 
                style={styles.addButton}
                onPress={() => {
                  router.push({
                    pathname: '/team-finances/[teamId]',
                    params: { teamId: id }
                  } as any);
                }}
              >
                <FontAwesome name="arrow-right" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
            <ThemedView style={styles.financeModuleContainer}>
              <View style={styles.financeCard}>
                <FontAwesome name="money" size={24} color="#4CAF50" />
                <ThemedText style={styles.financeCardTitle}>Gestión de Ingresos y Gastos</ThemedText>
                <ThemedText style={styles.financeCardSubtext}>Gestiona los movimientos financieros del equipo</ThemedText>
                <TouchableOpacity 
                  style={styles.financeCardButton}
                  onPress={() => {
                    router.push({
                      pathname: '/team-finances/[teamId]',
                      params: { teamId: id }
                    } as any);
                  }}
                >
                  <ThemedText style={styles.financeCardButtonText}>Ir a Finanzas</ThemedText>
                </TouchableOpacity>
              </View>
              
              <View style={styles.financeCard}>
                <FontAwesome name="file-text-o" size={24} color="#2196F3" />
                <ThemedText style={styles.financeCardTitle}>Facturas y Presupuestos</ThemedText>
                <ThemedText style={styles.financeCardSubtext}>Crea y gestiona facturas y presupuestos profesionales</ThemedText>
                <TouchableOpacity 
                  style={styles.financeCardButton}
                  onPress={() => {
                    router.push({
                      pathname: '/team-invoices/[teamId]',
                      params: { teamId: id }
                    } as any);
                  }}
                >
                  <ThemedText style={styles.financeCardButtonText}>Ir a Facturas</ThemedText>
                </TouchableOpacity>
              </View>
            </ThemedView>
          </View>
        );
      case 'reports':
        return (
          <View style={styles.tabContent}>
            <View style={styles.sectionHeader}>
              <ThemedText type="subtitle">Informes</ThemedText>
              <TouchableOpacity 
                style={styles.addButton}
                onPress={() => {
                  router.push({
                    pathname: '/team-reports/[teamId]',
                    params: { teamId: id }
                  } as any);
                }}
              >
                <FontAwesome name="arrow-right" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
            <ThemedView style={styles.financeModuleContainer}>
              <View style={styles.financeCard}>
                <FontAwesome name="bar-chart" size={24} color="#9C27B0" />
                <ThemedText style={styles.financeCardTitle}>Análisis Financiero</ThemedText>
                <ThemedText style={styles.financeCardSubtext}>Gráficos e informes de ingresos y gastos</ThemedText>
                <TouchableOpacity 
                  style={styles.financeCardButton}
                  onPress={() => {
                    router.push({
                      pathname: '/team-reports/[teamId]',
                      params: { teamId: id }
                    } as any);
                  }}
                >
                  <ThemedText style={styles.financeCardButtonText}>Ver Informes</ThemedText>
                </TouchableOpacity>
              </View>
              
              <View style={styles.financeCard}>
                <FontAwesome name="line-chart" size={24} color="#FF9800" />
                <ThemedText style={styles.financeCardTitle}>Rendimiento del Equipo</ThemedText>
                <ThemedText style={styles.financeCardSubtext}>Métricas, estadísticas y análisis avanzados</ThemedText>
                <TouchableOpacity 
                  style={styles.financeCardButton}
                  onPress={() => {
                    router.push({
                      pathname: '/team-reports/[teamId]',
                      params: { teamId: id }
                    } as any);
                  }}
                >
                  <ThemedText style={styles.financeCardButtonText}>Ver Métricas</ThemedText>
                </TouchableOpacity>
              </View>
            </ThemedView>
          </View>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <ThemedView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007BFF" />
        <ThemedText style={styles.loadingText}>Cargando detalles del equipo...</ThemedText>
      </ThemedView>
    );
  }

  return (
    <>
      <Stack.Screen 
        options={{ 
          title: team?.name || 'Detalles del Equipo',
          headerRight: () => (
            <TouchableOpacity 
              style={styles.headerButton}
              onPress={() => {
                Alert.alert(
                  'Opciones del Equipo',
                  'Selecciona una acción',
                  [
                    { text: 'Editar equipo', onPress: () => console.log('Editar equipo') },
                    { text: 'Configuración', onPress: () => console.log('Configuración') },
                    { text: 'Cancelar', style: 'cancel' }
                  ]
                );
              }}
            >
              <FontAwesome name="cog" size={24} color="#007BFF" />
            </TouchableOpacity>
          )
        }} 
      />
      <ThemedView style={styles.container}>
        {/* Team Header */}
        <ThemedView style={styles.teamHeader}>
          <View style={styles.teamIconLarge}>
            <FontAwesome name="users" size={40} color="#007BFF" />
          </View>
          <ThemedText style={styles.teamName}>{team?.name}</ThemedText>
          <ThemedText style={styles.teamDescription}>{team?.description || 'Sin descripción'}</ThemedText>
          
          <View style={styles.teamMetaInfo}>
            <View style={styles.metaItem}>
              <FontAwesome name="user" size={14} color="#666" />
              <ThemedText style={styles.metaText}>{team?.memberCount || members.length || 0} miembros</ThemedText>
            </View>
            <View style={styles.metaItem}>
              <FontAwesome name="calendar" size={14} color="#666" />
              <ThemedText style={styles.metaText}>
                Creado: {team?.createdAt ? new Date(team.createdAt.seconds * 1000).toLocaleDateString() : 'Desconocido'}
              </ThemedText>
            </View>
          </View>
        </ThemedView>

        {/* Navigation Tabs */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          style={styles.tabBar}
          contentContainerStyle={styles.tabBarContent}
        >
          <TouchableOpacity 
            style={[styles.tab, currentTab === 'members' && styles.activeTab]}
            onPress={() => {
              setCurrentTab('members');
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <FontAwesome name="users" size={16} color={currentTab === 'members' ? "#007BFF" : "#666"} />
            <ThemedText style={[styles.tabText, currentTab === 'members' && styles.activeTabText]}>Miembros</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.tab, currentTab === 'finances' && styles.activeTab]}
            onPress={() => {
              router.push({
                pathname: '/team-finances/[teamId]',
                params: { teamId: id }
              } as any);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <FontAwesome name="money" size={16} color="#666" />
            <ThemedText style={styles.tabText}>Finanzas</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.tab]}
            onPress={() => {
              router.push({
                pathname: '/team-invoices/[teamId]',
                params: { teamId: id }
              } as any);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <FontAwesome name="file-text-o" size={16} color="#666" />
            <ThemedText style={styles.tabText}>Facturas</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.tab, currentTab === 'reports' && styles.activeTab]}
            onPress={() => {
              router.push({
                pathname: '/team-reports/[teamId]',
                params: { teamId: id }
              } as any);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <FontAwesome name="bar-chart" size={16} color="#666" />
            <ThemedText style={styles.tabText}>Informes</ThemedText>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.tab}
            onPress={() => {
              router.push({
                pathname: '/team-roles/[teamId]',
                params: { teamId: id }
              } as any);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
          >
            <FontAwesome name="id-badge" size={16} color="#666" />
            <ThemedText style={styles.tabText}>Roles</ThemedText>
          </TouchableOpacity>
        </ScrollView>

        {/* Tab content container */}
        <View style={styles.tabContentContainer}>
          {renderTabContent()}
        </View>
      </ThemedView>
    </>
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
  loadingText: {
    marginTop: 8,
    color: '#666',
  },
  headerButton: {
    marginRight: 8,
    padding: 4,
  },
  teamHeader: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  teamIconLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#e6f2ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  teamName: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  teamDescription: {
    textAlign: 'center',
    color: '#666',
    marginBottom: 16,
  },
  teamMetaInfo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 8,
  },
  metaText: {
    fontSize: 14,
    color: '#666',
    marginLeft: 4,
  },
  tabBar: {
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  tabBarContent: {
    padding: 8,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginHorizontal: 4,
    borderRadius: 20,
  },
  activeTab: {
    backgroundColor: '#e6f2ff',
  },
  tabText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#666',
  },
  activeTabText: {
    color: '#007BFF',
    fontWeight: '500',
  },
  tabContentContainer: {
    flex: 1,
  },
  tabContent: {
    flex: 1,
    padding: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  addButton: {
    backgroundColor: '#007BFF',
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    marginTop: 16,
    color: '#666',
  },
  membersList: {
    flex: 1,
  },
  memberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  memberAvatar: {
    marginRight: 12,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  memberEmail: {
    color: '#666',
    fontSize: 14,
  },
  memberRoleBadge: {
    backgroundColor: '#e6f2ff',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  memberRole: {
    color: '#007BFF',
    fontSize: 12,
    fontWeight: '500',
  },
  memberActionsButton: {
    padding: 10,
  },
  comingSoonContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comingSoonText: {
    marginTop: 16,
    fontSize: 18,
    fontWeight: 'bold',
  },
  comingSoonSubtext: {
    marginTop: 8,
    color: '#666',
    textAlign: 'center',
  },
  financeModuleContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    padding: 8,
  },
  financeCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    width: '48%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: 'center',
  },
  financeCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 12,
    textAlign: 'center',
  },
  financeCardSubtext: {
    fontSize: 12,
    color: '#666',
    marginTop: 8,
    textAlign: 'center',
  },
  financeCardButton: {
    backgroundColor: '#007BFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 12,
  },
  financeCardButtonText: {
    color: '#fff',
    fontWeight: '500',
  }
});
