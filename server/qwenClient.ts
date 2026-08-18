// 千问客户端：通过 OpenAI 兼容接口调用阿里云百炼，密钥只存在于服务端
const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const DEFAULT_MODEL = 'qwen3.7-flash';
const TIMEOUT_MS = 60000;

export interface QwenEnv {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export function loadQwenEnv(): QwenEnv | null {
  const apiKey = process.env.DASHSCOPE_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.DASHSCOPE_BASE_URL ?? DEFAULT_BASE_URL).trim(),
    model: (process.env.QWEN_MODEL ?? DEFAULT_MODEL).trim(),
  };
}

export class QwenError extends Error {}

/** 调用千问对话补全，返回文本内容；失败抛出 QwenError */
export async function chatCompletion(env: QwenEnv, systemPrompt: string, userContent: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${env.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.apiKey}`,
      },
      body: JSON.stringify({
        model: env.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        temperature: 0.5,
        max_tokens: 800,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new QwenError(`千问接口返回 ${res.status}${body ? `：${body.slice(0, 200)}` : ''}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new QwenError('千问返回内容为空');
    return content;
  } catch (e) {
    if (e instanceof QwenError) throw e;
    if (e instanceof Error && e.name === 'AbortError') throw new QwenError('千问请求超时');
    throw new QwenError(`千问请求失败：${e instanceof Error ? e.message : '未知错误'}`);
  } finally {
    clearTimeout(timer);
  }
}
