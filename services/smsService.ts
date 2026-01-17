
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
            if (hasPermission) {
                resolve(true);
            } else {
                resolve(false);
            }
        }, (err: any) => {
            console.error("Error checking SMS permission", err);
            resolve(false);
        });
      });
  }

  // 2. Check for Capacitor Plugin (SmsInbox) - Fallback
  const capacitorSms = (window as any).Capacitor?.Plugins?.SmsInbox;
  if (capacitorSms) {
      return true; // Assume available, will prompt on use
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
    return true; // Capacitor SmsInbox requests on usage
};

export const readRecentSms = async (limit: number = 200): Promise<SmsMessage[]> => {
  if (!Capacitor.isNativePlatform()) {
    console.log("SMS reading is only available on native Android devices.");
    return [];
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
            const result = await capacitorSms.getAllMessages(filter);
            resolve(result && result.messages ? result.messages : []);
        } catch (err) {
            console.error("Capacitor SmsInbox Error:", err);
            reject(err);
        }
        return;
    }

    resolve([]);
  });
};

// --- Parsing Logic based on ExpensesRepository.kt ---

// Banks commonly used
const BANK_SENDER_IDS = ['QNB', 'QIB', 'CBQ', 'Doha Bank', 'HDFC', 'ICICI', 'SBI', 'AXIS', 'KOTAK', 'PAYTM', 'BOB', 'IDFC', 'PNB', 'UBI', 'CANARA', 'INDUS', 'YES', 'RBL', 'UNION', 'BOI'];
// Keywords identifying transactions
const KEYWORDS = ["purchase", "transaction", "spent", "debited", "charged", "paid", "sent", "withdrawal"];
// Ignore words (OTP, Login, etc)
const IGNORE_WORDS = ["OTP", "login", "bonus", "refund", "verification", "requested", "failed", "declined"];

const isBankSms = (sender: string) => {
    const senderUpper = sender.toUpperCase();
    return BANK_SENDER_IDS.some(bank => senderUpper.includes(bank.toUpperCase())) || /[A-Z]{2}-[A-Z]{6}/.test(senderUpper);
};

const PATTERNS = {
    // Amount: Rs. 1,234.50 or INR 1234 or QAR 123 or USD 123. Matches commas and decimals.
    amount: /(?:Rs\.?|INR|₹|QAR|USD|EUR|GBP)\s*([\d,]+(?:\.\d{1,2})?)/i,
    
    // Debit indicators
    debit: /(?:debited|spent|withdrawn|paid|sent|purchase|transferred\s+to|txn\s+of)/i,
    
    // Credit indicators
    credit: /(?:credited|received|deposited|refund|added|returned)/i,
    
    // Merchant patterns - look for "at/to/via [Merchant]"
    merchant_at: /(?:at|@)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+on|\s+from|\s+date|\s+for|\.|$)/i,
    merchant_to: /(?:to|paid)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+on|\s+from|\s+date|\.|$)/i,
    merchant_via: /(?:via|through)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+on|\s+from|\s+date|\.|$)/i,
    
    // UPI ID Pattern
    upi: /([a-zA-Z0-9.\-_]+@[a-zA-Z]+)/,
    
    // Payment Mode
    mode_upi: /UPI/i,
    mode_card: /card|debit\s+card|credit\s+card/i,
    mode_atm: /atm/i,
    mode_netbanking: /net\s?banking/i,
};

const categorizeMerchant = (merchant: string): Transaction['category'] => {
    const lower = merchant.toLowerCase();
    if (lower.includes('swiggy') || lower.includes('zomato') || lower.includes('food') || lower.includes('restaurant') || lower.includes('cafe') || lower.includes('pizza') || lower.includes('burger') || lower.includes('talabat') || lower.includes('deliveroo')) return 'Food';
    if (lower.includes('uber') || lower.includes('ola') || lower.includes('fuel') || lower.includes('petrol') || lower.includes('metro') || lower.includes('rail') || lower.includes('karwa') || lower.includes('taxi')) return 'Transportation';
    if (lower.includes('amazon') || lower.includes('flipkart') || lower.includes('myntra') || lower.includes('retail') || lower.includes('mart') || lower.includes('shop') || lower.includes('store') || lower.includes('lulu') || lower.includes('carrefour')) return 'Shopping';
    if (lower.includes('netflix') || lower.includes('spotify') || lower.includes('movie') || lower.includes('cinema') || lower.includes('prime') || lower.includes('youtube')) return 'Entertainment';
    if (lower.includes('pharmacy') || lower.includes('med') || lower.includes('hospital') || lower.includes('clinic') || lower.includes('doctor') || lower.includes('lab')) return 'Healthcare';
    if (lower.includes('bill') || lower.includes('electricity') || lower.includes('recharge') || lower.includes('broadband') || lower.includes('wifi') || lower.includes('jio') || lower.includes('airtel') || lower.includes('ooredoo') || lower.includes('vodafone')) return 'Utilities';
    if (lower.includes('salary') || lower.includes('interest')) return 'Other';
    if (lower.includes('transfer') || lower.includes('sent to')) return 'Other';
    return 'Other';
};

const cleanMerchantName = (raw: string): string => {
    let cleaned = raw.replace(/^(UPI|IMPS|NEFT|RTGS|ATM|POS)-?/, '').trim();
    // Remove common SMS suffixes like "ref", "txn", "val", dates attached to name
    cleaned = cleaned.split(/\s+(?:on|ref|txn|val|dated)\s+/i)[0];
    // Remove nonsense if just numbers
    if (/^\d+$/.test(cleaned)) return "Unknown Merchant";
    if (cleaned.length > 25) cleaned = cleaned.substring(0, 25) + '...';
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
    // If it says "spent" or "purchase" or "debited", it's debit
    // Default to debit for safety if ambiguous in a spending context
    const type: 'credit' | 'debit' = isCredit ? 'credit' : 'debit';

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
