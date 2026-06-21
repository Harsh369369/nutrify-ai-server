import express from 'express';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { db } from '../utils/firebase.js';
import { calculateMacros } from '../utils/calculator.js';

const router = express.Router();

// Helper mock generator in case Gemini is offline, key is invalid, or missing
function generateMockPlan(profile, macros) {
  const isIndian = profile.cuisine === 'indian';
  const isVegan = profile.dietType === 'vegan';
  const isVeg = profile.dietType === 'vegetarian' || isVegan;
  const isNonVeg = profile.dietType === 'non-vegetarian';
  const isEggetarian = profile.dietType === 'eggetarian';

  let meals = [];
  
  if (isIndian) {
    meals = [
      {
        name: "Early morning",
        items: ["Warm lemon water with 1 tsp honey", "5 soaked almonds"],
        calories: 50,
        reason: "Helps kickstart metabolism and provides healthy fats to begin the day."
      },
      {
        name: "Breakfast",
        items: isVeg 
          ? ["2 Paneer Stuffed Oats Chillas", "1/2 cup Mint Chutney", "1 cup unsweetened green tea"]
          : isEggetarian
            ? ["2 boiled eggs", "2 slices of whole wheat toast", "1 cup black coffee"]
            : ["3 egg white omelette with spinach & mushrooms", "2 slices whole wheat toast"],
        calories: 350,
        reason: "Rich in protein and complex carbohydrates to sustain energy throughout the morning."
      },
      {
        name: "Mid-morning snack",
        items: isVegan 
          ? ["1 cup mixed seasonal fruits (papaya/apple)", "1 tbsp pumpkin seeds"]
          : ["1 cup low-fat Greek yogurt with berries", "1 tbsp chia seeds"],
        calories: 150,
        reason: "Fiber-rich snack that prevents hunger spikes and supports gut health."
      },
      {
        name: "Lunch",
        items: isVeg
          ? ["1 cup brown rice or 2 multigrain rotis", "1 cup Dal Tadka", "150g grilled paneer/tofu with mixed stir-fry vegetables", "1 cup cucumber-tomato salad"]
          : ["1 cup brown rice or 2 multigrain rotis", "150g grilled chicken breast or fish curry", "1 cup mixed vegetable sabzi", "1 cup cucumber salad"],
        calories: 500,
        reason: "A balanced macronutrient meal providing complete protein for muscle maintenance and low-GI carbs."
      },
      {
        name: "Evening snack",
        items: ["1 cup roasted makhana (foxnuts)", "1 cup green tea or black coffee"],
        calories: 100,
        reason: "Low-calorie crunchy snack that is high in antioxidants and light on digestion."
      },
      {
        name: "Dinner",
        items: isVeg
          ? ["1 cup paneer/tofu tikka with bell peppers", "1 cup mixed vegetable soup", "1 small bowl of quinoa salad"]
          : ["150g baked salmon/chicken with herbs", "1 cup roasted broccoli and asparagus", "1/2 cup mashed sweet potato"],
        calories: 450,
        reason: "Low-carb, high-protein evening meal that aids muscle recovery and prevents overnight fat storage."
      }
    ];
  } else {
    meals = [
      {
        name: "Early morning",
        items: ["1 glass of water with 1 tbsp Apple Cider Vinegar", "1 cup green tea"],
        calories: 30,
        reason: "Improves insulin sensitivity and digestion for the day ahead."
      },
      {
        name: "Breakfast",
        items: isVeg
          ? ["Avocado toast: 2 slices rye bread with 1/2 mashed avocado and cherry tomatoes", "1 cup soy milk"]
          : ["Scrambled eggs (3 whites, 1 whole) on 2 slices sourdough toast", "1 cup black coffee"],
        calories: 380,
        reason: "Excellent blend of healthy fats, dietary fiber, and protein for sustained satiety."
      },
      {
        name: "Mid-morning snack",
        items: ["1 medium apple with 1 tbsp peanut butter"],
        calories: 160,
        reason: "Healthy fats from peanut butter combined with slow-release carbs from the apple."
      },
      {
        name: "Lunch",
        items: isVeg
          ? ["Large quinoa bowl with roasted chickpeas, cucumber, cherry tomatoes, olives, and feta cheese", "Lemon vinaigrette dressing"]
          : ["Grilled chicken breast salad with romaine lettuce, cherry tomatoes, walnuts, olive oil dressing, and a small sourdough bread roll"],
        calories: 480,
        reason: "Loaded with micronutrients, fiber, and lean protein to support fat loss and muscle goals."
      },
      {
        name: "Evening snack",
        items: ["1 handful of mixed nuts (walnuts, almonds) and a celery stalk"],
        calories: 120,
        reason: "Highly nutrient-dense snack providing essential fatty acids and minerals."
      },
      {
        name: "Dinner",
        items: isVeg
          ? ["Grilled tofu steak with garlic and herbs", "1 cup steamed cauliflower rice", "A side of sauteed green beans and spinach"]
          : ["Pan-seared cod or chicken breast", "1 cup roasted Brussels sprouts", "1/2 cup cooked quinoa"],
        calories: 400,
        reason: "Light, protein-centric dinner designed to support evening fat burning and muscle recovery."
      }
    ];
  }

  // Adjust calories in mock to approximate targeted calories
  const sumMockCalories = meals.reduce((acc, m) => acc + m.calories, 0);
  const scale = macros.calories / sumMockCalories;
  meals.forEach(m => {
    m.calories = Math.round(m.calories * scale);
  });

  const goalName = profile.goal.replace('_', ' ');
  const tips = [
    `Drink at least 3-4 liters of water throughout the day to stay hydrated and support ${goalName}.`,
    `Focus on getting at least 7-8 hours of quality sleep as it is vital for muscle repair and fat metabolism.`,
    `Ensure your portion sizes align with your macro targets, using a kitchen scale for accuracy where possible.`
  ];

  return JSON.stringify({ meals, tips });
}

