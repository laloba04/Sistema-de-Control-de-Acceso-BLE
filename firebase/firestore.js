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
  onSnapshot,
  setDoc,
  writeBatch,
  startAt,
  endAt,
  limit
} from 'firebase/firestore';

// User Profiles
export const createUserProfile = async (userId, userData) => {
  try {
    const userDocRef = doc(db, 'userProfiles', userId);
    // Include timestamps and ensure role defaulting
    const dataToSave = {
      ...userData,
      updatedAt: serverTimestamp(),
      role: userData.role || 'employee'
    };
    
    // For new users, add a createdAt field
    const userDoc = await getDoc(userDocRef);
    if (!userDoc.exists()) {
      dataToSave.createdAt = serverTimestamp();
    }
    
    await setDoc(userDocRef, dataToSave, { merge: true });
    return true;
  } catch (error) {
    console.error('Error creating/updating user profile:', error);
    throw error;
  }
};

/**
 * Actualiza la dirección MAC y nombre del dispositivo Bluetooth de un usuario
 * @param {string} userId - ID del usuario
 * @param {string} macAddress - Dirección MAC del dispositivo Bluetooth
 * @param {string} deviceName - Nombre del dispositivo Bluetooth
 */
export const updateUserMacAddress = async (userId, macAddress, deviceName) => {
  if (!userId || !macAddress) {
    throw new Error('Se requiere userId y macAddress');
  }
  
  try {
    // Normalizar dirección MAC (convertir a mayúsculas)
    const normalizedMac = macAddress.toUpperCase();
    
    // Comprobar que la colección correcta esté siendo usada
    const userDocRef = doc(db, 'userProfiles', userId);
    const userDoc = await getDoc(userDocRef);
    
    if (!userDoc.exists()) {
      console.warn(`El usuario ${userId} no existe en la colección userProfiles`);
      // Crear el documento si no existe
      await setDoc(userDocRef, {
        macAddress: normalizedMac,
        deviceName: deviceName || 'Dispositivo Bluetooth',
        macLastUpdated: serverTimestamp()
      });
    } else {
      // Actualizar en colección de userProfiles
      await updateDoc(userDocRef, {
        macAddress: normalizedMac,
        deviceName: deviceName || 'Dispositivo Bluetooth',
        macLastUpdated: serverTimestamp()
      });
    }
    
    // También actualizar en colección de dispositivos para búsqueda rápida
    await setDoc(doc(db, 'devices', normalizedMac), {
      userId,
      deviceName: deviceName || 'Dispositivo Bluetooth',
      lastUpdated: serverTimestamp()
    });
    
    console.log(`Dirección MAC ${normalizedMac} registrada para el usuario ${userId}`);
    return true;
  } catch (error) {
    console.error('Error al actualizar dirección MAC:', error);
    throw error;
  }
};

/**
 * Verifica si una dirección MAC ya está registrada por algún usuario
 * @param {string} macAddress - Dirección MAC a verificar
 * @returns {boolean|string} false si no existe, o el ID del usuario si existe
 */
export const checkMacAddressExists = async (macAddress) => {
  if (!macAddress) return false;
  
  try {
    // Normalizar dirección MAC
    const normalizedMac = macAddress.toUpperCase();
    
    // Verificar en la colección de dispositivos
    const deviceDoc = await getDoc(doc(db, 'devices', normalizedMac));
    
    if (deviceDoc.exists()) {
      return deviceDoc.data().userId;
    }
    
    return false;
  } catch (error) {
    console.error('Error al verificar dirección MAC:', error);
    return false;
  }
};

/**
 * Obtiene información de un usuario a partir de una dirección MAC
 * Usado por el sistema Raspberry Pi para autenticación
 * @param {string} macAddress - Dirección MAC del dispositivo
 * @returns {Object|null} Datos del usuario o null si no se encuentra
 */
export const getUserByMacAddress = async (macAddress) => {
  if (!macAddress) return null;
  
  try {
    // Normalizar dirección MAC
    const normalizedMac = macAddress.toUpperCase();
    
    // Buscar en la colección de dispositivos
    const deviceDoc = await getDoc(doc(db, 'devices', normalizedMac));
    
    if (!deviceDoc.exists()) {
      console.log(`No se encontró ningún usuario con la MAC ${normalizedMac}`);
      return null;
    }
    
    const { userId } = deviceDoc.data();
    
    // Obtener datos del usuario de la colección correcta: userProfiles
    const userDoc = await getDoc(doc(db, 'userProfiles', userId));
    
    if (!userDoc.exists()) {
      console.log(`Usuario ${userId} no encontrado en la base de datos`);
      return null;
    }
    
    // Devolver información relevante del usuario
    const userData = userDoc.data();
    return {
      userId,
      displayName: userData.displayName || '',
      email: userData.email || '',
      role: userData.role || 'employee',
      department: userData.department || '',
      deviceName: userData.deviceName || ''
    };
  } catch (error) {
    console.error('Error al buscar usuario por MAC:', error);
    return null;
  }
};

/**
 * Registra un evento de acceso (entrada/salida) para un usuario
 * Versión unificada que soporta registro por ID de usuario o por MAC de dispositivo
 * 
 * @param {Object} params - Parámetros de registro
 * @param {string} [params.userId] - ID del usuario (opcional si se proporciona macAddress)
 * @param {string} [params.macAddress] - Dirección MAC del dispositivo (opcional si se proporciona userId)
 * @param {string} [params.deviceName] - Nombre del dispositivo (opcional)
 * @param {string} params.eventType - Tipo de evento ('entry' o 'exit')
 * @param {string|Object} [params.location] - Ubicación del evento (opcional)
 * @returns {Promise<Object>} Resultado de la operación
 */
