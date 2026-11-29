import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { rateLimit } from '../middleware/rateLimit.js';
import { optionalAuth } from '../middleware/auth.js';
import { transcribeAudioBuffer } from '../services/stt.js';
import { parseTranscriptToItems } from '../services/parser.js';
import { generateBudgetPlan } from '../services/budget.js';

const router = Router();
// Memory-only storage: raw audio is never persisted to disk for user privacy.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const aiLimiter = rateLimit({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'ai-voice' });

router.post('/transcribe', optionalAuth, aiLimiter, upload.single('audio'), async (req, res) => {
  try {
    const language = typeof req.body?.language === 'string' ? req.body.language : 'hi-en';
    const transcriptHint = typeof req.body?.transcript_hint === 'string' ? req.body.transcript_hint : undefined;
    const result = await transcribeAudioBuffer(
      req.file?.buffer,
      req.file?.mimetype || 'audio/webm',
      language,
      transcriptHint
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Transcription failed', message: String(err) });
  }
});

router.post('/parse', optionalAuth, aiLimiter, async (req, res) => {
  const schema = z.object({
    transcript: z.string().min(1).max(2000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a transcript to parse.' });
    return;
  }

  try {
    const result = await parseTranscriptToItems(parsed.data.transcript);
    res.json({
      transcript: parsed.data.transcript,
      provider: result.provider,
      items: result.items,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to parse transcript', message: String(err) });
  }
});

router.post('/budget-plan', optionalAuth, aiLimiter, (req, res) => {
  const schema = z.object({
    prompt: z.string().min(2).max(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a budget request (e.g. "Rs 1500 mein mahine ka rashan").' });
    return;
  }
  const plan = generateBudgetPlan(parsed.data.prompt);
  res.json(plan);
});

export default router;
