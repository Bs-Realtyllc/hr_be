import OpenAI from 'openai';
import type { AIProvider, AIResponse, ChatMessage } from './provider.interface';

/**
 * OpenAI provider — GPT-4o, GPT-4o-mini, etc.
 * Set AI_PROVIDER=openai, AI_API_KEY=sk-..., AI_MODEL=gpt-4o
 */
export class OpenAIProvider implements AIProvider {
  private client: OpenAI;
  private model: string;

  constructor(apiKey: string, model: string) {
    this.client = new OpenAI({ apiKey });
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
