import { useEffect, useRef, useState } from 'react';
import { GraduationCap, Loader2, Send, Trash2, Wifi, WifiOff } from 'lucide-react';
import { postBasicChat } from '../services/aiApi';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

const SUGGESTIONS = ['什么是三视图？', '虚线和中心线怎么区分？', '第一角投影是什么？'];
const MAX_HISTORY = 8;

export function BasicTutorPanel({ aiOnline }: { aiOnline: boolean | null }) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || loading) return;
    setInput('');
    setError(null);
    const next: ChatMsg[] = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setLoading(true);
    try {
      const result = await postBasicChat(text, next.slice(-MAX_HISTORY));
      if (result.ok && result.content) {
        setMessages((current) => [...current, { role: 'assistant', content: result.content! }]);
      } else {
        setError(result.error ?? '制图老师暂时不可用，请稍后重试。');
      }
    } catch {
      setError('请求失败，请稍后重试。');
    } finally {
      setLoading(false);
    }
  };

  const online = aiOnline === true;

  return (
    <section className="panel basic-tutor">
      <div className="basic-tutor__heading">
        <div className="basic-tutor__icon"><GraduationCap size={26} /></div>
        <div>
          <span className="example-option__badge">基础知识问答</span>
          <h2>制图老师</h2>
          <p>不用上传题目，也可以直接询问机械制图概念、规范和读图方法。</p>
        </div>
        <span className={`ai-status${online ? ' ai-status--on' : ''}`}>
          {aiOnline === null ? <Loader2 size={12} className="spin" /> : online ? <Wifi size={12} /> : <WifiOff size={12} />}
          {aiOnline === null ? '检测中' : online ? 'Coze 在线' : '未连接'}
        </span>
      </div>

      <div className="ai-chat basic-tutor__chat" ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <div className="basic-tutor__welcome">你好，我是制图老师。你可以从投影基础、图线规范或读图方法开始问我。</div>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`chat-msg chat-msg--${message.role}`}>
            <span className="chat-role">{message.role === 'user' ? '我' : '老师'}</span>
            <div className="chat-bubble">{message.content}</div>
          </div>
        ))}
        {loading && (
          <div className="chat-msg chat-msg--assistant">
            <span className="chat-role">老师</span>
            <div className="chat-bubble"><Loader2 size={14} className="spin" /> 正在思考…</div>
          </div>
        )}
        {error && <div className="chat-error">{error}</div>}
      </div>

      <div className="ai-suggest">
        {SUGGESTIONS.map((suggestion) => (
          <button key={suggestion} className="suggest-chip" type="button" onClick={() => void send(suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>
      <div className="ai-input-row">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="输入一个机械制图知识问题…"
          aria-label="首页制图老师提问输入框"
          disabled={loading}
        />
        <button className="tool-btn tool-btn--primary" type="button" onClick={() => void send()} disabled={loading || !input.trim()} title="发送">
          <Send size={14} />发送
        </button>
        <button className="tool-btn" type="button" onClick={() => { setMessages([]); setError(null); }} title="清空对话">
          <Trash2 size={14} />
        </button>
      </div>
    </section>
  );
}