export const registerAccessEvent = async (params) => {
  // Si se pasan argumentos posicionales en lugar de un objeto, convertirlos al formato nuevo
  if (arguments.length > 1) {
    console.warn('registerAccessEvent: Uso de API antigua detectado, considere actualizar a la nueva API');
    // Detectar qué versión de la API se está usando
    if (typeof arguments[0] === 'string' && ['entry', 'exit'].includes(arguments[1])) {
      // Antigua API: (macAddress, eventType, location)
      params = {
        macAddress: arguments[0],
        eventType: arguments[1],
        location: arguments[2] || 'Main Entrance'
      };
    } else {
      // Otra API antigua: (userId, macAddress, deviceName, eventType, location)
      params = {
        userId: arguments[0],
        macAddress: arguments[1],
        deviceName: arguments[2],
        eventType: arguments[3],
        location: arguments[4] || {}
      };
    }
  }
  
  // Validar parámetros
  if (!params) throw new Error('Se requieren parámetros para registrar evento de acceso');
  if (!params.eventType || !['entry', 'exit'].includes(params.eventType)) {
    throw new Error('Tipo de evento inválido. Debe ser "entry" o "exit"');
  }
  if (!params.userId && !params.macAddress) {
    throw new Error('Se requiere userId o macAddress para registrar evento de acceso');
  }
  
  try {
    let userId = params.userId;
    let userData = null;
    let normalizedMac = params.macAddress ? params.macAddress.toUpperCase() : null;
    let deviceName = params.deviceName || null;
    
    // Si solo tenemos la MAC, buscar el usuario asociado
    if (!userId && normalizedMac) {
      const deviceDoc = await getDoc(doc(db, 'devices', normalizedMac));
      if (deviceDoc.exists()) {
        userId = deviceDoc.data().userId;
      } else {
        // Buscar en userProfiles por la MAC
        const q = query(
          collection(db, 'userProfiles'),
          where('macAddress', '==', normalizedMac)
        );
        const querySnapshot = await getDocs(q);
        
        if (querySnapshot.empty) {
          throw new Error('MAC address not registered in the system');
        }
        
        userId = querySnapshot.docs[0].id;
        userData = querySnapshot.docs[0].data();
        deviceName = userData.deviceName || deviceName || 'Dispositivo desconocido';
      }
    }
    
    // Si no tenemos la MAC pero sí el userId, buscar la MAC registrada
    if (userId && !normalizedMac) {
      const userProfile = await getUserProfile(userId);
      if (userProfile && userProfile.macAddress) {
        normalizedMac = userProfile.macAddress.toUpperCase();
        deviceName = deviceName || userProfile.deviceName || 'Dispositivo desconocido';
      }
    }
    
    // Si aún no tenemos userData, obtenerlo
    if (!userData && userId) {
      userData = await getUserProfile(userId);
    }
    
    // Timestamp y fecha/hora
    const timestamp = serverTimestamp();
    const now = new Date();
    const date = now.toISOString().split('T')[0]; // YYYY-MM-DD
    const time = now.toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    
    // Calcular duración si es salida
    let durationSeconds = null;
    let entryTimestamp = null;
    
    if (params.eventType === 'exit' && userId) {
      // Buscar la última entrada del usuario
      const lastEntryQuery = query(
        collection(db, 'access_logs'),
        where('user_id', '==', userId),
        where('event_type', '==', 'entry'),
        orderBy('timestamp', 'desc'),
        limit(1)
      );
      
      const lastEntrySnapshot = await getDocs(lastEntryQuery);
      
      if (!lastEntrySnapshot.empty) {
        const lastEntryDoc = lastEntrySnapshot.docs[0];
        const lastEntryData = lastEntryDoc.data();
        
        if (lastEntryData.timestamp) {
          // Calcular duración en segundos
          const entryTime = lastEntryData.timestamp.toDate();
          durationSeconds = Math.floor((now.getTime() - entryTime.getTime()) / 1000);
          entryTimestamp = lastEntryData.timestamp;
        }
      }
    }
    
    // Crear el registro de acceso
    const accessLogRef = doc(collection(db, 'access_logs'));
    const accessLogData = {
      id: accessLogRef.id,
      user_id: userId,
      user_name: userData?.displayName || 'Unknown User',
      device_mac: normalizedMac,
      device_name: deviceName || 'Dispositivo desconocido',
      event_type: params.eventType,
      timestamp,
      date,
      time,
      location: params.location || null
    };
    
    // Agregar campos adicionales si es una salida con entrada previa
    if (params.eventType === 'exit' && durationSeconds !== null) {
      accessLogData.duration_seconds = durationSeconds;
      accessLogData.entry_timestamp = entryTimestamp;
    }
    
    await setDoc(accessLogRef, accessLogData);
    
    // Actualizar estado actual de acceso del usuario - CORREGIDO: Usar userProfiles en lugar de users
    if (userId) {
      const userDocRef = doc(db, 'userProfiles', userId);
      await updateDoc(userDocRef, {
        access_status: {
          currentlyPresent: params.eventType === 'entry',
          lastEventType: params.eventType,
          lastEventTimestamp: timestamp,
          lastLocation: params.location || null
        }
      });
    }
    
    return {
      success: true,
      logId: accessLogRef.id,
      userId: userId
    };
  } catch (error) {
    console.error('Error al registrar evento de acceso:', error);
    return {
      success: false,
      error: error.message
    };
  }
};

/**
 * Se suscribe a los registros de acceso de un usuario en tiempo real
 * @param {string} userId - ID del usuario
 * @param {Function} callback - Función a ejecutar cuando hay cambios
 * @returns {Function} Función para cancelar la suscripción
 */
export const subscribeToUserAccessLogs = (userId, callback) => {
  try {
    if (!userId) {
      console.error("Cannot subscribe to access logs - no user ID provided");
      callback(null);
      return () => {};
    }
    
    // Primero obtener el perfil del usuario para conseguir su MAC
    getUserProfile(userId).then(userProfile => {
      if (!userProfile || !userProfile.macAddress) {
        console.log("No MAC address registered for this user");
        callback(null);
        return;
      }
      
      // Suscribirse a los cambios en los registros de acceso
      const q = query(
        collection(db, 'access_logs'),
        where('device_mac', '==', userProfile.macAddress.toUpperCase()),
        orderBy('timestamp', 'desc'),
        limit(10) // Limitamos a los últimos 10 registros
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const logs = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        
        // Procesamos los logs antes de enviarlos
        callback(processAccessLogs(logs));
      });
      
      return unsubscribe;
    }).catch(error => {
      console.error("Error getting user profile for access logs:", error);
      callback(null);
    });
    
    // Retornar una función de limpieza vacía en caso de error
    return () => {};
  } catch (error) {
    console.error("Error in subscribeToUserAccessLogs:", error);
    callback(null);
    return () => {};
  }
};

