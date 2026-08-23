// 千问客户端：通过 OpenAI 兼容接口调用阿里云百炼，密钥只存在于服务端
const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
const DEFAULT_MODEL = 'qwen3.7-flash';
const DEFAULT_VISION_MODEL = 'qwen-vl-max';
const TEXT_TIMEOUT_MS = 60000;
// 识图一次包含两张图片且会串行执行结构解析和候选复核，单次视觉请求不应长期占住整个页面。
const VISION_TIMEOUT_MS = 45000;

export interface QwenEnv {
  apiKey: string;
  baseUrl: string;
  model: string;
  visionModel: string;
}

export function loadQwenEnv(): QwenEnv | null {
  const apiKey = process.env.DASHSCOPE_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.DASHSCOPE_BASE_URL ?? DEFAULT_BASE_URL).trim(),
    model: (process.env.QWEN_MODEL ?? DEFAULT_MODEL).trim(),
    visionModel: (process.env.QWEN_VISION_MODEL ?? DEFAULT_VISION_MODEL).trim(),
  };
}

export class QwenError extends Error {}

export interface VisionImage {
  mimeType: string;
  data: Buffer;
}

/** 调用千问对话补全，返回文本内容；失败抛出 QwenError */
export async function chatCompletion(env: QwenEnv, systemPrompt: string, userContent: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TEXT_TIMEOUT_MS);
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

/** 调用兼容 OpenAI 多模态消息格式的千问视觉模型。 */
export async function visionCompletion(
  env: QwenEnv,
  systemPrompt: string,
  userText: string,
  images: readonly VisionImage[],
): Promise<string> {
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: userText }];
  for (const image of images) {
    content.push({
      type: 'image_url',
      image_url: { url: `data:${image.mimeType};base64,${image.data.toString('base64')}` },
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VISION_TIMEOUT_MS);
  try {
    const res = await fetch(`${env.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.apiKey}`,
      },
      body: JSON.stringify({
        model: env.visionModel,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content },
        ],
        temperature: 0.1,
        max_tokens: 700,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new QwenError(`千问视觉接口返回 ${res.status}${body ? `：${body.slice(0, 200)}` : ''}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const result = data.choices?.[0]?.message?.content?.trim();
    if (!result) throw new QwenError('千问视觉模型返回内容为空');
    return result;
  } catch (error) {
    if (error instanceof QwenError) throw error;
    if (error instanceof Error && error.name === 'AbortError') throw new QwenError('千问视觉请求超时');
    throw new QwenError(`千问视觉请求失败：${error instanceof Error ? error.message : '未知错误'}`);
  } finally {
    clearTimeout(timer);
  }
}
