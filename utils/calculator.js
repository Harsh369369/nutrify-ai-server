/**
 * Calculate BMR, TDEE, Calories, and Macronutrients using Mifflin-St Jeor equation
 * 
 * @param {Object} profile
 * @param {number} profile.age
 * @param {number} profile.weight - in kg
 * @param {number} profile.height - in cm
 * @param {string} profile.gender - 'male' | 'female'
 * @param {string} profile.goal - 'lose_weight' | 'maintain_weight' | 'gain_muscle' | 'improve_health'
 * @param {string} profile.activity - 'sedentary' | 'light' | 'moderate' | 'very_active'
 */
export function calculateMacros({ age, weight, height, gender, goal, activity }) {
  // Mifflin-St Jeor BMR
  const BMR = gender === 'male'
    ? 10 * weight + 6.25 * height - 5 * age + 5
    : 10 * weight + 6.25 * height - 5 * age - 161;

  // Activity multiplier
  const multipliers = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55,
    very_active: 1.725
  };
  
  const multiplier = multipliers[activity] || 1.2;
  const TDEE = BMR * multiplier;

  // Goal adjustment
  let calories = TDEE;
  if (goal === 'lose_weight') {
    calories = TDEE * 0.8;
  } else if (goal === 'gain_muscle') {
    calories = TDEE * 1.1;
  }

  // Macros
  let proteinMultiplier = 1.4;
  if (goal === 'gain_muscle') {
    proteinMultiplier = 2.0;
  } else if (goal === 'lose_weight') {
    proteinMultiplier = 1.8;
  }
  
  const protein = weight * proteinMultiplier;
  const fat = (calories * 0.27) / 9;
  const carbs = (calories - (protein * 4) - (fat * 9)) / 4;

  return {
    bmr: Math.round(BMR),
    tdee: Math.round(TDEE),
    calories: Math.round(calories),
    protein: Math.round(protein),
    carbs: Math.round(carbs),
    fat: Math.round(fat)
  };
}