// Función para actualizar el rol de un usuario (solo para managers y admins)
export const updateUserRole = async (userId, newRole) => {
  try {
    // Verificar que el nuevo rol sea válido
    if (!['employee', 'manager', 'admin'].includes(newRole)) {
      throw new Error('Invalid role specified');
    }
    
    const userDocRef = doc(db, 'userProfiles', userId);
    await updateDoc(userDocRef, {
      role: newRole,
      updatedAt: serverTimestamp()
    });
    return true;
  } catch (error) {
    console.error('Error updating user role:', error);
    throw error;
  }
};

// Función para obtener el último registro de acceso de un usuario
export const getLastAccessLog = async (userId) => {
  try {
    // Primero, obtener la MAC del usuario
    const userProfile = await getUserProfile(userId);
    if (!userProfile || !userProfile.macAddress) {
      return null;
    }
    
    // Buscar los registros de acceso más recientes para esta MAC
    const q = query(
      collection(db, 'access_logs'),
      where('device_mac', '==', userProfile.macAddress.toUpperCase()),
      orderBy('timestamp', 'desc'),
      limit(2) // Obtenemos los últimos 2 registros (entrada y salida)
    );
    
    const querySnapshot = await getDocs(q);
    const logs = [];
    
    querySnapshot.forEach(doc => {
      logs.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    // Procesamos los logs para devolver la información más relevante
    return processAccessLogs(logs);
  } catch (error) {
    console.error('Error getting last access log:', error);
    return null;
  }
};

// Función auxiliar para procesar los logs de acceso y estructurarlos correctamente
const processAccessLogs = (logs) => {
  if (!logs || logs.length === 0) return null;
  
  // Encuentra el último registro de entrada
  const lastEntryLog = logs.find(log => log.event_type === 'entry');
  // Encuentra el último registro de salida después de la entrada
  const lastExitLog = logs.find(log => 
    log.event_type === 'exit' && 
    lastEntryLog && 
    new Date(log.timestamp) > new Date(lastEntryLog.timestamp)
  );
  
  // Determinar si el usuario está actualmente en el recinto
  const isCurrentlyPresent = lastEntryLog && (!lastExitLog || 
    new Date(lastEntryLog.timestamp) > new Date(lastExitLog.timestamp));
  
  return {
    isCurrentlyPresent,
    lastEntry: lastEntryLog || null,
    lastExit: lastExitLog || null
  };
};

// Función para obtener todos los registros de acceso de un usuario
export const getUserAccessLogs = async (userId, limit = 50) => {
  try {
    const userProfile = await getUserProfile(userId);
    if (!userProfile || !userProfile.macAddress) {
      return [];
    }
    
    const q = query(
      collection(db, 'access_logs'),
      where('device_mac', '==', userProfile.macAddress.toUpperCase()),
      orderBy('timestamp', 'desc'),
      limit(limit)
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error getting user access logs:', error);
    return [];
  }
};

// Función para obtener los registros de acceso filtrados por fecha
export const getAccessLogsByDate = async (date, userId = null) => {
  try {
    // Convertir la fecha a objeto Date y ajustar para obtener el inicio y final del día
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);
    
    // Preparar la query base
    let q;
    
    if (userId) {
      // Si se proporciona un userId, obtener sus registros específicos
      const userProfile = await getUserProfile(userId);
      if (!userProfile || !userProfile.macAddress) {
        return [];
      }
      
      q = query(
        collection(db, 'access_logs'),
        where('device_mac', '==', userProfile.macAddress.toUpperCase()),
        where('timestamp', '>=', startOfDay),
        where('timestamp', '<=', endOfDay),
        orderBy('timestamp', 'desc')
      );
    } else {
      // Si no hay userId, obtener todos los registros de ese día
      q = query(
        collection(db, 'access_logs'),
        where('timestamp', '>=', startOfDay),
        where('timestamp', '<=', endOfDay),
        orderBy('timestamp', 'desc')
      );
    }
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error getting access logs by date:', error);
    return [];
  }
};

export const getUserProfile = async (userId) => {
  try {
    const userDocRef = doc(db, 'userProfiles', userId);
    const userDoc = await getDoc(userDocRef);
    
    if (userDoc.exists()) {
      return userDoc.data();
    }
    return null;
  } catch (error) {
    console.error('Error getting user profile:', error);
    throw error;
  }
};

// Work Schedules
export const addWorkSchedule = async (scheduleData) => {
  return await addDoc(collection(db, 'workSchedules'), {
    ...scheduleData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

export const updateWorkSchedule = async (scheduleId, scheduleData) => {
  const docRef = doc(db, 'workSchedules', scheduleId);
  await updateDoc(docRef, {
    ...scheduleData,
    updatedAt: serverTimestamp(),
  });
};

export const deleteWorkSchedule = async (scheduleId) => {
  await deleteDoc(doc(db, 'workSchedules', scheduleId));
};

export const getSchedulesForUser = async (userId) => {
  const q = query(
    collection(db, 'workSchedules'), 
    where('userId', '==', userId),
    orderBy('startTime', 'asc')
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));
};

export const subscribeToSchedules = (userId, callback) => {
  const q = query(
    collection(db, 'workSchedules'), 
    where('userId', '==', userId),
    orderBy('startTime', 'asc')
  );
  return onSnapshot(q, (snapshot) => {
    const schedules = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    callback(schedules);
  });
};

// Add the missing getScheduleDetails function
export const getScheduleDetails = async (scheduleId) => {
  try {
    const scheduleDocRef = doc(db, 'workSchedules', scheduleId);
    const scheduleDoc = await getDoc(scheduleDocRef);
    
    if (scheduleDoc.exists()) {
      return { 
        id: scheduleDoc.id,
        ...scheduleDoc.data() 
      };
    }
    return null;
  } catch (error) {
    console.error('Error getting schedule details:', error);
    throw error;
  }
};

// Team Management
export const createTeam = async (teamData) => {
  try {
    console.log("Creating team with data:", JSON.stringify(teamData));
    
    // Fix: Ensure we're using simple data types for consistent Firestore storage
    const cleanTeamData = {
      name: teamData.name,
      description: teamData.description || '',
      // Ensure members is an array and contains valid strings
      members: Array.isArray(teamData.members) 
        ? teamData.members.filter(m => typeof m === 'string') 
        : [teamData.members].filter(Boolean),
      createdBy: teamData.createdBy,
      createdByName: teamData.createdByName || '',
      memberCount: teamData.memberCount || (Array.isArray(teamData.members) ? teamData.members.length : 1),
      // Use regular Date objects instead of serverTimestamp for more predictable behavior
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    console.log("Cleaned team data:", JSON.stringify(cleanTeamData));
    
    // DIRECT APPROACH: Create the team with a known ID for reliability
    const teamId = "team-" + Date.now();
    const teamRef = doc(db, 'teams', teamId);
    
    // Use setDoc instead of addDoc for reliability
    await setDoc(teamRef, cleanTeamData);
    console.log("Team created with fixed ID:", teamId);
    
    // Verify the team was created by retrieving it
    const verifyTeam = await getDoc(teamRef);
    if (!verifyTeam.exists()) {
      throw new Error("Team verification failed - not found after creation");
    }
    
    console.log("Team verified after creation");
    
    // Return the full team with ID for immediate use
    return {
      id: teamId,
      ...cleanTeamData
    };
  } catch (error) {
    console.error('Error creating team:', error);
    throw error;
  }
};

export const addUserToTeam = async (teamId, userId) => {
  try {
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (teamDoc.exists()) {
      const teamData = teamDoc.data();
      const members = Array.isArray(teamData.members) ? teamData.members : [];
      
      if (!members.includes(userId)) {
        await updateDoc(teamRef, {
          members: [...members, userId],
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    console.error("Error adding user to team:", error);
    throw error;
  }
};

// Direct team fetching function that bypasses queries
export const getTeamDirectly = async (teamId) => {
  try {
    console.log(`DIRECT FETCH: Getting team with ID ${teamId}`);
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (!teamDoc.exists()) {
      console.log(`Team ${teamId} not found directly`);
      return null;
    }
    
    const teamData = teamDoc.data();
    console.log(`Team ${teamId} retrieved directly:`, JSON.stringify(teamData));
    return {
      id: teamId,
      ...teamData
    };
  } catch (error) {
    console.error("Error getting team directly:", error);
    return null;
  }
};

// Completely rewritten to reliably fetch user teams
export const getUserTeams = async (userId) => {
  if (!userId) {
    console.error('getUserTeams llamado sin userId');
    return [];
  }
  
  try {
    console.log(`👉 Getting teams for user ${userId}...`);
    
    // Get all teams
    const teamsRef = collection(db, 'teams');
    const snapshot = await getDocs(teamsRef);
    
    if (snapshot.empty) {
      console.log("👉 No teams found in database");
      return [];
    }
    
    // Log all teams for debugging
    console.log(`👉 Found ${snapshot.docs.length} total teams in database`);
    
    // Filter for teams where the user is a member
    const userTeams = [];
    
    snapshot.docs.forEach(doc => {
      const data = doc.data();
      console.log(`👉 Evaluating team: ${doc.id} - ${data.name}`);
      
      // Check if this user is in the members array
      if (data.members && Array.isArray(data.members)) {
        console.log(`👉 Team has ${data.members.length} members: ${JSON.stringify(data.members)}`);
        
        if (data.members.includes(userId)) {
          console.log(`👉 ✅ User ${userId} IS a member of team ${doc.id}!`);
          userTeams.push({
            id: doc.id,
            ...data
          });
        } else {
          console.log(`👉 ❌ User is NOT a member of this team`);
        }
      } else {
        console.log(`👉 ❌ Team has no valid members array`);
      }
    });
    
    console.log(`👉 Final result: User ${userId} belongs to ${userTeams.length} teams`);
    return userTeams;
  } catch (error) {
    console.error("Error in getUserTeams:", error);
    return [];
  }
};

// Notifications
export const sendNotification = async (notification) => {
  return await addDoc(collection(db, 'notifications'), {
    ...notification,
    read: false,
    createdAt: serverTimestamp(),
  });
};

export const getUserNotifications = async (userId) => {
  const q = query(
    collection(db, 'notifications'), 
    where('recipientId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));
};

export const markNotificationAsRead = async (notificationId) => {
  const notificationRef = doc(db, 'notifications', notificationId);
  await updateDoc(notificationRef, {
    read: true,
  });
};

export const subscribeToNotifications = (userId, callback) => {
  const q = query(
    collection(db, 'notifications'), 
    where('recipientId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snapshot) => {
    const notifications = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    callback(notifications);
  });
};

// Chat Messages
export const sendMessage = async (messageData) => {
  // Crear una copia limpia de los datos y eliminar valores null/undefined
  const cleanMessageData = { ...messageData };
  
  // Si replyTo es null o undefined, eliminarlo en lugar de enviarlo
  if (cleanMessageData.replyTo === null || cleanMessageData.replyTo === undefined) {
    delete cleanMessageData.replyTo;
  }
  
  // Aplicar la misma lógica para otros campos opcionales
  if (cleanMessageData.attachments === null || cleanMessageData.attachments === undefined || 
      (Array.isArray(cleanMessageData.attachments) && cleanMessageData.attachments.length === 0)) {
    delete cleanMessageData.attachments;
  }
  
  return await addDoc(collection(db, 'messages'), {
    ...cleanMessageData,
    createdAt: serverTimestamp(),
  });
};

export const getConversationMessages = async (conversationId) => {
  const q = query(
    collection(db, 'messages'), 
    where('conversationId', '==', conversationId),
    orderBy('createdAt', 'asc')
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));
};

export const subscribeToMessages = (conversationId, callback) => {
  const q = query(
    collection(db, 'messages'), 
    where('conversationId', '==', conversationId),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    callback(messages);
  });
};

// Conversations
export const createConversation = async (conversationData) => {
  return await addDoc(collection(db, 'conversations'), {
    ...conversationData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

export const getUserConversations = async (userId) => {
  const q = query(
    collection(db, 'conversations'), 
    where('participants', 'array-contains', userId)
  );
  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));
};

export const subscribeToConversations = (userId, callback) => {
  const q = query(
    collection(db, 'conversations'), 
    where('participants', 'array-contains', userId)
  );
  return onSnapshot(q, (snapshot) => {
    const conversations = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    callback(conversations);
  });
};

// Friend/contact system functions
export const sendFriendRequest = async (senderId, recipientId) => {
  try {
    const friendRequestRef = doc(db, 'friendRequests', `${senderId}_${recipientId}`);
    
    await setDoc(friendRequestRef, {
      senderId,
      recipientId,
      status: 'pending',
      createdAt: serverTimestamp()
    });
    
    return true;
  } catch (error) {
    console.error('Error sending friend request:', error);
    throw error;
  }
};

// Define the acceptFriendRequest function as named export
export const acceptFriendRequest = async (requestId) => {
  try {
    console.log(`Accepting friend request with ID: ${requestId}`);
    // Get the request details
    const requestRef = doc(db, 'friendRequests', requestId);
    const requestSnap = await getDoc(requestRef);
    
    if (!requestSnap.exists()) {
      throw new Error('Friend request not found');
    }
    
    const request = requestSnap.data();
    const { senderId, recipientId } = request;
    console.log(`Processing request from ${senderId} to ${recipientId}`);
    
    // Create connections in both directions for easy querying
    const userFriendsRef1 = doc(db, 'userFriends', `${senderId}_${recipientId}`);
    const userFriendsRef2 = doc(db, 'userFriends', `${recipientId}_${senderId}`);
    
    const batch = writeBatch(db);
    
    // Create friend connection for both users
    batch.set(userFriendsRef1, {
      userId: senderId,
      friendId: recipientId,
      createdAt: serverTimestamp()
    });
    
    batch.set(userFriendsRef2, {
      userId: recipientId,
      friendId: senderId,
      createdAt: serverTimestamp()
    });
    
    // Update the request status
    batch.update(requestRef, { status: 'accepted' });
    
    await batch.commit();
    console.log(`Friend request ${requestId} accepted successfully`);
    return true;
  } catch (error) {
    console.error('Error accepting friend request:', error);
    throw error;
  }
};

export const declineFriendRequest = async (requestId) => {
  try {
    const requestRef = doc(db, 'friendRequests', requestId);
    await updateDoc(requestRef, { status: 'declined' });
    return true;
  } catch (error) {
    console.error('Error declining friend request:', error);
    throw error;
  }
};

export const getUserFriends = async (userId) => {
  try {
    const friendsQuery = query(
      collection(db, 'userFriends'),
      where('userId', '==', userId)
    );
    
    const snapshot = await getDocs(friendsQuery);
    const friendIds = snapshot.docs.map(doc => doc.data().friendId);
    
    // Get the user profiles for these friends
    const friendProfiles = [];
    for (const friendId of friendIds) {
      const profile = await getUserProfile(friendId);
      if (profile) {
        friendProfiles.push({
          id: friendId,
          ...profile
        });
      }
    }
    
    return friendProfiles;
  } catch (error) {
    console.error('Error getting user friends:', error);
    throw error;
  }
};

export const getPendingFriendRequests = async (userId) => {
  try {
    const requestsQuery = query(
      collection(db, 'friendRequests'),
      where('recipientId', '==', userId),
      where('status', '==', 'pending')
    );
    
    const snapshot = await getDocs(requestsQuery);
    const requests = [];
    
    for (const doc of snapshot.docs) {
      const request = doc.data();
      const senderProfile = await getUserProfile(request.senderId);
      
      requests.push({
        id: doc.id,
        ...request,
        sender: senderProfile
      });
    }
    
    return requests;
  } catch (error) {
    console.error('Error getting friend requests:', error);
    throw error;
  }
};

export const searchUsers = async (searchTerm, currentUserId) => {
  try {
    // Search by email or display name
    // Note: This is a simple implementation. In a production app,
    // you would implement server-side search or use a service like Algolia
    const usersQuery = query(
      collection(db, 'userProfiles'),
      orderBy('email'),
      startAt(searchTerm),
      endAt(searchTerm + '\uf8ff'),
      limit(20)
    );
    
    const snapshot = await getDocs(usersQuery);
    return snapshot.docs
      .map(doc => ({
        id: doc.id,
        ...doc.data()
      }))
      .filter(user => user.id !== currentUserId); // Exclude current user
  } catch (error) {
    console.error('Error searching users:', error);
    throw error;
  }
};

// Add team members function
export const addTeamMember = async (teamId, userId) => {
  try {
    const teamRef = doc(db, 'teams', teamId);
    const teamDoc = await getDoc(teamRef);
    
    if (!teamDoc.exists()) {
      throw new Error('Team not found');
    }
    
    const teamData = teamDoc.data();
    const members = teamData.members || [];
    
    // Check if user is already a member
    if (members.includes(userId)) {
      return { success: true, alreadyMember: true };
    }
    
    // Add the user to the team members
    await updateDoc(teamRef, {
      members: [...members, userId],
      memberCount: members.length + 1
    });
    
    return { success: true };
  } catch (error) {
    console.error('Error adding team member:', error);
    throw error;
  }
};

// Search for users by email or exact match - improved version
export const searchUsersByEmail = async (email) => {
  try {
    console.log("Searching for users by email:", email);
    const results = [];
    const searchTerm = email.trim().toLowerCase();
    
    // Try exact match first
    try {
      const exactMatchQuery = query(
        collection(db, 'userProfiles'),
        where('email', '==', searchTerm)
      );
      
      const exactMatchSnapshot = await getDocs(exactMatchQuery);
      
      exactMatchSnapshot.forEach(doc => {
        results.push({
          id: doc.id,
          ...doc.data()
        });
      });
      
      console.log(`Found ${results.length} exact matches`);
    } catch (error) {
      console.error("Error in exact match query:", error);
    }
    
    // If no results, try a different approach - get all users and filter client-side
    if (results.length === 0) {
      try {
        console.log("No exact matches found, trying client-side filtering");
        
        // Get a reasonable number of user profiles to search through
        const usersQuery = query(
          collection(db, 'userProfiles'),
          limit(100)
        );
        
        const snapshot = await getDocs(usersQuery);
        
        // Filter users client-side based on email containing the search term
        snapshot.forEach(doc => {
          const userData = doc.data();
          const email = (userData.email || '').toLowerCase();
          
          if (email.includes(searchTerm)) {
            results.push({
              id: doc.id,
              ...userData
            });
          }
        });
        
        console.log(`Found ${results.length} matches using client-side filtering`);
      } catch (error) {
        console.error("Error in client-side filtering:", error);
      }
    }
    
    return results;
  } catch (error) {
    console.error("Error searching users by email:", error);
    throw error;
  }
};

/**
 * Busca usuarios por dirección MAC del dispositivo
 * @param {string} macAddress - Dirección MAC a buscar
 * @returns {Promise<Array>} - Array de usuarios que coinciden con esa MAC
 */
export const searchUsersByMacAddress = async (macAddress) => {
  try {
    if (!macAddress) {
      console.error("No MAC address provided for search");
      return [];
    }
    
    console.log("Searching for users by MAC address:", macAddress);
    const results = [];
    
    // Normalizar MAC address
    const normalizedMac = macAddress.toUpperCase();
    
    // Método 1: Buscar directamente en la colección devices
    try {
      const deviceDoc = await getDoc(doc(db, 'devices', normalizedMac));
      
      if (deviceDoc.exists()) {
        const deviceData = deviceDoc.data();
        if (deviceData.userId) {
          const userProfile = await getUserProfile(deviceData.userId);
          if (userProfile) {
            results.push({
              id: deviceData.userId,
              ...userProfile,
              deviceName: deviceData.deviceName || 'Dispositivo desconocido'
            });
          }
        }
      }
      
      console.log(`Found ${results.length} users through devices collection`);
    } catch (error) {
      console.error("Error searching in devices collection:", error);
    }
    
    // Método 2: Buscar en userProfiles si no encontramos nada en devices
    if (results.length === 0) {
      try {
        const usersQuery = query(
          collection(db, 'userProfiles'),
          where('macAddress', '==', normalizedMac)
        );
        
        const snapshot = await getDocs(usersQuery);
        
        snapshot.forEach(doc => {
          results.push({
            id: doc.id,
            ...doc.data()
          });
        });
        
        console.log(`Found ${results.length} users through userProfiles collection`);
      } catch (error) {
        console.error("Error searching in userProfiles collection:", error);
      }
    }
    
    return results;
  } catch (error) {
    console.error("Error searching users by MAC address:", error);
    return [];
  }
};

// Función para verificar si ya existe una conversación entre usuarios específicos
export const getExistingConversation = async (participants) => {
  try {
    // Asegurarse de que los participantes estén ordenados para consistencia
    const sortedParticipants = [...participants].sort();
    
    console.log('Buscando conversación entre participantes:', JSON.stringify(sortedParticipants));
    
    // Buscar conversaciones no grupales con estos participantes exactos
    const conversationsRef = collection(db, 'conversations');
    const querySnapshot = await getDocs(conversationsRef);
    
    let existingConversation = null;
    
    // Como Firebase no permite consultas exactas en arrays, hacemos el filtrado manualmente
    querySnapshot.forEach(doc => {
      const convData = doc.data();
      
      // Verificar si es una conversación individual (no grupo)
      if (convData.isGroup === false) {
        // Verificar si tiene exactamente los mismos participantes
        const convParticipants = [...(convData.participants || [])].sort();
        
        // Comparar arrays
        const sameParticipants = 
          convParticipants.length === sortedParticipants.length && 
          convParticipants.every((id, index) => id === sortedParticipants[index]);
        
        if (sameParticipants) {
          existingConversation = {
            id: doc.id,
            ...convData
          };
        }
      }
    });
    
    return existingConversation;
  } catch (error) {
    console.error('Error al buscar conversación existente:', error);
    return null;
  }
};

// Work Groups Management
export const createWorkGroup = async (groupData) => {
  try {
    // Validar que el usuario creador tenga permisos de manager o admin
    if (!groupData.managerId) {
      throw new Error('Se requiere un manager para crear un grupo de trabajo');
    }
    
    const groupToSave = {
      name: groupData.name,
      description: groupData.description || '',
      managerId: groupData.managerId,
      members: groupData.members || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(collection(db, 'workGroups'), groupToSave);
    return {
      id: docRef.id,
      ...groupToSave
    };
  } catch (error) {
    console.error('Error creando grupo de trabajo:', error);
    throw error;
  }
};

export const getWorkGroup = async (groupId) => {
  try {
    const groupRef = doc(db, 'workGroups', groupId);
    const groupDoc = await getDoc(groupRef);
    
    if (groupDoc.exists()) {
      return {
        id: groupDoc.id,
        ...groupDoc.data()
      };
    }
    return null;
  } catch (error) {
    console.error('Error obteniendo grupo de trabajo:', error);
    throw error;
  }
};

export const getUserWorkGroups = async (userId) => {
  try {
    // Buscar grupos donde el usuario es miembro o manager
    const memberQuery = query(
      collection(db, 'workGroups'),
      where('members', 'array-contains', userId)
    );
    
    const managerQuery = query(
      collection(db, 'workGroups'),
      where('managerId', '==', userId)
    );
    
    const [memberSnapshot, managerSnapshot] = await Promise.all([
      getDocs(memberQuery),
      getDocs(managerQuery)
    ]);
    
    // Combinar resultados y eliminar duplicados
    const groups = [];
    const groupIds = new Set();
    
    // Agregar grupos donde es miembro
    memberSnapshot.forEach(doc => {
      if (!groupIds.has(doc.id)) {
        groupIds.add(doc.id);
        groups.push({
          id: doc.id,
          ...doc.data(),
          isManager: false
        });
      }
    });
    
    // Agregar grupos donde es manager
    managerSnapshot.forEach(doc => {
      if (!groupIds.has(doc.id)) {
        groupIds.add(doc.id);
        groups.push({
          id: doc.id,
          ...doc.data(),
          isManager: true
        });
      } else {
        // Si ya está en la lista como miembro, actualizar a manager
        const index = groups.findIndex(g => g.id === doc.id);
        if (index !== -1) {
          groups[index].isManager = true;
        }
      }
    });
    
    return groups;
  } catch (error) {
    console.error('Error obteniendo grupos del usuario:', error);
    throw error;
  }
};

export const addMemberToWorkGroup = async (groupId, userId) => {
  try {
    const groupRef = doc(db, 'workGroups', groupId);
    const groupDoc = await getDoc(groupRef);
    
    if (!groupDoc.exists()) {
      throw new Error('Grupo no encontrado');
    }
    
    const groupData = groupDoc.data();
    const members = groupData.members || [];
    
    // Verificar si el usuario ya es miembro
    if (!members.includes(userId)) {
      await updateDoc(groupRef, {
        members: [...members, userId],
        updatedAt: serverTimestamp()
      });
    }
    
    return true;
  } catch (error) {
    console.error('Error agregando miembro al grupo:', error);
    throw error;
  }
};

export const removeUserFromWorkGroup = async (groupId, userId) => {
  try {
    const groupRef = doc(db, 'workGroups', groupId);
    const groupDoc = await getDoc(groupRef);
    
    if (!groupDoc.exists()) {
      throw new Error('Grupo no encontrado');
    }
    
    const groupData = groupDoc.data();
    
    // No permitir eliminar al manager del grupo
    if (groupData.managerId === userId) {
      throw new Error('El manager no puede ser eliminado del grupo');
    }
    
    const members = groupData.members || [];
    const updatedMembers = members.filter(id => id !== userId);
    
    await updateDoc(groupRef, {
      members: updatedMembers,
      updatedAt: serverTimestamp()
    });
    
    return true;
  } catch (error) {
    console.error('Error eliminando usuario del grupo:', error);
    throw error;
  }
};

// Work Schedules (Calendarios laborales)
export const createWorkSchedule = async (scheduleData) => {
  try {
    // Verificar datos obligatorios
    if (!scheduleData.groupId) {
      throw new Error('Se requiere un grupo para crear un calendario');
    }
    
    if (!scheduleData.weekDays || !Array.isArray(scheduleData.weekDays)) {
      throw new Error('Se requieren los días de la semana en formato array');
    }
    
    if (!scheduleData.startTime || !scheduleData.endTime) {
      throw new Error('Se requieren horas de inicio y fin');
    }
    
    const scheduleToSave = {
      groupId: scheduleData.groupId,
      weekDays: scheduleData.weekDays,
      startTime: scheduleData.startTime,
      endTime: scheduleData.endTime,
      isRecurring: scheduleData.isRecurring !== false, // Por defecto true
      createdBy: scheduleData.createdBy,
      description: scheduleData.description || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    
    const docRef = await addDoc(collection(db, 'workSchedules'), scheduleToSave);
    return {
      id: docRef.id,
      ...scheduleToSave
    };
  } catch (error) {
    console.error('Error creando calendario laboral:', error);
    throw error;
  }
};

export const getWorkGroupSchedules = async (groupId) => {
  try {
    const q = query(
      collection(db, 'workSchedules'),
      where('groupId', '==', groupId),
      orderBy('createdAt', 'desc')
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error obteniendo calendarios del grupo:', error);
    throw error;
  }
};

export const deleteWorkGroupSchedule = async (scheduleId) => {
  try {
    await deleteDoc(doc(db, 'workSchedules', scheduleId));
    return true;
  } catch (error) {
    console.error('Error eliminando calendario:', error);
    throw error;
  }
};

export const getUserActiveSchedules = async (userId) => {
  try {
    // Primero obtener los grupos del usuario
    const userGroups = await getUserWorkGroups(userId);
    const groupIds = userGroups.map(group => group.id);
    
    if (groupIds.length === 0) {
      return [];
    }
    
    // Obtener calendarios para todos los grupos del usuario
    const schedules = [];
    
    // Debido a limitaciones de Firestore con "where-in" y el tamaño de arrays,
    // consultamos cada grupo individualmente
    for (const groupId of groupIds) {
      const q = query(
        collection(db, 'workSchedules'),
        where('groupId', '==', groupId)
      );
      
      const querySnapshot = await getDocs(q);
      querySnapshot.forEach(doc => {
        schedules.push({
          id: doc.id,
          ...doc.data(),
          groupId: groupId
        });
      });
    }
    
    // Obtener información de los grupos para enriquecer los datos
    const groupInfo = {};
    for (const group of userGroups) {
      groupInfo[group.id] = {
        name: group.name,
        description: group.description
      };
    }
    
    // Añadir información del grupo a cada calendario
    return schedules.map(schedule => ({
      ...schedule,
      groupName: groupInfo[schedule.groupId]?.name || 'Grupo desconocido',
      groupDescription: groupInfo[schedule.groupId]?.description || ''
    }));
  } catch (error) {
    console.error('Error obteniendo calendarios activos del usuario:', error);
    throw error;
  }
};

/**
 * Retrieve user's tab preferences from Firestore
 * @param {string} userId - User ID to get preferences for
 * @returns {Promise<Array|null>} The tab preferences array or null if not found
 */
export const getTabPreferences = async (userId) => {
  if (!userId) {
    console.error('getTabPreferences: userId is required');
    return null;
  }
  
  try {
    const userPrefsRef = doc(db, 'userPreferences', userId);
    const userPrefsDoc = await getDoc(userPrefsRef);
    
    if (userPrefsDoc.exists() && userPrefsDoc.data().tabs) {
      return userPrefsDoc.data().tabs;
    }
    
    return null;
  } catch (error) {
    console.error('Error retrieving tab preferences:', error);
    throw error;
  }
};

/**
 * Save user's tab preferences to Firestore
 * @param {string} userId - User ID to save preferences for
 * @param {Array} tabsData - Tabs preferences array to save
 * @returns {Promise<boolean>} Success status
 */
export const saveTabPreferences = async (userId, tabsData) => {
  if (!userId || !tabsData) {
    console.error('saveTabPreferences: userId and tabsData are required');
    return false;
  }
  
  try {
    const userPrefsRef = doc(db, 'userPreferences', userId);
    
    // Get existing preferences to merge if they exist
    const userPrefsDoc = await getDoc(userPrefsRef);
    
    if (userPrefsDoc.exists()) {
      // Update existing document with new tabs data
      await updateDoc(userPrefsRef, { 
        tabs: tabsData,
        updatedAt: serverTimestamp()
      });
    } else {
      // Create new preferences document
      await setDoc(userPrefsRef, {
        tabs: tabsData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    
    return true;
  } catch (error) {
    console.error('Error saving tab preferences:', error);
    throw error;
  }
};

// Functions for managing push notification tokens
/**
 * Save user's Expo push notification token to Firestore
 * @param {string} userId - User ID to save token for
 * @param {string} expoPushToken - Expo push notification token
 * @returns {Promise<boolean>} Success status
 */
export const saveUserPushToken = async (userId, expoPushToken) => {
  if (!userId || !expoPushToken) {
    console.error('saveUserPushToken: userId and expoPushToken are required');
    return false;
  }
  
  try {
    // Save token to the user's profile
    const userDocRef = doc(db, 'userProfiles', userId);
    
    // Check if user profile exists
    const userDoc = await getDoc(userDocRef);
    
    if (userDoc.exists()) {
      // Update existing document
      await updateDoc(userDocRef, {
        expoPushToken,
        pushTokenUpdatedAt: serverTimestamp()
      });
    } else {
      // Create new user profile if it doesn't exist
      await setDoc(userDocRef, {
        expoPushToken,
        createdAt: serverTimestamp(),
        pushTokenUpdatedAt: serverTimestamp(),
        role: 'employee'  // Default role
      }, { merge: true });
    }
    
    console.log(`Push token saved for user ${userId}: ${expoPushToken}`);
    return true;
  } catch (error) {
    console.error('Error saving push token:', error);
    return false;
  }
};

/**
 * Remove user's push notification token from Firestore
 * @param {string} userId - User ID to remove token for
 * @returns {Promise<boolean>} Success status
 */
export const removeUserPushToken = async (userId) => {
  if (!userId) {
    console.error('removeUserPushToken: userId is required');
    return false;
  }
  
  try {
    const userDocRef = doc(db, 'userProfiles', userId);
    
    // Check if user profile exists
    const userDoc = await getDoc(userDocRef);
    
    if (!userDoc.exists()) {
      // If user doesn't exist, nothing to remove
      console.log(`User ${userId} doesn't exist, no token to remove`);
      return true;
    }
    
    // Update existing document
    await updateDoc(userDocRef, {
      expoPushToken: null,
      pushTokenUpdatedAt: serverTimestamp()
    });
    
    console.log(`Push token removed for user ${userId}`);
    return true;
  } catch (error) {
    console.error('Error removing push token:', error);
    return false;
  }
};

/**
 * Get push notification token information for a specific user
 * @param {string} userId - User ID to get token for
 * @returns {Promise<Object|null>} Push token information or null if not found
 */
export const getUserPushTokenInfo = async (userId) => {
  if (!userId) {
    console.error('getUserPushTokenInfo: userId is required');
    return null;
  }
  
  try {
    // Check if user exists and has a token
    const userDocRef = doc(db, 'userProfiles', userId);
    const userDoc = await getDoc(userDocRef);
    
    if (!userDoc.exists()) {
      console.log(`User ${userId} doesn't exist in userProfiles collection`);
      return { exists: false, message: 'User profile not found', userId };
    }
    
    const userData = userDoc.data();
    
    return {
      exists: true,
      userId,
      displayName: userData.displayName || 'No display name',
      expoPushToken: userData.expoPushToken || null,
      hasToken: !!userData.expoPushToken,
      tokenLastUpdated: userData.pushTokenUpdatedAt || null
    };
  } catch (error) {
    console.error('Error getting push token info:', error);
    return { exists: false, error: error.message, userId };
  }
};

/**
 * Manually register a push notification token for a user
 * Useful for debugging and testing push notifications
 * @param {string} userId - User ID to register the token for
 * @param {string} token - Push notification token to register
 * @returns {Promise<Object>} Result of the operation
 */
export const manuallyRegisterPushToken = async (userId, token) => {
  if (!userId || !token) {
    console.error('manuallyRegisterPushToken: userId and token are required');
    return { success: false, error: 'User ID and token are required' };
  }
  
  try {
    // First check if the user profile exists
    const userDocRef = doc(db, 'userProfiles', userId);
    const userDoc = await getDoc(userDocRef);
    
    const tokenData = {
      expoPushToken: token,
      pushTokenUpdatedAt: serverTimestamp()
    };
    
    if (!userDoc.exists()) {
      // Create a basic user profile if it doesn't exist
      await setDoc(userDocRef, {
        ...tokenData,
        createdAt: serverTimestamp(),
        role: 'employee',  // Default role
        displayName: `User-${userId.slice(0, 6)}`,
        autoCreated: true
      }, { merge: true });
      
      console.log(`Created new user profile for ${userId} with push token`);
      return { 
        success: true, 
        message: 'Created new user profile with push token',
        newUser: true
      };
    } else {
      // Update existing user profile
      await updateDoc(userDocRef, tokenData);
      
      console.log(`Updated push token for existing user ${userId}`);
      return { 
        success: true, 
        message: 'Updated push token for existing user', 
        newUser: false
      };
    }
  } catch (error) {
    console.error('Error manually registering push token:', error);
    return { 
      success: false, 
      error: error.message || 'Unknown error occurred' 
    };
  }
};

// No final export statement needed - all functions are already exported with their declarations
// This fixes the issue where exports declared with "export const" were being overridden
// by a final named export statement

