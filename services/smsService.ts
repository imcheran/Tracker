
import { Capacitor } from '@capacitor/core';

// Interface matching capacitor-sms-inbox plugin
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
  // In a real native app, we would use a plugin to check/request permission.
  // Example for android-permissions plugin:
  // const { AndroidPermissions } = Plugins;
  // const result = await AndroidPermissions.checkPermission(AndroidPermissions.PERMISSION.READ_SMS);
  // return result.hasPermission;
  
  // For this web-based simulation/hybrid structure:
  if (!Capacitor.isNativePlatform()) return false;
  return true; // Assume permission logic is handled by the plugin call or OS prompt
};

export const readRecentSms = async (limit: number = 20): Promise<SmsMessage[]> => {
  if (!Capacitor.isNativePlatform()) {
    console.log("SMS reading is only available on native Android devices.");
    return [];
  }

  try {
    // Attempt to access a generic window plugin object (common in Cordova/Capacitor hybrids)
    // If the user has installed 'capacitor-sms-inbox' or 'cordova-plugin-sms'
    const smsPlugin = (window as any).SMS || (window as any).Capacitor?.Plugins?.SmsInbox;

    if (smsPlugin) {
      return new Promise((resolve, reject) => {
        const filter = {
          box: 'inbox',
          indexFrom: 0,
          maxCount: limit,
        };
        
        // Handling common plugin signatures
        if (smsPlugin.listSMS) {
             smsPlugin.listSMS(filter, (data: any) => {
                 resolve(Array.isArray(data) ? data : []);
             }, (err: any) => {
                 console.error("SMS Plugin Error:", err);
                 resolve([]);
             });
        } else if (smsPlugin.getAllMessages) {
             smsPlugin.getAllMessages(filter).then((res: any) => {
                 resolve(res && res.messages ? res.messages : []);
             }).catch((err: any) => {
                 console.error("SMS Plugin Error:", err);
                 resolve([]);
             });
        } else {
            console.warn("SMS Plugin found but method not recognized.");
            resolve([]);
        }
      });
    } else {
        console.warn("SMS Plugin not installed.");
        return [];
    }
  } catch (error) {
    console.error("Error reading SMS:", error);
    return [];
  }
};
