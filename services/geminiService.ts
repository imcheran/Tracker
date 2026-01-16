
import { GoogleGenAI } from "@google/genai";

// Safe environment variable accessor
const getApiKey = () => {
  try {
    if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
      return process.env.API_KEY;
    }
  } catch (e) {}
  
  try {
    if (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.VITE_API_KEY) {
      return (import.meta as any).env.VITE_API_KEY;
    }
  } catch (e) {}

  return undefined;
};

/**
 * Generates a short, encouraging productivity tip or quote using Gemini.
 * @param workDuration The duration of the focus work session in minutes.
 * @param breakDuration The duration of the break session in minutes.
 * @returns A motivating string tip.
 */
export const getProductivityTips = async (workDuration: number, breakDuration: number): Promise<string> => {
  const apiKey = getApiKey();
  if (!apiKey) return "Keep going! You're doing great.";
  
  try {
    const ai = new GoogleGenAI({ apiKey });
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
