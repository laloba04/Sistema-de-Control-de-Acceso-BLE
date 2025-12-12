/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

// Load environment variables
import './config/env';

import * as logger from "firebase-functions/logger";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { getFirestore } from "firebase-admin/firestore";
import { initializeApp, cert } from "firebase-admin/app";
import { Expo } from "expo-server-sdk";
import * as fs from "fs";
import * as path from "path";

// Initialize Firebase Admin SDK with credentials
// In production, use environment variables or secret manager
const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "../service-account.json";
const databaseURL = process.env.FIREBASE_DATABASE_URL || "https://reactaccess-b345d-default-rtdb.europe-west1.firebasedatabase.app";

try {
  // Check if the file exists
  if (!fs.existsSync(path.resolve(__dirname, serviceAccountPath))) {
    logger.error(`Service account file not found at: ${serviceAccountPath}`);
    // Fall back to application default credentials in production
    initializeApp();
    logger.info("Firebase Admin SDK initialized with application default credentials");
  } else {
    // Initialize with the service account file
    initializeApp({
      credential: cert(require(serviceAccountPath)),
      databaseURL: databaseURL
    });
    logger.info("Firebase Admin SDK initialized with service account file");
  }
} catch (error) {
  logger.error("Error initializing Firebase Admin SDK:", error);
  // Fall back to application default credentials
  initializeApp();
  logger.info("Firebase Admin SDK initialized with application default credentials after error");
};
const db = getFirestore();
const expo = new Expo();

export const onNewMessage = onDocumentCreated(
  "messages/{messageId}",
  async (event) => {
    const message = event.data?.data();

    if (!message) {
      logger.error("No message data found");
      return;
    }

    try {
      if (!message.conversationId) {
        logger.error("No conversationId found in message data");
        return;
      }

      const conversationRef = db.collection("conversations")
        .doc(message.conversationId);
      const conversationSnap = await conversationRef.get();

      if (!conversationSnap.exists) {
        logger.error(`Conversation ${message.conversationId} not found`);
        return;
      }

      const conversation = conversationSnap.data();

      if (!conversation || !conversation.participants) {
        logger.error("No participants found in conversation");
        return;
      }
      const recipientIds = conversation.participants.filter((
        participantId: string) => {
        return participantId !== message.senderId;
      });

      if (recipientIds.length === 0) {
        logger.info("No recipients to notify");
        return;
      }

      const senderRef = db.collection("userProfiles").doc(message.senderId);
      const senderSnap = await senderRef.get();
      const sender = senderSnap.data();

      // Get sender name for notification
      const firstName = sender?.firstName || "";
      const lastName = sender?.lastName || "";
      const senderName = sender?.displayName ||
                       `${firstName} ${lastName}`.trim() ||
                       "Someone";

      const pushMessages = [];
      logger.info(`Fetching push tokens for ${recipientIds.length} recipients`);

      for (const recipientId of recipientIds) {
        logger.info(`Checking push token for recipient: ${recipientId}`);
        const userProfileRef = db.collection("userProfiles").doc(recipientId);
        const userProfileSnap = await userProfileRef.get();
        const userProfile = userProfileSnap.data();

        const expoPushToken = userProfile?.expoPushToken;

        if (!expoPushToken) {
          logger.info(`No push token found for user ${recipientId}`);
          continue;
        }

        logger.info(`Found token for user ${recipientId}: ${expoPushToken}`);

        if (Expo.isExpoPushToken(expoPushToken)) {
          // Create message
          logger.info(
            `Creating push message for user ${recipientId} with token ${expoPushToken}`
          );
          pushMessages.push({
            to: expoPushToken,
            sound: "default",
            title: `New message from ${senderName}`,
            body: message.text ? message.text : "Sent an attachment",
            data: {
              conversationId: message.conversationId,
              messageId: event.params.messageId,
              type: "chat_message",
            },
          });
        } else {
          logger.warn(
            `Invalid push token format for user ${recipientId}: ${expoPushToken}`
          );
        }
      } // Send notifications if we have any
      if (pushMessages.length > 0) {
        logger.info(`Preparing to send ${pushMessages.length} push notifications`);
        const chunks = expo.chunkPushNotifications(pushMessages);
        logger.info(
          `Push messages chunked into ${chunks.length} chunks`
        );

        for (const chunk of chunks) {
          try {
            logger.info(
              `Sending push notification chunk with ${chunk.length} messages`
            );
            const receipts = await expo.sendPushNotificationsAsync(chunk);
            logger.info("Push notification sent", { receipts });

            // Check receipts for errors
            receipts.forEach((receipt, index) => {
              if (receipt.status === "error") {
                logger.error(`Error in receipt ${index}:`, {
                  error: receipt.message,
                  details: receipt.details,
                });
              }
            });
          } catch (error) {
            logger.error("Error sending push notification", { error });
          }
        }
      } else {
        logger.info("No push messages to send - all recipients may be missing tokens");
      }
    } catch (error) {
      logger.error("Error processing message for notifications", { error });
    }
  });
