import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { db } from '../utils/firebase.js';
import { calculateMacros } from '../utils/calculator.js';

const router = express.Router();

// GET /api/user/me
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const userDoc = await db.collection('users').doc(req.user.id).get();
    if (!userDoc.exists) {
      return res.status(404).json({ message: 'User not found' });
    }

    const userData = userDoc.data();
    delete userData.passwordHash;
    const user = {
      id: userDoc.id,
      ...userData
    };

    const profileDoc = await db.collection('profiles').doc(req.user.id).get();
    let profile = null;
    let macros = null;

    if (profileDoc.exists) {
      profile = {
        id: profileDoc.id,
        ...profileDoc.data()
      };
      macros = calculateMacros(profile);
    }

    res.status(200).json({
      user,
      profile,
      macros
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Server error retrieving profile' });
  }
});

// POST /api/user/profile
router.post('/profile', authMiddleware, async (req, res) => {
  try {
    const { age, weight, height, gender, goal, activity, dietType, cuisine, conditions } = req.body;

    if (!age || !weight || !height || !gender || !goal || !activity || !dietType || !cuisine) {
      return res.status(400).json({ message: 'Missing required profile fields' });
    }

    const profileDoc = await db.collection('profiles').doc(req.user.id).get();
    if (profileDoc.exists) {
      return res.status(400).json({ message: 'Profile already exists. Use PUT to update.' });
    }

    const profileData = {
      userId: req.user.id,
      age: Number(age),
      weight: Number(weight),
      height: Number(height),
      gender,
      goal,
      activity,
      dietType,
      cuisine,
      conditions: conditions || '',
      createdAt: new Date().toISOString()
    };

    await db.collection('profiles').doc(req.user.id).set(profileData);
    const profile = { id: req.user.id, ...profileData };
    const macros = calculateMacros(profile);

    res.status(201).json({
      message: 'Profile created successfully',
      profile,
      macros
    });
  } catch (error) {
    console.error('Create profile error:', error);
    res.status(500).json({ message: 'Server error creating profile' });
  }
});

// PUT /api/user/profile
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { age, weight, height, gender, goal, activity, dietType, cuisine, conditions } = req.body;

    const profileRef = db.collection('profiles').doc(req.user.id);
    const profileDoc = await profileRef.get();
    if (!profileDoc.exists) {
      return res.status(404).json({ message: 'Profile not found. Use POST to create.' });
    }

    const currentProfileData = profileDoc.data();
    const updatedProfileData = { ...currentProfileData };

    if (age !== undefined) updatedProfileData.age = Number(age);
    if (weight !== undefined) updatedProfileData.weight = Number(weight);
    if (height !== undefined) updatedProfileData.height = Number(height);
    if (gender !== undefined) updatedProfileData.gender = gender;
    if (goal !== undefined) updatedProfileData.goal = goal;
    if (activity !== undefined) updatedProfileData.activity = activity;
    if (dietType !== undefined) updatedProfileData.dietType = dietType;
    if (cuisine !== undefined) updatedProfileData.cuisine = cuisine;
    if (conditions !== undefined) updatedProfileData.conditions = conditions;

    await profileRef.set(updatedProfileData);
    const profile = { id: req.user.id, ...updatedProfileData };
    const macros = calculateMacros(profile);

    res.status(200).json({
      message: 'Profile updated successfully',
      profile,
      macros
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Server error updating profile' });
  }
});

export default router;
