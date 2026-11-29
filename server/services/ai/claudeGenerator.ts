import { buildPrompt, GenerateInput, GenerateResult, parseJsonArray, QuestionGeneratorInterface } from './QuestionGeneratorInterface';

export class ClaudeGenerator implements QuestionGeneratorInterface {
  readonly name = 'claude';
  async generate(input: GenerateInput): Promise<GenerateResult> {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) throw new Error('ANTHROPIC_API_KEY absente du serveur');
    const model = process.env.CLAUDE_MODEL || 'claude-3-5-haiku-latest';
    const content: any[] = [{ type: 'text', text: buildPrompt(input) }];
    if (input.pdfBase64) {
      content.push({
        type: 'document',
        source: { type: 'base64', media_type: 'application/pdf', data: input.pdfBase64 },
      });
    }
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model, max_tokens: 8192, messages: [{ role: 'user', content }] }),
    });
    if (!response.ok) throw new Error(`Claude indisponible (${response.status})`);
    const body = await response.json() as any;
    const text = (body?.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    const questions = parseJsonArray(text);
    const tokens = Number(((body?.usage?.input_tokens || 0) + (body?.usage?.output_tokens || 0)));
    return { questions: questions as any, tokens, cost: tokens * 0.000001 };
  }
}
