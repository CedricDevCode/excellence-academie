import { QuestionGeneratorInterface } from './QuestionGeneratorInterface';
import { OllamaGenerator } from './ollamaGenerator';
import { GeminiGenerator } from './geminiGenerator';
import { ClaudeGenerator } from './claudeGenerator';

export function getGenerator(): QuestionGeneratorInterface {
  const provider = (process.env.AI_PROVIDER || 'ollama').toLowerCase();
  if (provider === 'gemini') return new GeminiGenerator();
  if (provider === 'claude' || provider === 'anthropic') return new ClaudeGenerator();
  return new OllamaGenerator();
}

export * from './QuestionGeneratorInterface';
