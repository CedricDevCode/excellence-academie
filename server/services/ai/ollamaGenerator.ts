import { buildPrompt, GenerateInput, GenerateResult, parseJsonArray, QuestionGeneratorInterface } from './QuestionGeneratorInterface';

export class OllamaGenerator implements QuestionGeneratorInterface {
  readonly name = 'ollama';
  async generate(input: GenerateInput): Promise<GenerateResult> {
    const base = process.env.OLLAMA_URL || 'http://localhost:11434';
    const model = process.env.OLLAMA_MODEL || 'llama3.1';
    const response = await fetch(`${base}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: buildPrompt(input), format: 'json', stream: false }),
    });
    if (!response.ok) throw new Error(`Ollama indisponible (${response.status}). Lancez Ollama ou définissez AI_PROVIDER=gemini.`);
    const body = await response.json() as { response?: string; eval_count?: number };
    const questions = parseJsonArray(body.response || '');
    return { questions: questions as any, tokens: body.eval_count || 0, cost: 0 };
  }
}
