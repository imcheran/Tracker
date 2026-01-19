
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
  // Note: SmsInbox usually requests permission on query, but we assume true if plugin exists to trigger the flow
  const capacitorSms = (window as any).Capacitor?.Plugins?.SmsInbox;
  if (capacitorSms) {
      return true; 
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
    // For SmsInbox, permissions are handled by the OS upon first request usually
    return true; 
};

export const readRecentSms = async (limit: number = 200): Promise<SmsMessage[]> => {
  if (!Capacitor.isNativePlatform()) {
    console.log("SMS reading is only available on native Android devices.");
    return [];
  }

  const hasCordovaPlugin = !!window.SMS;
  const hasCapacitorPlugin = !!(window as any).Capacitor?.Plugins?.SmsInbox;

  if (!hasCordovaPlugin && !hasCapacitorPlugin) {
      console.error("No SMS Plugin found. Install 'cordova-plugin-sms' or 'capacitor-sms-inbox'");
      throw new Error("SMS_PLUGIN_MISSING");
  }

  // Ensure we have permission
  const hasPermission = await checkSmsPermission();
  if (!hasPermission) {
      const granted = await requestSmsPermission();
      if (!granted) throw new Error("SMS_PERMISSION_DENIED");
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
           reject(err);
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
            // Support both getMessages and getAllMessages signatures depending on version
            const result = capacitorSms.getMessages ? await capacitorSms.getMessages(filter) : await capacitorSms.getAllMessages(filter);
            resolve(result && result.messages ? result.messages : []);
        } catch (err) {
            console.error("Capacitor SmsInbox Error:", err);
            // Don't reject immediately, return empty to prevent app crash, but log error
            resolve([]);
        }
        return;
    }

    resolve([]);
  });
};

// --- Parsing Logic (Ported from ExpensesRepository.kt for consistency) ---

// Banks commonly used
const BANK_SENDER_IDS = [
    'QNB', 'QIB', 'CBQ', 'Doha Bank', 'HDFC', 'ICICI', 'SBI', 'AXIS', 'KOTAK', 'PAYTM', 
    'BOB', 'IDFC', 'PNB', 'UBI', 'CANARA', 'INDUS', 'YES', 'RBL', 'UNION', 'BOI',
    'CITI', 'HSBC', 'SC', 'AMEX', 'CHASE', 'BOA', 'WELLS', 'CASH'
];

// Keywords identifying transactions
const KEYWORDS = ["purchase", "transaction", "spent", "debited", "charged", "paid", "sent", "withdrawal", "credited", "received", "deposited", "added"];
// Ignore words (OTP, Login, etc)
const IGNORE_WORDS = ["OTP", "login", "bonus", "verification", "requested", "failed", "declined", "due", "request"];

const isBankSms = (sender: string) => {
    const senderUpper = sender.toUpperCase();
    return BANK_SENDER_IDS.some(bank => senderUpper.includes(bank.toUpperCase())) || /[A-Z]{2}-?[A-Z0-9]{6}/.test(senderUpper);
};

const PATTERNS = {
    // Amount: Enhanced regex to match "Rs. 1,200.50", "INR 500", "USD 10" etc.
    amount: /(?:(?:Rs|INR|₹|QAR|USD|EUR|GBP|AED|SAR)\.?\s?)(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?)/i,
    
    // Debit indicators
    debit: /(?:debited|spent|withdrawn|paid|sent|purchase|transferred\s+to|txn\s+of)/i,
    
    // Credit indicators
    credit: /(?:credited|received|deposited|refund|added|returned)/i,
    
    // Merchant patterns - look for "at/to/via [Merchant]"
    merchant_at: /(?:at|@)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+(?:on|from|date|for)|\.|$)/i,
    merchant_to: /(?:to|paid)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+(?:on|from|date)|\.|$)/i,
    merchant_via: /(?:via|through)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+(?:on|from|date)|\.|$)/i,
    
    // UPI ID Pattern
    upi: /([a-zA-Z0-9.\-_]+@[a-zA-Z]+)/,
    
    // Payment Mode
    mode_upi: /UPI/i,
    mode_card: /card|debit\s+card|credit\s+card/i,
    mode_atm: /atm/i,
    mode_netbanking: /net\s?banking|imps|neft|rtgs/i,
};

