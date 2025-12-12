// This file contains the security rules you need to deploy to Firebase Console
// Go to Firebase Console > Firestore Database > Rules and paste these rules

/*
// Firestore Rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Allow authenticated users to read and write their own profile data
    match /userProfiles/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
      // Admins can read all user profiles
      allow read: if request.auth != null && 
                   get(/databases/$(database)/documents/userProfiles/$(request.auth.uid)).data.role == "admin";
    }
    
    // Rules for workSchedules collection
    match /workSchedules/{document=**} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && 
                    (get(/databases/$(database)/documents/userProfiles/$(request.auth.uid)).data.role == "admin" ||
                     get(/databases/$(database)/documents/userProfiles/$(request.auth.uid)).data.role == "manager");
    }
    
    // Rules for teams collection
    match /teams/{document=**} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && 
                    get(/databases/$(database)/documents/userProfiles/$(request.auth.uid)).data.role == "admin";
    }
    
    // Rules for notifications and messages
    match /notifications/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    match /messages/{document=**} {
      allow read, write: if request.auth != null;
    }
    
    match /conversations/{conversationId} {
      allow read, write: if request.auth != null && 
                         request.auth.uid in resource.data.participants;
    }
    
    // Reglas para solicitudes de amistad
    match /friendRequests/{requestId} {
      allow read: if request.auth != null && 
                 (request.auth.uid == resource.data.senderId || 
                  request.auth.uid == resource.data.recipientId);
      allow create: if request.auth != null && 
                   request.auth.uid == request.resource.data.senderId;
      allow update, delete: if request.auth != null && 
                           (request.auth.uid == resource.data.senderId || 
                            request.auth.uid == resource.data.recipientId);
    }
    
    // Reglas para amigos
    match /userFriends/{friendConnectionId} {
      allow read: if request.auth != null && 
                 (request.auth.uid == resource.data.userId || 
                  request.auth.uid == resource.data.friendId);
      allow create, update: if request.auth != null && 
                          (request.auth.uid == request.resource.data.userId || 
                           request.auth.uid == request.resource.data.friendId);
    }
  }
}
*/
