// Firestore-backed storage. Replaces the local-file storage.js.
// One document per user in a "companion_users" collection — this is the
// real fix for the "resets on redeploy" problem. Reads/writes are per-user,
// not "load the whole database into memory," so this also scales properly
// once you have more than one user.

import admin from "firebase-admin";

let db = null;

function init() {
  if (admin.apps.length > 0) {
    db = admin.firestore();
    return;
  }

  // Service account JSON goes in the FIREBASE_SERVICE_ACCOUNT env var as a
  // single-line JSON string (see backend/.env.example and the README for
  // exactly how to generate and set this).
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT env var is not set. See README's Firebase setup section."
    );
  }

  const serviceAccount = JSON.parse(raw);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
  db = admin.firestore();
}

function defaultMemory() {
  return { coreFacts: [], casualFacts: [], history: [], builds: [] };
}

export async function getUserMemory(userId) {
  if (!db) init();
  const docRef = db.collection("companion_users").doc(userId);
  const snap = await docRef.get();
  if (!snap.exists) {
    return defaultMemory();
  }
  const data = snap.data();
  // migrate older shape if needed
  return {
    coreFacts: data.coreFacts || [],
    casualFacts: data.casualFacts || data.facts || [],
    history: data.history || [],
    builds: data.builds || [],
  };
}

export async function saveUserMemory(userId, memory) {
  if (!db) init();
  const docRef = db.collection("companion_users").doc(userId);
  await docRef.set(memory);
}
