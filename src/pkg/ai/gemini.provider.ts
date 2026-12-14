import OpenAI from 'openai';
import type { AIProvider, AIResponse, ChatMessage } from './provider.interface';

/**
 * Google Gemini provider — uses Google's OpenAI-compatible endpoint.
 * No extra SDK needed; reuses the openai package with a custom baseURL.
 * Keys at: https://aistudio.google.com/app/apikey
 * Compatible models: gemini-2.5-flash, gemini-2.0-flash, gemini-1.5-pro, etc.
 */
export class GeminiProvider implements AIProvider {
  private client: OpenAI;
  private model: string;

  constructor(apiKey: string, model: string) {
    this.client = new OpenAI({
      apiKey,
      baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    });
    this.model = model;
  }

  async complete(messages: ChatMessage[], opts: { maxTokens?: number; temperature?: number } = {}): Promise<AIResponse> {
    const res = await this.client.chat.completions.create({
      model: this.model,
      messages,
      max_tokens: opts.maxTokens ?? (Number(process.env.AI_MAX_TOKENS) || 2048),
      temperature: opts.temperature ?? (Number(process.env.AI_TEMPERATURE) || 0.3),
    });

    return {
      text: res.choices[0]?.message?.content ?? '',
      model: res.model,
      tokensUsed: res.usage?.total_tokens,
    };
  }
}
