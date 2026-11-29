import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'voice-kirana-dev-secret-change-in-production',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  sqlitePath: process.env.SQLITE_PATH
    ? path.resolve(process.cwd(), process.env.SQLITE_PATH)
    : path.resolve(__dirname, '../../data/voice_kirana.db'),
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  sttProvider: (process.env.STT_PROVIDER || 'local-whisper') as 'local-whisper' | 'openai' | 'sarvam' | 'google' | 'mock',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  sarvamApiKey: process.env.SARVAM_API_KEY || '',
  googleSttApiKey: process.env.GOOGLE_STT_API_KEY || '',
  llmProvider: (process.env.LLM_PROVIDER || 'local') as 'openai' | 'gemini' | 'local',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  mockOtpEnabled: process.env.MOCK_OTP_ENABLED ? process.env.MOCK_OTP_ENABLED === 'true' : (process.env.NODE_ENV || 'development') !== 'production',
  mockOtpCode: process.env.MOCK_OTP_CODE || '123456',
  autoApproveShopkeepers: process.env.AUTO_APPROVE_SHOPKEEPERS === 'true',
  smsProvider: (process.env.SMS_PROVIDER || 'mock') as 'mock' | 'twilio' | 'msg91',
};
