import crypto from 'node:crypto';
import { config } from '../config.js';

export interface RazorpayOrderIntent {
  provider: string;
  provider_order_id: string;
  amount_paise: number;
  currency: string;
  upi_intent_uri: string;
  key_id: string;
  sandbox_mode: boolean;
}

export async function createUpiPaymentIntent(
  orderNumber: string,
  amountInr: number,
  storeName: string
): Promise<RazorpayOrderIntent> {
  const amountPaise = Math.round(amountInr * 100);

  if (config.razorpayKeyId && config.razorpayKeySecret) {
    const basicAuth = Buffer.from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: orderNumber,
      }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { id: string };
      return {
        provider: 'razorpay',
        provider_order_id: data.id,
        amount_paise: amountPaise,
        currency: 'INR',
        upi_intent_uri: `upi://pay?pa=voicekirana@razorpay&pn=${encodeURIComponent(storeName)}&am=${amountInr.toFixed(2)}&cu=INR&tn=${encodeURIComponent(orderNumber)}`,
        key_id: config.razorpayKeyId,
        sandbox_mode: true,
      };
    }
  }

  const sandboxOrderId = `order_rzp_${crypto.randomBytes(6).toString('hex')}`;
  return {
    provider: 'razorpay_sandbox',
    provider_order_id: sandboxOrderId,
    amount_paise: amountPaise,
    currency: 'INR',
    upi_intent_uri: `upi://pay?pa=kirana@okicici&pn=${encodeURIComponent(storeName)}&am=${amountInr.toFixed(2)}&cu=INR&tn=${encodeURIComponent(orderNumber)}`,
    key_id: 'rzp_test_voicekirana',
    sandbox_mode: true,
  };
}

export function verifySandboxUpiSignature(
  providerOrderId: string,
  providerPaymentId: string,
  signature?: string
): boolean {
  if (!config.razorpayKeySecret || !signature) {
    return Boolean(providerOrderId && providerPaymentId);
  }
  const expected = crypto
    .createHmac('sha256', config.razorpayKeySecret)
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest('hex');
  return expected === signature;
}
