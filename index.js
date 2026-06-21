import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import http from 'http';
import https from 'https';
import { fileURLToPath } from 'url';

// Polyfill global fetch if not present (Node < 18) to support external API requests
if (typeof globalThis.fetch !== 'function') {
  globalThis.fetch = function (url, options = {}) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const parsedUrl = new URL(url);
      
      const bodyData = options.body 
        ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body))
        : null;

      const reqOptions = {
        method: options.method || 'GET',
        headers: { ...(options.headers || {}) },
      };

      if (bodyData) {
        reqOptions.headers['Content-Length'] = Buffer.byteLength(bodyData);
        if (!reqOptions.headers['Content-Type']) {
          reqOptions.headers['Content-Type'] = 'application/json';
        }
      }
      
      const req = client.request(parsedUrl, reqOptions, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            statusText: res.statusMessage,
            headers: {
              get: (name) => res.headers[name.toLowerCase()]
            },
            json: async () => JSON.parse(data),
            text: async () => data
          });
        });
      });
      
      req.on('error', reject);
      
      if (bodyData) {
        req.write(bodyData);
      }
      req.end();
    });
  };
}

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
