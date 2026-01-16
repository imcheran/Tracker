
import { GoogleGenAI, Type } from "@google/genai";
import { Priority, Transaction } from "../types";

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

// Lazy initialization helper
const getAiClient = () => {
  return new GoogleGenAI({ apiKey: getApiKey() || '' });
};

export const parseSmartTask = async (input: string): Promise<{
  title: string;
  priority: Priority;
  dueDate?: string;
  tags: string[];
}> => {
  const apiKey = getApiKey();
  if (!apiKey) {
      return { title: input, priority: Priority.None, tags: [] };
  }
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `You are a smart task parser for a productivity app. 
      Current Date: ${new Date().toISOString()}.
      
      Extract the following from the user input:
      - title: The main task text (concise).
      - priority: 0 (None), 1 (Low), 2 (Medium), 3 (High).
      - dueDate: ISO 8601 date string.
      - tags: Array of strings.

      User Input: "${input}"`,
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
  if (!getApiKey()) return [];
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Break down the following task into 3-5 concrete, actionable short subtasks.
      Task: "${taskTitle}"`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });

    const text = response.text;
    if (!text) return [];
    return JSON.parse(text);
  } catch (error) {
    console.error("AI Subtasks failed:", error);
    return [];
  }
};

export const parseImageTask = async (base64Data: string, mimeType: string): Promise<{
  title: string;
  description: string;
  tags: string[];
}> => {
  if (!getApiKey()) return { title: "New Task from Image", description: "", tags: [] };
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: "Analyze this image and create a task based on it. Provide a title, description, and relevant tags." }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ['title', 'description', 'tags']
        }
      }
    });

    const text = response.text;
    if (!text) return { title: "New Task from Image", description: "", tags: [] };
    return JSON.parse(text);
  } catch (error) {
    console.error("AI Image Task failed:", error);
    return { title: "Image Task", description: "Error parsing image", tags: [] };
  }
};

export const parseVoiceTask = async (base64Data: string, mimeType: string): Promise<{
  title: string;
  priority: Priority;
  tags: string[];
}> => {
  if (!getApiKey()) return { title: "Voice Note", priority: Priority.None, tags: [] };
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: "Transcribe this audio and convert it into a task. Extract title, priority (0-3), and tags." }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            priority: { type: Type.INTEGER },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ['title', 'priority', 'tags']
        }
      }
    });

    const text = response.text;
    if (!text) return { title: "Voice Note", priority: Priority.None, tags: [] };
    return JSON.parse(text);
  } catch (error) {
    console.error("AI Voice Task failed:", error);
    return { title: "Voice Task Error", priority: Priority.None, tags: [] };
  }
};

export const transcribeAudio = async (base64Data: string, mimeType: string): Promise<string> => {
  if (!getApiKey()) return "";
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: "Please transcribe this audio accurately." }
        ]
      },
    });
    return response.text || "";
  } catch (error) {
    console.error("Transcription failed:", error);
    return "";
  }
};

export const extractImageText = async (base64Data: string, mimeType: string): Promise<string> => {
  if (!getApiKey()) return "";
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: "Extract all legible text from this image. Return only the text." }
        ]
      },
    });
    return response.text || "";
  } catch (error) {
    console.error("OCR failed:", error);
    return "";
  }
};

export const parseFinancialSMS = async (smsText: string): Promise<Transaction | null> => {
  if (!getApiKey() || !smsText.trim()) return null;
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Analyze this SMS: "${smsText}"`,
      config: {
        systemInstruction: `You are a specialized financial transaction parser for Indian bank SMS messages (TMB, SBI, HDFC, ICICI, etc.).
        
        CRITICAL RULES:
        1. **Detect Transaction**: Look for keywords: credited, debited, spent, paid, received, sent, txn.
        2. **Determine Type (Credit vs Debit)**:
           - **CREDIT (Income)**: If "Your A/c" or the primary account is **CREDITED**.
             *IMPORTANT*: Even if the message says "Your A/c credited... and Sender A/c debited", it is a **CREDIT** (Income).
           - **DEBIT (Expense)**: If "Your A/c" or the primary account is **DEBITED**.
             *IMPORTANT*: Even if the message says "Your A/c debited... and Receiver A/c credited", it is a **DEBIT** (Expense).
           
        3. **Extraction**:
           - **Amount**: Number only (remove 'Rs.', 'INR').
           - **Date**: Convert to YYYY-MM-DD. Handle "16-12-2025" -> "2025-12-16".
           - **Merchant/Party**: The *other* party involved. 
             - If Credit: Who sent it? (e.g., "bhimcashback@hdfcbank").
             - If Debit: Who received it?
           - **Category**: Food, Transport, Shopping, Health, Entertainment, Bills, Transfer, Income, Other.

        FEW-SHOT EXAMPLES:
        
        Input: "Your A/c No.XXXX5555 is credited with Rs.3.00 on 16-12-2025 03:41 PM and HDFC A/c linked to bhimcashback@hdfcbank is debited"
        Output: {"is_transaction": true, "amount": 3.00, "type": "credit", "merchant": "bhimcashback@hdfcbank", "date": "2025-12-16", "category": "Income", "payment_method": "UPI", "raw_sms": "..."}

        Input: "Your A/c No.XXXX5555 is credited with Rs.490.00 on 09-01-2026 09:27 AM and UTIB A/c linked to amazon.refunds@axisbank is debited"
        Output: {"is_transaction": true, "amount": 490, "type": "credit", "merchant": "Amazon Refunds", "date": "2026-01-09", "category": "Income", "payment_method": "UPI"}

        Input: "Your A/C SB555555 has been debited with Rs.75,000.00 for Within TMB Transfer at 08/01/2026"
        Output: {"is_transaction": true, "amount": 75000, "type": "debit", "merchant": "TMB Transfer", "date": "2026-01-08", "category": "Transfer", "payment_method": "Other"}

        Input: "TaskViYour A/c No.XXXX5555 is debited with Rs.1,718.01 on 29-11-2025"
        Output: {"is_transaction": true, "amount": 1718.01, "type": "debit", "merchant": "Max Fashion", "date": "2025-11-29", "category": "Shopping", "payment_method": "UPI"}

        Return valid JSON only.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            is_transaction: { type: Type.BOOLEAN },
            amount: { type: Type.NUMBER },
            type: { type: Type.STRING },
            merchant: { type: Type.STRING },
            date: { type: Type.STRING },
            time: { type: Type.STRING },
            payment_method: { type: Type.STRING },
            bank: { type: Type.STRING },
            category: { type: Type.STRING },
            transaction_type: { type: Type.STRING },
            exclude_from_budget: { type: Type.BOOLEAN },
            account_balance: { type: Type.NUMBER },
            upi_ref: { type: Type.STRING },
            sender_upi_id: { type: Type.STRING },
            account_last_4: { type: Type.STRING },
            notes: { type: Type.STRING, nullable: true },
            raw_sms: { type: Type.STRING }
          },
          required: ['is_transaction', 'raw_sms', 'amount', 'type']
        }
      }
    });

    const text = response.text;
    if (!text) return null;
    
    const data = JSON.parse(text);
    
    // Client-side fallback normalization
    if (data.category) {
        const validCats = ["Food", "Transport", "Shopping", "Health", "Entertainment", "Bills", "Transfer", "Income", "Other"];
        const pascalCase = data.category.charAt(0).toUpperCase() + data.category.slice(1).toLowerCase();
        data.category = validCats.includes(pascalCase) ? pascalCase : "Other";
    }
    
    if (data.type) data.type = data.type.toLowerCase();
    
    // Ensure raw_sms exists
    if (!data.raw_sms) data.raw_sms = smsText;

    return data;
  } catch (error) {
    console.error("AI Financial Parsing failed:", error);
    return null;
  }
};
