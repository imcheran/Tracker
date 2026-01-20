
import { Capacitor } from '@capacitor/core';
import { Transaction } from '../types';

// Define the global SMS object provided by cordova-plugin-sms
declare global {
  interface Window {
    SMS?: {
      listSMS: (filter: any, success: (data: any[]) => void, fail: (err: any) => void) => void;
      hasPermission: (success: (hasPermission: boolean) => void, fail: (err: any) => void) => void;
      requestPermission: (success: () => void, fail: (err: any) => void) => void;
    };
  }
}

export interface SmsMessage {
  id: number;
  threadId: number;
  body: string;
  address: string; // Sender
  date: number; // Timestamp
  date_sent: number;
  read: number;
}

export const checkSmsPermission = async (): Promise<boolean> => {
  if (!Capacitor.isNativePlatform()) return false;

  // 1. Check for Cordova Plugin (window.SMS)
  if (window.SMS) {
      return new Promise((resolve) => {
        window.SMS!.hasPermission((hasPermission: boolean) => {
            resolve(hasPermission);
        }, (err: any) => {
            console.error("Error checking SMS permission", err);
            resolve(false);
        });
      });
  }

  // 2. Check for Capacitor Plugin (SmsInbox)
  const capacitorSms = (window as any).Capacitor?.Plugins?.SmsInbox;
  if (capacitorSms) {
      return true; // Assume true to trigger OS prompt if needed
  }

  return false;
};

export const requestSmsPermission = async (): Promise<boolean> => {
    if (window.SMS) {
        return new Promise((resolve) => {
            window.SMS!.requestPermission(() => {
                resolve(true);
            }, () => {
                resolve(false);
            });
        });
    }
    return true; 
};

export const readRecentSms = async (limit: number = 200): Promise<SmsMessage[]> => {
  if (!Capacitor.isNativePlatform()) {
    console.log("SMS reading is only available on native Android devices.");
    return [];
  }

  // Ensure permission before reading
  const hasPermission = await checkSmsPermission();
  if (!hasPermission) {
      const granted = await requestSmsPermission();
      if (!granted) {
          throw new Error("SMS permission denied. Please enable it in settings.");
      }
  }

  return new Promise(async (resolve, reject) => {
    // Strategy A: Cordova Plugin
    if (window.SMS) {
      const filter = {
        box: 'inbox',
        indexFrom: 0,
        maxCount: limit,
      };
      
      window.SMS.listSMS(filter, (data: any) => {
           resolve(Array.isArray(data) ? data : []);
      }, (err: any) => {
           console.error("SMS Plugin Error:", err);
           reject(new Error("Failed to read SMS from Cordova plugin: " + JSON.stringify(err)));
      });
      return;
    }

    // Strategy B: Capacitor SmsInbox Plugin
    const capacitorSms = (window as any).Capacitor?.Plugins?.SmsInbox;
    if (capacitorSms) {
        try {
            const filter = {
                count: limit,
                box: 'inbox'
            };
            // Try different method signatures known for this plugin
            let result;
            if (capacitorSms.getMessages) {
                result = await capacitorSms.getMessages(filter);
            } else if (capacitorSms.getAllMessages) {
                result = await capacitorSms.getAllMessages(filter);
            } else {
                throw new Error("SMS Plugin found but no compatible method.");
            }
            
            const messages = result && result.messages ? result.messages : (Array.isArray(result) ? result : []);
            resolve(messages);
        } catch (err) {
            console.error("Capacitor SmsInbox Error:", err);
            reject(new Error("Failed to read SMS from Capacitor plugin: " + JSON.stringify(err)));
        }
        return;
    }

    reject(new Error("No SMS plugin detected. Please install cordova-plugin-sms or capacitor-sms-inbox."));
  });
};

// --- Parsing Logic (Based on ExpensesRepository.kt) ---