const categorizeMerchant = (merchant: string): Transaction['category'] => {
    const lower = merchant.toLowerCase();
    
    // Food & Dining
    if (['swiggy', 'zomato', 'food', 'restaurant', 'cafe', 'pizza', 'burger', 'talabat', 'deliveroo', 'kfc', 'dominos', 'starbucks', 'mcdonalds'].some(k => lower.includes(k))) return 'Food';
    
    // Transportation
    if (['uber', 'ola', 'fuel', 'petrol', 'pump', 'metro', 'rail', 'karwa', 'taxi', 'cab', 'transport', 'air', 'flight', 'irctc', 'shell'].some(k => lower.includes(k))) return 'Transportation';
    
    // Shopping
    if (['amazon', 'flipkart', 'myntra', 'retail', 'mart', 'shop', 'store', 'lulu', 'carrefour', 'mall', 'fashion', 'clothing', 'zara', 'h&m', 'trends', 'pantaloons'].some(k => lower.includes(k))) return 'Shopping';
    
    // Grocery
    if (['grocery', 'supermarket', 'market', 'fresh', 'basket', 'bigbasket', 'blinkit', 'zepto', 'instamart'].some(k => lower.includes(k))) return 'Shopping'; // Or map to separate Grocery if available
    
    // Entertainment
    if (['netflix', 'spotify', 'movie', 'cinema', 'prime', 'youtube', 'hotstar', 'bookmyshow', 'pvr', 'inox', 'entertainment', 'game', 'playstation', 'steam'].some(k => lower.includes(k))) return 'Entertainment';
    
    // Healthcare
    if (['pharmacy', 'med', 'hospital', 'clinic', 'doctor', 'lab', 'health', 'apollo', '1mg', 'pharmeasy'].some(k => lower.includes(k))) return 'Healthcare';
    
    // Utilities
    if (['bill', 'electricity', 'recharge', 'broadband', 'wifi', 'jio', 'airtel', 'vi', 'vodafone', 'bsnl', 'ooredoo', 'power', 'water', 'gas', 'bescom', 'insurance', 'lic'].some(k => lower.includes(k))) return 'Utilities';
    
    // Income
    if (['salary', 'interest', 'dividend', 'cash deposit'].some(k => lower.includes(k))) return 'Other'; // Could be Income type
    
    // Transfers
    if (['transfer', 'sent to'].some(k => lower.includes(k))) return 'Other';
    
    return 'Other';
};

const cleanMerchantName = (raw: string): string => {
    let cleaned = raw.replace(/^(UPI|IMPS|NEFT|RTGS|ATM|POS|VPS|IPS)-?/i, '').trim();
    // Remove common SMS suffixes like "ref", "txn", "val", dates attached to name
    cleaned = cleaned.split(/\s+(?:on|ref|txn|val|dated|info)\s+/i)[0];
    // Remove nonsense if just numbers or too short
    if (/^\d+$/.test(cleaned) || cleaned.length < 2) return "Unknown Merchant";
    if (cleaned.length > 20) cleaned = cleaned.substring(0, 20).trim() + '...';
    return cleaned || "Unknown";
};

export const parseBankingSms = (message: SmsMessage): Partial<Transaction> | null => {
    const body = message.body;
    const sender = message.address;

    // 1. Basic Filter: Must look like a bank transaction
    const isBankSender = isBankSms(sender);
    const hasKeyword = KEYWORDS.some(k => body.toLowerCase().includes(k));
    const hasIgnoreWord = IGNORE_WORDS.some(w => body.toLowerCase().includes(w.toLowerCase()));

    if (hasIgnoreWord) return null;
    if (!isBankSender && !hasKeyword) return null;

    // 2. Extract Amount (Crucial)
    const amountMatch = body.match(PATTERNS.amount);
    if (!amountMatch) return null;
    
    // Remove commas from amount string before parsing
    let amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (isNaN(amount)) return null;

    // 3. Extract Type
    const isCredit = PATTERNS.credit.test(body);
    const isDebit = PATTERNS.debit.test(body);
    // Default to debit if "debited" is present or if ambiguous (spending context usually implies debit)
    // If explicit credit keywords found and NO explicit debit keywords (sometimes messages say "debited for credit card bill"), treat as credit
    const type: 'credit' | 'debit' = (isCredit && !isDebit) ? 'credit' : 'debit';

    // 4. Extract Merchant
    let merchant = 'Unknown';
    
    // Strategy: Look for "at/to merchant", then UPI ID, then Sender Name
    const merchantMatch = body.match(PATTERNS.merchant_at) || body.match(PATTERNS.merchant_to) || body.match(PATTERNS.merchant_via);
    
    if (merchantMatch) {
        merchant = cleanMerchantName(merchantMatch[1]);
    } else if (PATTERNS.upi.test(body)) {
        const upiMatch = body.match(PATTERNS.upi);
        if (upiMatch) merchant = upiMatch[1]; // Use UPI ID as merchant
    } else {
        // Fallback to Bank Name from sender if vague
        merchant = sender.replace(/[0-9-]/g, '');
    }

    // 5. Payment Method
    let payment_method: any = 'Other';
    if (PATTERNS.mode_upi.test(body)) payment_method = 'Person'; // Mapping to Account type
    else if (PATTERNS.mode_card.test(body)) payment_method = 'Credit Card';
    else if (PATTERNS.mode_atm.test(body)) payment_method = 'Cash';
    else if (PATTERNS.mode_netbanking.test(body)) payment_method = 'Bank';

    // 6. Date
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
