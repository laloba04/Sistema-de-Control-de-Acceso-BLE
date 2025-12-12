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
  serverTimestamp
} from 'firebase/firestore';

// Tipos de permisos disponibles en la aplicación
export type PermissionType = 
  | 'view_members' 
  | 'manage_members' 
  | 'view_finances' 
  | 'edit_finances' 
  | 'create_invoices'
  | 'manage_invoices'
  | 'view_schedules' 
  | 'edit_schedules' 
  | 'submit_reports' 
  | 'manage_reports'
  | 'manage_roles'
  | 'all';

// Información base de un rol
export interface Role {
  id: string;
  teamId: string;
  name: string;
  permissions: PermissionType[];
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

// Información de un miembro del equipo con su rol
export interface TeamMemberWithRole {
  id: string;
  userId: string;
  teamId: string;
  displayName?: string;
  email?: string | null;
  photoURL?: string | null;
  roleId: string;
  roleName?: string;
  joinedAt?: any;
}

// Lista estándar de permisos
export const availablePermissions: Array<{id: PermissionType, name: string, description: string}> = [
  { id: 'view_members', name: 'Ver miembros', description: 'Permite ver la lista de miembros del equipo' },
  { id: 'manage_members', name: 'Gestionar miembros', description: 'Permite añadir, eliminar y modificar miembros del equipo' },
  { id: 'view_finances', name: 'Ver finanzas', description: 'Permite ver datos financieros, facturas y presupuestos' },
  { id: 'edit_finances', name: 'Editar finanzas', description: 'Permite añadir y modificar registros financieros' },
  { id: 'create_invoices', name: 'Crear facturas', description: 'Permite crear facturas y presupuestos' },
  { id: 'manage_invoices', name: 'Gestionar facturas', description: 'Permite gestionar todas las facturas y presupuestos del equipo' },
  { id: 'view_schedules', name: 'Ver horarios', description: 'Permite ver los horarios del equipo' },
  { id: 'edit_schedules', name: 'Editar horarios', description: 'Permite crear y modificar horarios' },
  { id: 'submit_reports', name: 'Enviar informes', description: 'Permite enviar informes' },
  { id: 'manage_reports', name: 'Gestionar informes', description: 'Permite gestionar todos los informes del equipo' },
  { id: 'manage_roles', name: 'Gestionar roles', description: 'Permite crear y modificar roles y permisos' },
  { id: 'all', name: 'Todos los permisos', description: 'Acceso completo a todas las funcionalidades' },
];

// Función para crear roles predeterminados al crear un nuevo equipo
export const createDefaultTeamRoles = async (teamId: string, creatorId: string): Promise<string[]> => {
  try {
    const rolesRef = collection(db, 'teamRoles');
    const roleIds: string[] = [];
    
    // Rol de Administrador
    const adminRoleData = {
      teamId,
      name: 'Administrador',
      permissions: ['all'] as PermissionType[],
      createdBy: creatorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const adminRoleRef = await addDoc(rolesRef, adminRoleData);
    roleIds.push(adminRoleRef.id);
    
    // Rol de Miembro
    const memberRoleData = {
      teamId,
      name: 'Miembro',
      permissions: ['view_members', 'view_finances', 'view_schedules'] as PermissionType[],
      createdBy: creatorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const memberRoleRef = await addDoc(rolesRef, memberRoleData);
    roleIds.push(memberRoleRef.id);
    
    // Asignar rol de Administrador al creador
    await assignRoleToMember(teamId, creatorId, adminRoleRef.id);
    
    return roleIds;
  } catch (error) {
    console.error('Error creating default team roles:', error);
    throw error;
  }
};

// Función para crear un nuevo rol
export const createTeamRole = async (roleData: Omit<Role, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
  try {
    const rolesRef = collection(db, 'teamRoles');
    
    const dataToSave = {
      ...roleData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(rolesRef, dataToSave);
    return docRef.id;
  } catch (error) {
    console.error('Error creating team role:', error);
    throw error;
  }
};

// Función para actualizar un rol existente
export const updateTeamRole = async (roleId: string, roleData: Partial<Role>): Promise<boolean> => {
  try {
    const roleRef = doc(db, 'teamRoles', roleId);
    
    await updateDoc(roleRef, {
      ...roleData,
      updatedAt: serverTimestamp()
    });
    
    return true;
  } catch (error) {
    console.error('Error updating team role:', error);
    throw error;
  }
};

// Función para eliminar un rol
export const deleteTeamRole = async (roleId: string): Promise<boolean> => {
  try {
    // Verificar si hay miembros con este rol antes de eliminarlo
    const memberAssignmentsRef = collection(db, 'teamMemberRoles');
    const q = query(memberAssignmentsRef, where('roleId', '==', roleId));
    const snapshot = await getDocs(q);
    
    if (!snapshot.empty) {
      throw new Error('No se puede eliminar un rol mientras haya miembros asignados a él');
    }
    
    await deleteDoc(doc(db, 'teamRoles', roleId));
    return true;
  } catch (error) {
    console.error('Error deleting team role:', error);
    throw error;
  }
};

// Función para obtener todos los roles de un equipo
export const getTeamRoles = async (teamId: string): Promise<Role[]> => {
  try {
    const rolesRef = collection(db, 'teamRoles');
    const q = query(
      rolesRef,
      where('teamId', '==', teamId)
    );
    
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as Role));
  } catch (error) {
    console.error('Error getting team roles:', error);
    throw error;
  }
};

// Función para asignar un rol a un miembro del equipo
export const assignRoleToMember = async (teamId: string, userId: string, roleId: string): Promise<boolean> => {
  try {
    // Verificar que el usuario es miembro del equipo
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (!teamDoc.exists() || !(teamDoc.data().members || []).includes(userId)) {
      throw new Error('El usuario no es miembro de este equipo');
    }
    
    // Verificar que el rol existe y pertenece al equipo
    const roleRef = doc(db, 'teamRoles', roleId);
    const roleDoc = await getDoc(roleRef);
    
    if (!roleDoc.exists() || roleDoc.data().teamId !== teamId) {
      throw new Error('El rol no existe o no pertenece a este equipo');
    }
    
    // Verificar si ya existe una asignación para este usuario en este equipo
    const memberRolesRef = collection(db, 'teamMemberRoles');
    const q = query(
      memberRolesRef,
      where('teamId', '==', teamId),
      where('userId', '==', userId)
    );
    
    const snapshot = await getDocs(q);
    
    if (!snapshot.empty) {
      // Si ya existe, actualizar la asignación
      const docId = snapshot.docs[0].id;
      await updateDoc(doc(memberRolesRef, docId), {
        roleId,
        updatedAt: serverTimestamp()
      });
    } else {
      // Si no existe, crear nueva asignación
      await addDoc(memberRolesRef, {
        teamId,
        userId,
        roleId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    
    return true;
  } catch (error) {
    console.error('Error assigning role to member:', error);
    throw error;
  }
};

// Función para obtener el rol de un miembro en un equipo
export const getMemberRole = async (teamId: string, userId: string): Promise<Role | null> => {
  try {
    // Buscar la asignación de rol
    const memberRolesRef = collection(db, 'teamMemberRoles');
    const q = query(
      memberRolesRef,
      where('teamId', '==', teamId),
      where('userId', '==', userId)
    );
    
    const snapshot = await getDocs(q);
    
    if (snapshot.empty) {
      return null;
    }
    
    const roleId = snapshot.docs[0].data().roleId;
    
    // Obtener los detalles del rol
    const roleRef = doc(db, 'teamRoles', roleId);
    const roleDoc = await getDoc(roleRef);
    
    if (!roleDoc.exists()) {
      return null;
    }
    
    return {
      id: roleDoc.id,
      ...roleDoc.data()
    } as Role;
  } catch (error) {
    console.error('Error getting member role:', error);
    throw error;
  }
};

// Función para verificar si un usuario tiene un permiso específico
export const hasMemberPermission = async (teamId: string, userId: string, permission: PermissionType): Promise<boolean> => {
  try {
    const role = await getMemberRole(teamId, userId);
    
    if (!role) {
      return false;
    }
    
    // Si tiene permiso 'all', tiene todos los permisos
    if (role.permissions.includes('all')) {
      return true;
    }
    
    return role.permissions.includes(permission);
  } catch (error) {
    console.error('Error checking member permission:', error);
    return false;
  }
};

// Función para obtener todos los miembros de un equipo con sus roles
export const getTeamMembersWithRoles = async (teamId: string): Promise<TeamMemberWithRole[]> => {
  try {
    // Obtener el equipo y sus miembros
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (!teamDoc.exists()) {
      throw new Error('El equipo no existe');
    }
    
    const memberIds = teamDoc.data().members || [];
    
    if (memberIds.length === 0) {
      return [];
    }
    
    // Obtener las asignaciones de roles para estos miembros
    const memberRolesRef = collection(db, 'teamMemberRoles');
    const q = query(
      memberRolesRef,
      where('teamId', '==', teamId)
    );
    
    const roleSnapshot = await getDocs(q);
    const memberRoles: Record<string, string> = {};
    
    roleSnapshot.forEach(doc => {
      const data = doc.data();
      memberRoles[data.userId] = data.roleId;
    });
    
    // Obtener todos los roles del equipo
    const roles = await getTeamRoles(teamId);
    const rolesMap: Record<string, Role> = {};
    
    roles.forEach(role => {
      rolesMap[role.id] = role;
    });
    
    // Obtener información de los usuarios
    const members: TeamMemberWithRole[] = [];
    
    for (const userId of memberIds) {
      const userRef = doc(db, 'userProfiles', userId);
      const userDoc = await getDoc(userRef);
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        const roleId = memberRoles[userId] || '';
        const role = rolesMap[roleId];
        
        members.push({
          id: userId,
          userId,
          teamId,
          displayName: userData.displayName || '',
          email: userData.email || null,
          photoURL: userData.photoURL || null,
          roleId: roleId,
          roleName: role ? role.name : 'Sin rol asignado'
        });
      }
    }
    
    return members;
  } catch (error) {
    console.error('Error getting team members with roles:', error);
    throw error;
  }
};
