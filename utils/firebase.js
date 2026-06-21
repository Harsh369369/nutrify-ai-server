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

  // Simple in-memory database store
  const memoryDb = {};

  const getCollectionStore = (collectionName) => {
    if (!memoryDb[collectionName]) {
      memoryDb[collectionName] = {};
    }
    return memoryDb[collectionName];
  };

  // Simple Mock Firestore adapter for offline development/fallback
  class MockDocumentRef {
    constructor(collectionName, docId) {
      this.collectionName = collectionName;
      this.docId = docId;
    }

    async get() {
      const store = getCollectionStore(this.collectionName);
      const exists = this.docId in store;
      const docData = store[this.docId] || null;
      return {
        exists,
        id: this.docId,
        data: () => (docData ? { ...docData } : null)
      };
    }

    async set(data) {
      console.log(`[MockDB] SET /${this.collectionName}/${this.docId}:`, data);
      const store = getCollectionStore(this.collectionName);
      store[this.docId] = { ...data };
      return { success: true };
    }

    async delete() {
      console.log(`[MockDB] DELETE /${this.collectionName}/${this.docId}`);
      const store = getCollectionStore(this.collectionName);
      delete store[this.docId];
      return { success: true };
    }
  }

  class MockQuery {
    constructor(collectionName) {
      this.collectionName = collectionName;
      this.filters = [];
      this.limitCount = null;
      this.sortField = null;
      this.sortDirection = 'asc';
    }

    where(field, op, value) {
      this.filters.push({ field, op, value });
      return this;
    }

    orderBy(field, direction = 'asc') {
      this.sortField = field;
      this.sortDirection = direction;
      return this;
    }

    limit(n) {
      this.limitCount = n;
      return this;
    }

    async get() {
      const store = getCollectionStore(this.collectionName);
      let results = Object.keys(store).map((id) => ({
        id,
        data: store[id]
      }));

      // Apply filters
      for (const filter of this.filters) {
        results = results.filter((item) => {
          const val = item.data[filter.field];
          if (filter.op === '==') return val === filter.value;
          if (filter.op === '!=') return val !== filter.value;
          if (filter.op === '>') return val > filter.value;
          if (filter.op === '<') return val < filter.value;
          if (filter.op === '>=') return val >= filter.value;
          if (filter.op === '<=') return val <= filter.value;
          return true;
        });
      }

      // Apply sorting
      if (this.sortField) {
        results.sort((a, b) => {
          const valA = a.data[this.sortField];
          const valB = b.data[this.sortField];
          if (valA < valB) return this.sortDirection === 'asc' ? -1 : 1;
          if (valA > valB) return this.sortDirection === 'asc' ? 1 : -1;
          return 0;
        });
      }

      // Apply limit
      if (this.limitCount !== null) {
        results = results.slice(0, this.limitCount);
      }

      const docs = results.map((item) => ({
        id: item.id,
        data: () => ({ ...item.data })
      }));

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
      const generatedId = id || 'mock-id-' + Math.random().toString(36).substr(2, 9);
      return new MockDocumentRef(this.collectionName, generatedId);
    }

    async add(data) {
      const generatedId = 'mock-id-' + Math.random().toString(36).substr(2, 9);
      console.log(`[MockDB] ADD /${this.collectionName}/${generatedId}:`, data);
      const store = getCollectionStore(this.collectionName);
      store[generatedId] = { ...data };
      return { id: generatedId };
    }
  }

  db = {
    collection: (name) => new MockCollectionRef(name)
  };
}

export { db, isMock };
