import { Agent } from '@mastra/core/agent';

/**
 * Registered so the Mastra process hosts a DeepSeek tutor.
 * Production chat traffic uses POST /v1/chat/stream, which preserves the
 * existing SheyonAI SSE contract for every subject.
 */
export const sheyonTutorAgent = new Agent({
  id: 'sheyon-tutor',
  name: 'Sheyon Tutor',
  instructions:
    'You are SheyonAI, an education tutor. Follow the learner subject, level, and mode. Keep answers accurate and teach step by step.',
  model: 'deepseek/deepseek-chat',
});
