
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
           - Focus strictly on the main account holder ("Your A/c", "My A/c", "SB A/c", "Account No").
           - **CREDIT (Income)**: If "Your A/c ... is credited" or "Credited to your A/c" or "Received". 
             *Ignore* if the message says "...and Sender A/c is debited". The user is the one being credited.
           - **DEBIT (Expense)**: If "Your A/c ... is debited" or "Debited from your A/c" or "Purchase" or "Spent" or "Sent".
             *Ignore* if the message says "...and Receiver A/c is credited". The user is the one being debited.
           - Examples:
             - "Your A/c ... credited ... and Sender ... debited" -> CREDIT
             - "Your A/c ... debited ... and credited to ..." -> DEBIT
             - "SB 5555 credited Rs.X" -> CREDIT
             - "Purchase of Rs.X" -> DEBIT

        2. **Amount**: Remove 'Rs.', 'INR' and commas. Return pure number.
        3. **Date**: Standardize to YYYY-MM-DD. Handle DD-MM-YYYY, DD/MM/YY etc. Use current year if missing.
        4. **Merchant/Party**: 
           - Extract the name of the person/shop.
           - Clean up UPI IDs (e.g., 'amazon.refunds@axisbank' -> 'Amazon Refunds').
           - For transfers, use the beneficiary name.
        5. **Category**: Choose closest: Food, Transport, Shopping, Health, Entertainment, Bills, Transfer, Income, Other.
           - "Refund" -> Income or Shopping (Credit).
           - "Salary" -> Income.
           - "Transfer" -> Transfer.
        6. **Payment Method**: UPI, Card, ATM, NEFT, IMPS, RTGS, Other.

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