const BANK_SENDER_IDS = [
    "QNB", "QIB", "CBQ", "Doha Bank", "HDFC", "ICICI", "SBI", "AXIS", "KOTAK", "PAYTM",
    "BOB", "IDFC", "PNB", "UBI", "CANARA", "INDUS", "YES", "RBL", "UNION", "BOI",
    "CITI", "HSBC", "SC", "AMEX", "CHASE", "BOA", "WELLS", "CASH"
];

const KEYWORDS = [
    "purchase", "transaction", "spent", "debited", "charged", "paid", "sent", "withdrawal",
    "credited", "received", "deposited", "refund", "added"
];

const IGNORE_WORDS = [
    "OTP", "login", "bonus", "verification", "requested", "failed", "declined", "due", "request"
];

const PATTERNS = {
    // Amount: Matches "Rs. 1,234.50", "INR 1234", "USD 12.00".
    amount: /(?:(?:Rs|INR|₹|QAR|USD|EUR|GBP|AED|SAR)\.?\s?)(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)/i,
    // Debit indicators
    debit: /(debited|spent|withdrawn|paid|sent|purchase|transferred\s+to|txn\s+of)/i,
    // Credit indicators
    credit: /(credited|received|deposited|refund|added|returned)/i,
    // Merchant patterns
    merchantAt: /(?:at|@)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+(?:on|from|date|for)|\.|$)/i,
    merchantTo: /(?:to|paid)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+(?:on|from|date)|\.|$)/i,
    merchantVia: /(?:via|through)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+(?:on|from|date)|\.|$)/i,
    // UPI ID Pattern
    upi: /([a-zA-Z0-9.\-_]+@[a-zA-Z]+)/,
    // Payment Modes
    modeUpi: /UPI/i,
    modeCard: /(?:credit|debit)?\s?card/i,
    modeAtm: /atm/i,
    modeNetbanking: /(?:net\s?banking|imps|neft|rtgs)/i,
    // Specific TMB Regex based on PDF analysis
    tmbSpecific: /Your\s+A\/c\s+No\.([xX]*\d{4})\s+is\s+(credited|debited)\s+with\s+(?:Rs\.?|INR)\s*([\d,]+\.?\d*)/i
};

// Helper: check if string contains any of the keywords
const containsAny = (str: string, keywords: string[]): boolean => {
    return keywords.some(k => str.toLowerCase().includes(k.toLowerCase()));
};

const isBankSms = (sender: string): boolean => {
    const senderUpper = sender.toUpperCase();
    return BANK_SENDER_IDS.some(id => senderUpper.includes(id)) ||
           /^[A-Z]{2}-?[A-Z0-9]{6}$/.test(senderUpper); // Matches standard Indian bank sender format
};

const categorizeMerchant = (merchant: string): Transaction['category'] => {
    const lower = merchant.toLowerCase();
    
    if (containsAny(lower, ["swiggy", "zomato", "food", "restaurant", "cafe", "pizza", "burger", "talabat", "deliveroo", "kfc", "dominos", "mcdonalds", "starbucks", "coffee", "bakery", "kitchen"])) return 'Food';
    
    if (containsAny(lower, ["uber", "ola", "fuel", "petrol", "pump", "metro", "rail", "karwa", "taxi", "cab", "transport", "airlines", "air", "flight", "irctc", "shell", "woqod"])) return 'Transportation';
    
    if (containsAny(lower, ["amazon", "flipkart", "myntra", "retail", "mart", "shop", "store", "lulu", "carrefour", "mall", "fashion", "clothing", "apparel", "nike", "adidas", "zara", "h&m", "trends", "pantaloons"])) return 'Shopping';
    
    if (containsAny(lower, ["grocery", "supermarket", "market", "fresh", "basket", "bigbasket", "blinkit", "zepto", "instamart"])) return 'Shopping'; // Mapped to shopping or create new
    
    if (containsAny(lower, ["netflix", "spotify", "movie", "cinema", "prime", "youtube", "hotstar", "bookmyshow", "pvr", "inox", "entertainment", "game", "playstation", "steam"])) return 'Entertainment';
    
    if (containsAny(lower, ["pharmacy", "med", "hospital", "clinic", "doctor", "lab", "health", "apollo", "1mg", "pharmeasy"])) return 'Healthcare';
    
    if (containsAny(lower, ["bill", "electricity", "recharge", "broadband", "wifi", "jio", "airtel", "vi", "vodafone", "bsnl", "ooredoo", "power", "water", "gas", "bescom", "insurance", "lic"])) return 'Utilities';
    
    if (containsAny(lower, ["salary", "interest", "dividend", "cash deposit", "neft in"])) return 'Other'; // Income category usually
    
    if (containsAny(lower, ["transfer", "sent to", "upi"])) return 'Other';
    
    return 'Other';
};