// POST /api/plan/generate
router.post('/generate', authMiddleware, async (req, res) => {
  try {
    const profileDoc = await db.collection('profiles').doc(req.user.id).get();
    if (!profileDoc.exists) {
      return res.status(404).json({ message: 'Profile not found. Please complete setup first.' });
    }

    const profile = profileDoc.data();
    const macros = calculateMacros(profile);

    const apiKey = process.env.GEMINI_API_KEY;
    let planText = '';

    if (!apiKey || apiKey === 'your_gemini_key' || apiKey.trim() === '') {
      console.log('No Gemini API key found. Falling back to local generation...');
      planText = generateMockPlan(profile, macros);
    } else {
      try {
        const promptText = `
You are a certified nutritionist. Generate a practical 1-day meal plan for:
Age: ${profile.age}, Weight: ${profile.weight}kg, Height: ${profile.height}cm, Gender: ${profile.gender}
Goal: ${profile.goal.replace('_', ' ')}, Activity: ${profile.activity.replace('_', ' ')}
Diet: ${profile.dietType}, Cuisine: ${profile.cuisine}
Targets: ${macros.calories} kcal | Protein: ${macros.protein}g | Carbs: ${macros.carbs}g | Fat: ${macros.fat}g
Health conditions: ${profile.conditions || 'None'}

Include these meals: Early morning, Breakfast, Mid-morning snack, Lunch, Evening snack, Dinner.
For each meal: food items with quantity, approximate calories, and a short reason it fits their goal.
End with 3 practical tips for their goal.
Keep it concise and realistic. Use ${profile.cuisine} food primarily.

Return ONLY a valid JSON object matching this schema. Do not output any preamble, postamble, or markdown code block backticks (like \`\`\`json). Just the raw JSON object:
{
  "meals": [
    {
      "name": "Early morning" | "Breakfast" | "Mid-morning snack" | "Lunch" | "Evening snack" | "Dinner",
      "items": ["Food item with quantity"],
      "calories": 150,
      "reason": "Short explanation matching their goal"
    }
  ],
  "tips": [
    "Practical tip 1",
    "Practical tip 2",
    "Practical tip 3"
  ]
}
`;

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: promptText }]
              }
            ],
            generationConfig: {
              responseMimeType: "application/json"
            }
          })
        });

        if (!response.ok) {
          const errText = await response.text();
          console.error(`Gemini /generate error response: ${errText}`);
          throw new Error(`Gemini HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        let rawResponseText = data.candidates[0].content.parts[0].text.trim();

        // Clean up markdown block wrapping if present
        if (rawResponseText.startsWith('```')) {
          rawResponseText = rawResponseText.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
        }

        // Validate JSON parsing
        JSON.parse(rawResponseText);
        planText = rawResponseText;

      } catch (apiError) {
        console.error('Gemini API error, using mock fallback:', apiError);
        planText = generateMockPlan(profile, macros);
      }
    }

    const planData = {
      userId: req.user.id,
      planText,
      calories: macros.calories,
      protein: macros.protein,
      carbs: macros.carbs,
      fat: macros.fat,
      createdAt: new Date().toISOString()
    };

    const newPlanRef = await db.collection('plans').add(planData);
    const plan = { id: newPlanRef.id, ...planData };

    res.status(201).json({
      message: 'Meal plan generated successfully',
      plan
    });

  } catch (error) {
    console.error('Plan generation error:', error);
    res.status(500).json({ message: 'Server error during plan generation' });
  }
});

