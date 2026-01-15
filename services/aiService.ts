
import { GoogleGenAI, Type } from "@google/genai";
import { Priority, Transaction } from "../types";

// Lazy initialization helper
const getAiClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

export const parseSmartTask = async (input: string): Promise<{
  title: string;
  priority: Priority;
  dueDate?: string;
  tags: string[];
}> => {
  if (!process.env.API_KEY) {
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
  if (!process.env.API_KEY) return [];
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
  if (!process.env.API_KEY) return { title: "New Task from Image", description: "", tags: [] };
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
  if (!process.env.API_KEY) return { title: "Voice Note", priority: Priority.None, tags: [] };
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
  if (!process.env.API_KEY) return "";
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
  if (!process.env.API_KEY) return "";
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
  if (!process.env.API_KEY || !smsText.trim()) return null;
  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Analyze this SMS: "${smsText}"`,
      config: {
        systemInstruction: `You are a specialized financial transaction parser for Indian bank SMS messages (TMB, SBI, HDFC, ICICI, etc.).
        
        CRITICAL RULES FOR EXTRACTION:
        1. **Determine Transaction Type (Credit vs Debit)**:
           - Focus strictly on the OWNER'S account (Your A/c, SB 5555, My A/c).
           - **CREDIT (Income)**: If the message says "Your A/c ... is credited" or "Credited to your A/c".
             *IMPORTANT*: Even if the message says "...and Sender A/c is debited", it is still a CREDIT for the user.
           - **DEBIT (Expense)**: If the message says "Your A/c ... is debited" or "Debited from your A/c".
             *IMPORTANT*: Even if the message says "...and Receiver A/c is credited", it is still a DEBIT for the user.
           
        2. **Fields**:
           - **Amount**: Number only (no 'Rs.').
           - **Date**: YYYY-MM-DD.
           - **Merchant/Party**: The other entity involved (Receiver for debit, Sender for credit).
           - **Payment Method**: UPI, Card, ATM, NEFT, IMPS, RTGS, Other.
           - **Category**: Food, Transport, Shopping, Health, Entertainment, Bills, Transfer, Income, Other.

        FEW-SHOT TRAINING EXAMPLES (Follow these patterns):
        
        Input: "Your A/C SB555555 has been debited with Rs.75,000.00 for Within TMB Transfer at 08/01/2026 21:04:46 and credited to A/C XX0369"
        Output: {"is_transaction": true, "amount": 75000, "type": "debit", "merchant": "TMB Transfer (A/C XX0369)", "date": "2026-01-08", "category": "Transfer", "payment_method": "Other"}

        Input: "Your A/c No.XXXX5555 is credited with Rs.490.00 on 09-01-2026 09:27 AM and UTIB A/c linked to amazon.refunds@axisbank is debited (UPI Ref No.732068000096)"
        Output: {"is_transaction": true, "amount": 490, "type": "credit", "merchant": "Amazon Refunds", "date": "2026-01-09", "category": "Income", "payment_method": "UPI"}

        Input: "SB 555555 credited Rs.84,144.00 on 07-01-26 19:05.Info: NEFT-TNSC0011100-VAITHEESWARAN POWERL"
        Output: {"is_transaction": true, "amount": 84144, "type": "credit", "merchant": "Vaitheeswaran Powerl", "date": "2026-01-07", "category": "Income", "payment_method": "NEFT"}

        Input: "Your A/c No.XXXX5555 is debited with Rs.1,718.01 on 29-11-2025 05:05 PM and UTIB A/c linked to maxfashion.payu@axisbank is credited"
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
    
    // Fallback normalization for type
    if (data.type) data.type = data.type.toLowerCase();
    
    return data;
  } catch (error) {
    console.error("AI Financial Parsing failed:", error);
    return null;
  }
};