const cleanMerchantName = (raw: string): string => {
    // Remove common SMS prefixes
    let cleaned = raw.replace(/^(?:UPI|IMPS|NEFT|RTGS|ATM|POS|VPS|IPS)-?/i, "").trim();
    
    // Remove common SMS suffixes
    cleaned = cleaned.split(/(?:\s+(?:on|ref|txn|val|dated|info)\s+)/i)[0];
    
    // Remove if just digits or too short
    if (/^\d+$/.test(cleaned) || cleaned.length < 2) return "Unknown Merchant";
    
    // Truncate
    if (cleaned.length > 20) cleaned = cleaned.substring(0, 20).trim() + "...";
    
    return cleaned || "Unknown";
};

const cleanSenderId = (sender: string): string => {
    if (sender.includes("-")) {
        return sender.split("-")[1].replace(/[0-9]/g, "");
    }
    return sender.replace(/[0-9]/g, "");
};

export const parseBankingSms = (message: SmsMessage): Partial<Transaction> | null => {
    const body = message.body;
    const sender = message.address;

    // 1. Filter
    const isBank = isBankSms(sender);
    const hasKeyword = containsAny(body, KEYWORDS);
    const hasIgnore = containsAny(body, IGNORE_WORDS);

    if (hasIgnore) return null;
    if (!isBank && !hasKeyword) return null;

    // 2. Extract Amount
    const amountMatch = body.match(PATTERNS.amount);
    if (!amountMatch) return null;
    
    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (isNaN(amount)) return null;

    // 3. Extract Type
    const isCredit = PATTERNS.credit.test(body);
    const isDebit = PATTERNS.debit.test(body);
    // TMB specific check
    const tmbMatch = body.match(PATTERNS.tmbSpecific);
    let type: 'credit' | 'debit' = 'debit';

    if (tmbMatch) {
        type = tmbMatch[2].toLowerCase() === 'credited' ? 'credit' : 'debit';
    } else {
        type = (isCredit && !isDebit) ? 'credit' : 'debit';
    }

    // 4. Extract Merchant
    let merchant = "Unknown";
    
    const merchantMatch = body.match(PATTERNS.merchantAt) 
                       || body.match(PATTERNS.merchantTo)
                       || body.match(PATTERNS.merchantVia);

    if (merchantMatch) {
        merchant = cleanMerchantName(merchantMatch[1]);
    } else {
        const upiMatch = body.match(PATTERNS.upi);
        if (upiMatch) {
            merchant = upiMatch[1];
        } else {
            merchant = cleanSenderId(sender);
        }
    }

    // 5. Payment Method
    let payment_method: any = 'Other';
    if (PATTERNS.modeUpi.test(body)) payment_method = 'UPI';
    else if (PATTERNS.modeCard.test(body)) payment_method = 'Credit Card';
    else if (PATTERNS.modeAtm.test(body)) payment_method = 'Cash';
    else if (PATTERNS.modeNetbanking.test(body)) payment_method = 'Bank Transfer';

    const date = new Date(message.date);
    const dateStr = date.toISOString().split('T')[0];

    return {
        is_transaction: true,
        amount,
        type,
        merchant,
        category: categorizeMerchant(merchant),
        date: dateStr,
        time: date.toTimeString().slice(0, 5),
        payment_method,
        raw_sms: body,
        createdAt: date
    };
};