// POST /api/plan/generate-guest (Public)
router.post('/generate-guest', async (req, res) => {
  try {
    const profile = req.body;
    if (!profile.age || !profile.weight || !profile.height || !profile.gender || !profile.goal || !profile.activity || !profile.dietType || !profile.cuisine) {
      return res.status(400).json({ message: 'Missing required stats for diet plan generation' });
    }

    const macros = calculateMacros(profile);

    const apiKey = process.env.GEMINI_API_KEY;
    let planText = '';

    if (!apiKey || apiKey === 'your_gemini_key' || apiKey.trim() === '') {
      console.log('No Gemini API key. Guest falling back to local generation...');
      planText = generateMockPlan(profile, macros);
    } else {
      try {
        const promptText = `
You are a certified nutritionist. Generate a practical 1-day meal plan for:
Age: ${profile.age}, Weight: ${profile.weight}kg, Height: ${profile.height}cm, Gender: ${profile.gender}
Goal: ${profile.goal.replace('_', ' ')}, Activity: ${profile.activity.replace('_', ' ')}
Diet: ${profile.dietType}, Cuisine: ${profile.cuisine}
Targets: ${macros.calories} kcal | Protein: ${macros.protein}g | Carbs: ${macros.carbs}g | Fat: ${macros.fat}g
Health conditions: ${profile.conditions || 'None'}

Include these meals: Early morning, Breakfast, Mid-morning snack, Lunch, Evening snack, Dinner.
For each meal: food items with quantity, approximate calories, and a short reason it fits their goal.
End with 3 practical tips for their goal.
Keep it concise and realistic. Use ${profile.cuisine} food primarily.

Return ONLY a valid JSON object matching this schema. Do not output any preamble, postamble, or markdown code block backticks (like \`\`\`json). Just the raw JSON object:
{
  "meals": [
    {
      "name": "Early morning" | "Breakfast" | "Mid-morning snack" | "Lunch" | "Evening snack" | "Dinner",
      "items": ["Food item with quantity"],
      "calories": 150,
      "reason": "Short explanation matching their goal"
    }
  ],
  "tips": [
    "Practical tip 1",
    "Practical tip 2",
    "Practical tip 3"
  ]
}
`;

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: promptText }]
              }
            ],
            generationConfig: {
              responseMimeType: "application/json"
            }
          })
        });

        if (!response.ok) {
          const errText = await response.text();
          console.error(`Gemini /generate-guest error response: ${errText}`);
          throw new Error(`Gemini HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        let rawResponseText = data.candidates[0].content.parts[0].text.trim();

        if (rawResponseText.startsWith('```')) {
          rawResponseText = rawResponseText.replace(/^```(json)?\n/, '').replace(/\n```$/, '');
        }

        // Validate JSON parsing
        JSON.parse(rawResponseText);
        planText = rawResponseText;

      } catch (apiError) {
        console.error('Gemini API error in guest generation, using fallback:', apiError);
        planText = generateMockPlan(profile, macros);
      }
    }

    res.status(200).json({
      message: 'Guest meal plan generated successfully',
      plan: {
        planText,
        calories: macros.calories,
        protein: macros.protein,
        carbs: macros.carbs,
        fat: macros.fat,
        isGuest: true
      }
    });

  } catch (error) {
    console.error('Guest plan generation error:', error);
    res.status(500).json({ message: 'Server error during guest plan generation' });
  }
});

