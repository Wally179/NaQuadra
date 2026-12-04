// ============================================================
// Na Quadra — Config: AI Pre-game Analysis (Groq)
// ============================================================
import { registerAs } from '@nestjs/config';

export default registerAs('ai', () => ({
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
  groqBaseUrl: process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
  analysisTtlHours: Math.max(1, parseInt(process.env.AI_ANALYSIS_TTL_HOURS || '3', 10) || 3),
}));
