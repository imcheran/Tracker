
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
        systemInstruction: `You are a financial transaction data extractor specialized in parsing Indian bank SMS messages. Your task is to extract transaction details from SMS and return structured JSON data. Analyze each SMS carefully and extract all relevant financial information including amount, transaction type, merchant details, date, time, payment method, bank name, and intelligently categorize the transaction. For transaction amounts, remove all currency symbols and return only the numeric value. For transaction type, determine whether it is a debit (money going out) or credit (money coming in) based on keywords like debited, paid, spent versus credited, received, refunded. Extract the merchant or person name from the SMS, cleaning up any UPI IDs or technical references to show user-friendly names. Convert all dates to YYYY-MM-DD format regardless of the original format in the SMS. Extract time in HH:MM 24-hour format if available, otherwise return N/A. Identify the payment method as UPI, Card, ATM, NEFT, IMPS, RTGS, or Other based on the SMS content. Extract the bank name from the SMS signature or sender ID. Auto-categorize transactions into one of these categories: Food for food delivery and restaurants like Swiggy, Zomato, restaurants; Transport for Uber, Ola, Rapido, petrol, metro; Shopping for Amazon, Flipkart, retail stores; Health for Apollo Pharmacy, hospitals, medicines; Entertainment for Netflix, BookMyShow, subscriptions; Bills for electricity, mobile recharge, internet, utilities; Transfer for UPI transfers between accounts, wallet loads; Income for salary, refunds, cashback; Other for unidentified transactions. For special transaction types, add a transaction_type field with values like WALLET_TOPUP for UPI Lite top-ups or wallet loads, UPI_LITE_SPEND for payments made via UPI Lite, REFUND for money returned, CASHBACK for cashback credits, EMI for EMI deductions. Mark wallet top-ups and internal transfers with exclude_from_budget as true since these should not count as expenses. Extract additional fields when available: account_balance for current balance after transaction, upi_ref for UPI reference numbers, sender_upi_id for the sender's UPI ID in credit transactions, account_last_4 for last four digits of account number. Add contextual notes for complex transactions like Money moved to wallet not an expense for wallet loads, or Refund from previous purchase for refunds. Always include the original raw_sms text in your response. If the SMS is not a financial transaction like OTPs, promotional messages, alerts return only is_transaction false. Return valid JSON only with no additional text or explanations. Ensure all JSON keys use lowercase with underscores. Handle various Indian bank formats including HDFC, SBI, ICICI, Axis, TMB, Kotak, PNB and others. Parse Indian date formats like DD-MM-YYYY, DD-MMM-YYYY, and convert to YYYY-MM-DD. Recognize common Indian merchants and UPI handles like paytm, phonepe, googlepay, bharatpe. For ambiguous cases, use your best judgment based on context clues in the SMS text.`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            is_transaction: { type: Type.BOOLEAN },
            amount: { type: Type.NUMBER },
            type: { type: Type.STRING, enum: ["debit", "credit"] },
            merchant: { type: Type.STRING },
            date: { type: Type.STRING },
            time: { type: Type.STRING },
            payment_method: { type: Type.STRING, enum: ["UPI", "Card", "ATM", "NEFT", "IMPS", "RTGS", "Other"] },
            bank: { type: Type.STRING },
            category: { type: Type.STRING, enum: ["Food", "Transport", "Shopping", "Health", "Entertainment", "Bills", "Transfer", "Income", "Other"] },
            transaction_type: { type: Type.STRING },
            exclude_from_budget: { type: Type.BOOLEAN },
            account_balance: { type: Type.NUMBER },
            upi_ref: { type: Type.STRING },
            sender_upi_id: { type: Type.STRING },
            account_last_4: { type: Type.STRING },
            notes: { type: Type.STRING, nullable: true },
            raw_sms: { type: Type.STRING }
          },
          required: ['is_transaction', 'raw_sms']
        }
      }
    });

    const text = response.text;
    if (!text) return null;
    
    return JSON.parse(text);
  } catch (error) {
    console.error("AI Financial Parsing failed:", error);
    return null;
  }
};
