import admin from 'firebase-admin';

let db = null;
let isMock = false;

const privateKey = process.env.FIREBASE_PRIVATE_KEY
  ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
  : undefined;

if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && privateKey) {
  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: privateKey
      })
    });
    db = admin.firestore();
    console.log('Successfully connected to Firebase Admin SDK.');
  } catch (error) {
    console.error('Failed to initialize Firebase Admin SDK:', error);
  }
}

if (!db) {
  console.log('Initializing Mock Firestore DB layer (Reduced DB mode)...');
  isMock = true;

  // Simple Mock Firestore adapter for offline development/fallback
  class MockDocumentRef {
    constructor(collectionName, docId) {
      this.collectionName = collectionName;
      this.docId = docId;
    }

    async get() {
      // In-memory retrieval mock placeholder
      return {
        exists: false,
        id: this.docId,
        data: () => null
      };
    }

    async set(data) {
      console.log(`[MockDB] SET /${this.collectionName}/${this.docId}:`, data);
      return { success: true };
    }

    async delete() {
      console.log(`[MockDB] DELETE /${this.collectionName}/${this.docId}`);
      return { success: true };
    }
  }

  class MockQuery {
    constructor(collectionName) {
      this.collectionName = collectionName;
    }

    where() { return this; }
    orderBy() { return this; }
    limit() { return this; }

    async get() {
      const docs = [];
      return {
        docs,
        get empty() {
          return docs.length === 0;
        }
      };
    }
  }

  class MockCollectionRef extends MockQuery {
    doc(id) {
      return new MockDocumentRef(this.collectionName, id || 'mock-generated-id');
    }

    async add(data) {
      const generatedId = 'mock-id-' + Math.random().toString(36).substr(2, 9);
      console.log(`[MockDB] ADD /${this.collectionName}/${generatedId}:`, data);
      return { id: generatedId, ...data };
    }
  }

  db = {
    collection: (name) => new MockCollectionRef(name)
  };
}

export { db, isMock };
