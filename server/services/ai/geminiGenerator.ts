import { buildPrompt, GenerateInput, GenerateResult, parseJsonArray, QuestionGeneratorInterface } from './QuestionGeneratorInterface';

export class GeminiGenerator implements QuestionGeneratorInterface {
  readonly name = 'gemini';
  async generate(input: GenerateInput): Promise<GenerateResult> {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY absente du serveur');
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const parts: any[] = [{ text: buildPrompt(input) }];
    if (input.pdfBase64) {
      parts.push({ inline_data: { mime_type: 'application/pdf', data: input.pdfBase64 } });
    }
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 8192 },
        }),
      },
    );
    if (!response.ok) throw new Error(`Gemini indisponible (${response.status})`);
    const body = await response.json() as any;
    const text = body?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '';
    const questions = parseJsonArray(text);
    const tokens = Number(body?.usageMetadata?.totalTokenCount || 0);
    return { questions: questions as any, tokens, cost: tokens * 0.00000015 };
  }
}
