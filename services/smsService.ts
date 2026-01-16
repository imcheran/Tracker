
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

  return new Promise((resolve) => {
    const sms = window.SMS;
    if (!sms) {
        console.warn("Cordova SMS plugin not found (window.SMS is undefined).");
        resolve(false);
        return;
    }

    sms.hasPermission((hasPermission: boolean) => {
        if (hasPermission) {
            resolve(true);
        } else {
            console.log("Requesting SMS Permission...");
            sms.requestPermission(() => {
                console.log("SMS Permission granted");
                resolve(true);
            }, (err: any) => {
                console.error("SMS Permission denied", err);
                resolve(false);
            });
        }
    }, (err: any) => {
        console.error("Error checking SMS permission", err);
        // Attempt to request anyway as fallback
        sms.requestPermission(() => resolve(true), () => resolve(false));
    });
  });
};

export const readRecentSms = async (limit: number = 100): Promise<SmsMessage[]> => {
  if (!Capacitor.isNativePlatform()) {
    console.log("SMS reading is only available on native Android devices.");
    return [];
  }

  // Explicitly check/request permission before reading
  const hasPermission = await checkSmsPermission();
  if (!hasPermission) {
      throw new Error("SMS_PERMISSION_DENIED");
  }

  return new Promise((resolve, reject) => {
    const sms = window.SMS;
    if (sms) {
      const filter = {
        box: 'inbox',
        indexFrom: 0,
        maxCount: limit,
      };
      
      sms.listSMS(filter, (data: any) => {
           resolve(Array.isArray(data) ? data : []);
      }, (err: any) => {
           console.error("SMS Plugin Error:", err);
           reject(err);
      });
    } else {
        console.warn("SMS Plugin not installed.");
        resolve([]);
    }
  });
};

// Regex Patterns for Indian Banking SMS
const PATTERNS = {
    debit: /debited|spent|withdrawn|paid|sent|purchase/i,
    credit: /credited|received|deposited|refund/i,
    amount: /(?:Rs\.?|INR|₹)\s*([\d,]+\.?\d*)/i,
    account: /[Xx]*(\d{4})/,
    merchant: /(?:at|to|via|info:)\s+([A-Za-z0-9\s&-\.]+?)(?:\s+on|\s+from|\s+date|\.|$)/i,
    upi: /([a-zA-Z0-9.\-_]+@[a-zA-Z]+)/
};

const BANK_SENDER_IDS = ['HDFC', 'ICICI', 'SBI', 'AXIS', 'KOTAK', 'PAYTM', 'BOB', 'IDFC', 'PNB'];

const isBankSms = (sender: string) => {
    return BANK_SENDER_IDS.some(bank => sender.toUpperCase().includes(bank));
};

const categorizeMerchant = (merchant: string): Transaction['category'] => {
    const lower = merchant.toLowerCase();
    if (lower.includes('swiggy') || lower.includes('zomato') || lower.includes('food') || lower.includes('restaurant') || lower.includes('cafe')) return 'Food';
    if (lower.includes('uber') || lower.includes('ola') || lower.includes('fuel') || lower.includes('petrol') || lower.includes('metro')) return 'Transport';
    if (lower.includes('amazon') || lower.includes('flipkart') || lower.includes('myntra') || lower.includes('retail') || lower.includes('mart')) return 'Shopping';
    if (lower.includes('netflix') || lower.includes('spotify') || lower.includes('movie') || lower.includes('cinema')) return 'Entertainment';
    if (lower.includes('pharmacy') || lower.includes('med') || lower.includes('hospital') || lower.includes('clinic')) return 'Health';
    if (lower.includes('bill') || lower.includes('electricity') || lower.includes('recharge') || lower.includes('broadband')) return 'Bills';
    return 'Other';
};

export const parseBankingSms = (message: SmsMessage): Partial<Transaction> | null => {
    const body = message.body;
    
    // 1. Filter non-transactional messages
    if (!PATTERNS.debit.test(body) && !PATTERNS.credit.test(body)) return null;
    if (!PATTERNS.amount.test(body)) return null;

    // 2. Extract Type
    const type: 'credit' | 'debit' = PATTERNS.credit.test(body) ? 'credit' : 'debit';

    // 3. Extract Amount
    const amountMatch = body.match(PATTERNS.amount);
    if (!amountMatch) return null;
    const amount = parseFloat(amountMatch[1].replace(/,/g, ''));
    if (isNaN(amount)) return null;

    // 4. Extract Merchant
    let merchant = 'Unknown';
    const merchantMatch = body.match(PATTERNS.merchant);
    if (merchantMatch) {
        merchant = merchantMatch[1].trim();
    } else if (PATTERNS.upi.test(body)) {
        merchant = body.match(PATTERNS.upi)?.[1] || 'UPI Transfer';
    } else {
        merchant = isBankSms(message.address) ? 'Bank Transaction' : 'Unknown Payment';
    }

    // Clean up merchant name
    merchant = merchant.replace(/^(UPI|IMPS|NEFT|RTGS|ATM)-?/, '').trim();
    if (merchant.length > 20) merchant = merchant.substring(0, 20) + '...';

    // 5. Date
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
        payment_method: body.toLowerCase().includes('upi') ? 'UPI' : 'Card',
        raw_sms: body,
        createdAt: date
    };
};
