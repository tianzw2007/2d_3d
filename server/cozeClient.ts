const DEFAULT_BASE_URL = 'https://api.coze.cn';
const TIMEOUT_MS = 60000;

export interface CozeEnv {
  apiToken: string;
  baseUrl: string;
  botId: string;
}

export function loadCozeEnv(): CozeEnv | null {
  const apiToken = process.env.COZE_API_TOKEN?.trim();
  const botId = process.env.COZE_BOT_ID?.trim();
  if (!apiToken || !botId) return null;
  return {
    apiToken,
    botId,
    baseUrl: (process.env.COZE_BASE_URL ?? DEFAULT_BASE_URL).trim().replace(/\/$/, ''),
  };
}

export class CozeError extends Error {}

interface CozeSseMessage {
  role?: string;
  type?: string;
  content?: string;
  last_error?: { msg?: string };
  code?: number;
  msg?: string;
}

/**
 * 从 Coze SSE 响应中提取最终回答。优先使用 message.completed，
 * 兼容只返回增量片段的响应。
 */
export function parseCozeSse(raw: string): string {
  let completedAnswer = '';
  let deltaAnswer = '';
  let failureMessage = '';

  for (const block of raw.replace(/\r\n/g, '\n').split(/\n\n+/)) {
    const lines = block.split('\n');
    const event = lines.find((line) => line.startsWith('event:'))?.slice(6).trim() ?? '';
    const dataText = lines
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n')
      .trim();
    if (!dataText || dataText === '[DONE]') continue;

    let data: CozeSseMessage;
    try {
      data = JSON.parse(dataText) as CozeSseMessage;
    } catch {
      continue;
    }

    if (event === 'conversation.message.delta' && data.role === 'assistant' && data.type === 'answer') {
      deltaAnswer += data.content ?? '';
    }
    if (event === 'conversation.message.completed' && data.role === 'assistant' && data.type === 'answer') {
      completedAnswer = data.content?.trim() ?? completedAnswer;
    }
    if (event === 'conversation.chat.failed' || event === 'error') {
      failureMessage = data.last_error?.msg ?? data.msg ?? failureMessage;
    }
  }

  const answer = completedAnswer || deltaAnswer.trim();
  if (answer) return answer;
  if (failureMessage) throw new CozeError(`Coze 智能体执行失败：${failureMessage}`);
  throw new CozeError('Coze 智能体未返回有效回答');
}

/** 调用已发布的 Coze 智能体；使用 SSE 避免依赖历史消息读取权限。 */
export async function cozeChatCompletion(
  env: CozeEnv,
  userContent: string,
  userId = 'mechanical-drawing-web',
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${env.baseUrl}/v3/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        Authorization: `Bearer ${env.apiToken}`,
      },
      body: JSON.stringify({
        bot_id: env.botId,
        user_id: userId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64),
        stream: true,
        auto_save_history: false,
        additional_messages: [
          { role: 'user', content: userContent, content_type: 'text' },
        ],
      }),
      signal: controller.signal,
    });
    const body = await response.text();
    if (!response.ok) {
      throw new CozeError(`Coze 接口返回 ${response.status}${body ? `：${body.slice(0, 300)}` : ''}`);
    }
    return parseCozeSse(body);
  } catch (error) {
    if (error instanceof CozeError) throw error;
    if (error instanceof Error && error.name === 'AbortError') throw new CozeError('Coze 智能体请求超时');
    throw new CozeError(`Coze 智能体请求失败：${error instanceof Error ? error.message : '未知错误'}`);
  } finally {
    clearTimeout(timer);
  }
}
