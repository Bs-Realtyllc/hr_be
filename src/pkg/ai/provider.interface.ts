export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIResponse {
  text: string;
  model: string;      // actual model echoed back — stored for audit
  tokensUsed?: number;
}

export interface AIProvider {
  complete(
    messages: ChatMessage[],
    opts?: { maxTokens?: number; temperature?: number },
  ): Promise<AIResponse>;
}