// POST /api/plan/save (Protected)
// Saves an externally generated plan (e.g. from guest mode) to the database
router.post('/save', authMiddleware, async (req, res) => {
  try {
    const { planText, calories, protein, carbs, fat } = req.body;
    if (!planText || !calories || !protein || !carbs || !fat) {
      return res.status(400).json({ message: 'Missing plan text or nutritional targets' });
    }

    const planData = {
      userId: req.user.id,
      planText,
      calories,
      protein,
      carbs,
      fat,
      createdAt: new Date().toISOString()
    };

    const newPlanRef = await db.collection('plans').add(planData);
    const plan = { id: newPlanRef.id, ...planData };

    res.status(201).json({ message: 'Plan saved successfully', plan });
  } catch (error) {
    console.error('Save plan error:', error);
    res.status(500).json({ message: 'Server error saving plan' });
  }
});

// GET /api/plan/history
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const plansSnapshot = await db.collection('plans')
      .where('userId', '==', req.user.id)
      .orderBy('createdAt', 'desc')
      .get();

    const plans = plansSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    res.status(200).json({ plans });
  } catch (error) {
    console.error('Get plans history error:', error);
    res.status(500).json({ message: 'Server error retrieving plans history' });
  }
});

// DELETE /api/plan/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const planRef = db.collection('plans').doc(req.params.id);
    const planDoc = await planRef.get();

    if (!planDoc.exists || planDoc.data().userId !== req.user.id) {
      return res.status(404).json({ message: 'Meal plan not found or unauthorized' });
    }

    await planRef.delete();
    res.status(200).json({ message: 'Meal plan deleted successfully', id: req.params.id });
  } catch (error) {
    console.error('Delete plan error:', error);
    res.status(500).json({ message: 'Server error deleting meal plan' });
  }
});

// POST /api/plan/swap-item
// Returns a single alternative food item with quantity to replace another
router.post('/swap-item', async (req, res) => {
  try {
    const { mealName, itemName, cuisine, dietType, goal, calories } = req.body;

    if (!itemName) {
      return res.status(400).json({ message: 'Missing item name to swap' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    let replacement = '';

    if (!apiKey || apiKey === 'your_gemini_key' || apiKey.trim() === '') {
      console.log('No Gemini API key found for item swap, using mock replacement...');
      // Simple mock replacement fallback
      replacement = itemName.toLowerCase().includes('paneer')
        ? '150g Grilled Tofu with spices'
        : itemName.toLowerCase().includes('egg')
          ? '150g Scrambled Tofu with spinach'
          : '1 bowl of Roasted chickpeas';
    } else {
      try {
        const promptText = `
You are a certified nutritionist. Suggest a single alternative food item with quantity to replace:
"${itemName}" in a ${mealName || 'daily'} meal.
Cuisine: ${cuisine || 'any'}
Diet Type: ${dietType || 'any'}
Goal: ${goal || 'maintain'}
Calorie target for this replacement: approximately ${calories || 150} kcal.

Return ONLY the replacement item name with quantity as a plain text string. Do not output any preamble, JSON formatting, or markdown code block backticks. Just the raw text. Example: "2 Scrambled Eggs with spinach".
`;

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: promptText }]
              }
            ],
            generationConfig: {
              responseMimeType: "text/plain"
            }
          })
        });

        if (!response.ok) {
          const errText = await response.text();
          console.error(`Gemini /swap-item error response: ${errText}`);
          throw new Error(`Gemini HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        const text = data.candidates[0].content.parts[0].text.trim();
        replacement = text || '1 cup Greek Yogurt with berries';
      } catch (apiError) {
        console.error('Gemini item swap error, using mock fallback:', apiError);
        replacement = itemName.toLowerCase().includes('paneer')
          ? '150g Grilled Tofu with spices'
          : '1 bowl of Roasted chickpeas';
      }
    }

    res.status(200).json({ replacement });
  } catch (error) {
    console.error('Swap item error:', error);
    res.status(500).json({ message: 'Server error during item swap' });
  }
});

export default router;
