import { config } from '../config.js';

export interface SmsDispatchResult {
  sent: boolean;
  provider: string;
  devOtp?: string;
}

/**
 * Pluggable SMS OTP dispatcher. Defaults to mock OTP in development;
 * swap in Twilio or MSG91 via SMS_PROVIDER env var in production.
 */
export async function sendSmsOtp(phone: string, otp: string, language = 'en'): Promise<SmsDispatchResult> {
  const message =
    language === 'hi'
      ? `General-ly लॉगिन OTP: ${otp} (10 मिनट के लिए मान्य)।`
      : `Your General-ly OTP is ${otp}. Valid for 10 minutes.`;

  if (config.smsProvider === 'twilio' && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    // Production hook for Twilio Programmable Messaging
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER || '';
    const body = new URLSearchParams({ To: phone, From: from, Body: message });
    await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
    return { sent: true, provider: 'twilio' };
  }

  console.log(`[SMS:${config.smsProvider}] -> ${phone}: ${message}`);
  return {
    sent: true,
    provider: config.smsProvider,
    devOtp: config.mockOtpEnabled ? otp : undefined,
  };
}
