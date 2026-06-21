import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db } from '../utils/firebase.js';

const router = express.Router();

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body;

    if (!name || !email || !password || !confirmPassword) {
      return res.status(400).json({ message: 'All fields are required' });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const usersRef = db.collection('users');
    const existingUserSnapshot = await usersRef.where('email', '==', email).limit(1).get();
    if (!existingUserSnapshot.empty) {
      return res.status(400).json({ message: 'Email is already registered' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newUserDoc = await usersRef.add({
      name,
      email,
      passwordHash,
      createdAt: new Date().toISOString()
    });

    const token = jwt.sign(
      { id: newUserDoc.id, email },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '30d' }
    );

    res.status(201).json({
      token,
      user: {
        id: newUserDoc.id,
        name,
        email
      },
      hasProfile: false
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ message: 'Server error during signup' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const usersRef = db.collection('users');
    const userSnapshot = await usersRef.where('email', '==', email).limit(1).get();
    if (userSnapshot.empty) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const userDoc = userSnapshot.docs[0];
    const user = userDoc.data();
    const userId = userDoc.id;

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: userId, email: user.email },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '30d' }
    );

    const profileDoc = await db.collection('profiles').doc(userId).get();

    res.status(200).json({
      token,
      user: {
        id: userId,
        name: user.name,
        email: user.email
      },
      hasProfile: profileDoc.exists
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login' });
  }
});

// POST /api/auth/google
router.post('/google', async (req, res) => {
  try {
    const { idToken, email: mockEmail, name: mockName } = req.body;

    let email = mockEmail;
    let name = mockName;

    if (idToken) {
      // Call Google Tokeninfo API to verify the token
      const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`);
      if (!verifyRes.ok) {
        const errTxt = await verifyRes.text();
        console.error('Google tokeninfo verification failed:', errTxt);
        return res.status(400).json({ message: 'Google authentication failed: Invalid ID Token' });
      }
      const payload = await verifyRes.json();
      email = payload.email;
      name = payload.name || payload.given_name || 'Google User';
    }

    if (!email) {
      return res.status(400).json({ message: 'Google authentication failed: Email is missing' });
    }

    const usersRef = db.collection('users');
    const userSnapshot = await usersRef.where('email', '==', email).limit(1).get();

    let userId;
    let userName = name;

    if (userSnapshot.empty) {
      // Auto-register google user
      const newUserDoc = await usersRef.add({
        name: name || 'Google User',
        email,
        passwordHash: 'google-oauth-mock-hash',
        createdAt: new Date().toISOString()
      });
      userId = newUserDoc.id;
      userName = name || 'Google User';
    } else {
      const userDoc = userSnapshot.docs[0];
      userId = userDoc.id;
      userName = userDoc.data().name;
    }

    const token = jwt.sign(
      { id: userId, email },
      process.env.JWT_SECRET || 'fallback_secret',
      { expiresIn: '30d' }
    );

    const profileDoc = await db.collection('profiles').doc(userId).get();

    res.status(200).json({
      token,
      user: {
        id: userId,
        name: userName,
        email
      },
      hasProfile: profileDoc.exists
    });
  } catch (error) {
    console.error('Google auth error:', error);
    res.status(500).json({ message: 'Server error during Google auth' });
  }
});

export default router;
