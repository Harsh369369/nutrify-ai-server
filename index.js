import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { db, isMock } from './utils/firebase.js';

import authRoutes from './routes/auth.js';
import userRoutes from './routes/user.js';
import planRoutes from './routes/plan.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environmental variables
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/plan', planRoutes);

// Base route for sanity check
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'healthy', timestamp: new Date() });
});

// Serve frontend in production or simple welcome message
app.get('/', (req, res) => {
  res.send('Nutrify AI API is running.');
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  if (isMock) {
    console.log('Server started in reduced offline mock database mode.');
  } else {
    console.log('Server successfully connected to Cloud Firestore.');
  }
});
