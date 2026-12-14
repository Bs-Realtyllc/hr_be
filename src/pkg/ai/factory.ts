import type { AIProvider } from './provider.interface';
import { NvidiaProvider } from './nvidia.provider';
import { OpenAIProvider } from './openai.provider';
import { GeminiProvider } from './gemini.provider';

/**
 * Returns the AI provider configured via .env.
 * To swap providers: change AI_PROVIDER + AI_API_KEY + AI_MODEL — no code change needed.
 *
 * Supported:
 *   gemini   — Google Gemini (default; keys at aistudio.google.com)
 *   nvidia   — NVIDIA NIM free tier (keys at build.nvidia.com)
 *   openai   — OpenAI GPT-4o etc.
 */
export function createAIProvider(): AIProvider {
  const provider = (process.env.AI_PROVIDER ?? 'gemini').toLowerCase();

  switch (provider) {
    case 'gemini':
      return new GeminiProvider(
        process.env.AI_API_KEY ?? '',
        process.env.AI_MODEL ?? 'gemini-2.5-flash',
      );

    case 'nvidia':
      return new NvidiaProvider(
        process.env.AI_API_KEY ?? '',
        process.env.AI_MODEL ?? 'meta/llama-3.3-70b-instruct',
        process.env.AI_BASE_URL ?? 'https://integrate.api.nvidia.com/v1',
      );

    case 'openai':
      return new OpenAIProvider(
        process.env.AI_API_KEY ?? '',
        process.env.AI_MODEL ?? 'gpt-4o',
      );

    default:
      throw new Error(
        `Unknown AI_PROVIDER "${provider}". Supported values: gemini, nvidia, openai`,
      );
  }
}
