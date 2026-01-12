import { GoogleGenAI } from "@google/genai";

// Safety check for environment variable to prevent crash during module initialization
const getApiKey = () => {
  try {
    if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
      return process.env.API_KEY;
    }
  } catch (e) {
    // Ignore
  }
  return 'MISSING_API_KEY';
};

const ai = new GoogleGenAI({ apiKey: getApiKey() });

/**
 * Generates a short, encouraging productivity tip or quote using Gemini.
 * @param workDuration The duration of the focus work session in minutes.
 * @param breakDuration The duration of the break session in minutes.
 * @returns A motivating string tip.
 */
export const getProductivityTips = async (workDuration: number, breakDuration: number): Promise<string> => {
  if (getApiKey() === 'MISSING_API_KEY') return "Keep going! You're doing great.";
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Generate a short (under 15 words) and highly motivating productivity tip or quote for a user who is starting a ${workDuration}-minute focus session.`,
    });
    return response.text?.trim() || "Stay focused. You've got this.";
  } catch (error) {
    console.error("Gemini Error in getProductivityTips:", error);
    return "Keep going! Small steps lead to big results.";
  }
};