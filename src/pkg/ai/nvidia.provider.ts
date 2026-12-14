import OpenAI from 'openai';
import type { AIProvider, AIResponse, ChatMessage } from './provider.interface';

/**
 * NVIDIA NIM provider — uses the OpenAI-compatible /v1/chat/completions endpoint.
 * Free-tier models: meta/llama-3.3-70b-instruct, mistralai/mistral-large-2-instruct, etc.
 * Keys at: https://build.nvidia.com
 */
export class NvidiaProvider implements AIProvider {
  private client: OpenAI;
  private model: string;

  constructor(apiKey: string, model: string, baseURL: string) {
    this.client = new OpenAI({ apiKey, baseURL });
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
