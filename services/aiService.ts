
import { GoogleGenAI, Type } from "@google/genai";
import { Priority, Transaction } from "../types";

// Safe environment variable accessor to prevent runtime crashes if context is missing
const getApiKey = () => {
  if (typeof process !== 'undefined' && process.env && process.env.API_KEY) {
    return process.env.API_KEY;
  }
  return undefined;
};

// Lazy initialization helper as per best practices
const getAiClient = () => {
  const key = getApiKey();
  if (!key) return null;
  return new GoogleGenAI({ apiKey: key });
};

export const parseSmartTask = async (input: string): Promise<{
  title: string;
  priority: Priority;
  dueDate?: string;
  tags: string[];
}> => {
  const ai = getAiClient();
  if (!ai) return { title: input, priority: Priority.None, tags: [] };
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `You are a smart task parser. Extract title, priority (0-3), dueDate (ISO), and tags. Input: "${input}"`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            priority: { type: Type.INTEGER },
            dueDate: { type: Type.STRING, nullable: true },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ['title', 'priority', 'tags']
        }
      }
    });

    const text = response.text;
    if (!text) return { title: input, priority: Priority.None, tags: [] };
    return JSON.parse(text);
  } catch (error) {
    console.error("AI Parsing failed:", error);
    return { title: input, priority: Priority.None, tags: [] };
  }
};

export const generateSubtasks = async (taskTitle: string): Promise<string[]> => {
  const ai = getAiClient();
  if (!ai) return [];
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Break down: "${taskTitle}" into 3 actionable short subtasks.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });
    return JSON.parse(response.text || "[]");
  } catch (error) {
    return [];
  }
};

export const generateMagicList = async (prompt: string): Promise<{ title: string, items: string[] }> => {
  const ai = getAiClient();
  if (!ai) return { title: prompt, items: [] };
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Create an actionable checklist for: "${prompt}". Provide a concise title and a list of 5-8 clear steps.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            items: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ['title', 'items']
        }
      }
    });
    return JSON.parse(response.text || `{"title": "${prompt}", "items": []}`);
  } catch (error) {
    console.error("Magic List generation failed:", error);
    return { title: prompt, items: [] };
  }
};

export const parseImageTask = async (base64Data: string, mimeType: string): Promise<{
  title: string;
  description: string;
  tags: string[];
}> => {
  const ai = getAiClient();
  if (!ai) return { title: "New Task from Image", description: "", tags: [] };
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: "Analyze this image and create a task." }
        ]
      },
      config: { responseMimeType: "application/json" }
    });
    return JSON.parse(response.text || "{}");
  } catch (error) {
    return { title: "Image Task", description: "Error", tags: [] };
  }
};

export const transcribeAudio = async (base64Data: string, mimeType: string): Promise<string> => {
  const ai = getAiClient();
  if (!ai) return "";
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      contents: { parts: [{ inlineData: { data: base64Data, mimeType } }, { text: "Transcribe this." }] }
    });
    return response.text || "";
  } catch (error) {
    return "";
  }
};

export const extractImageText = async (base64Data: string, mimeType: string): Promise<string> => {
  const ai = getAiClient();
  if (!ai) return "";
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: { parts: [{ inlineData: { data: base64Data, mimeType } }, { text: "Extract text." }] }
    });
    return response.text || "";
  } catch (error) {
    return "";
  }
};

// --- DISABLED AI FINANCE FEATURE FOR STABILITY ---
export const parseFinancialSMS = async (smsText: string): Promise<Transaction | null> => {
  console.log("Finance AI disabled");
  return null;
};
