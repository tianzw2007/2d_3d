// AI 辅导面板：百炼负责诊断讲解，Coze 智能体负责“问老师”对话。
import { useEffect, useRef, useState } from 'react';
import { Send, RotateCcw, Trash2, Loader2, Wifi, WifiOff } from 'lucide-react';
import type { DiagnosticItem, DrawingLine, GradeResult, Question } from '../types/drawing';
import { postChat, postExplain } from '../services/aiApi';

interface Props {
  question: Question;
  aiOnline: boolean | null;
  gradeResult: GradeResult | null;
  submitted: boolean;
  studentLines: DrawingLine[];
  selectedFeatureId: string | null;
  activeDiagnostic: DiagnosticItem | null;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

type ChatMode = 'general' | 'socratic';

const MAX_HISTORY = 8;

// 苏格拉底模式的快捷提问
const socraticPrompts = ['给我第一步提示', '再提示一步', '关键位置在哪里？'];

export function AiTutorPanel(props: Props) {
  const {
    question,
    aiOnline,
    gradeResult,
    submitted,
    studentLines,
    selectedFeatureId,
    activeDiagnostic,
  } = props;

  const [explanation, setExplanation] = useState<string | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainFallback, setExplainFallback] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<ChatMode>('general');
  const socraticCount = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);

  // 提交后自动生成个性化讲解
  useEffect(() => {
    if (submitted && gradeResult && explanation === null && !explainLoading) {
      void loadExplanation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted, gradeResult]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, explanation]);

  const loadExplanation = async () => {
    setExplainLoading(true);
    setExplainFallback(false);
    try {
      const res = await postExplain({
        questionId: question.id,
        title: question.title,
        projectionMethod: question.projectionMethod,
        targetView: question.targetView,
        maxScore: question.maxScore,
        knowledgePoints: question.knowledgePoints,
        score: gradeResult?.score ?? 0,
        diagnostics: gradeResult?.diagnostics ?? [],
        studentLineSummary: summarizeLines(studentLines),
        selectedFeatureId: activeDiagnostic?.featureId ?? selectedFeatureId,
      });
      if (res.ok && res.content) {
        setExplanation(res.content);
      } else {
        setExplanation(localExplanation());
        setExplainFallback(true);
      }
    } catch {
      setExplanation(localExplanation());
      setExplainFallback(true);
    } finally {
      setExplainLoading(false);
    }
  };

  const localExplanation = (): string => {
    const diag = gradeResult?.diagnostics[0];
    if (diag && question.localDemoExplanations[diag.code]) {
      return question.localDemoExplanations[diag.code];
    }
    return question.localDemoExplanations.all_correct ?? '本题判题完成，请结合诊断结果继续检查投影关系。';
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || chatLoading) return;
    setInput('');
    setChatError(null);
    const next: ChatMsg[] = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setChatLoading(true);
    if (chatMode === 'socratic') socraticCount.current += 1;
    try {
      const res = await postChat({
        questionId: question.id,
        title: question.title,
        projectionMethod: question.projectionMethod,
        targetView: question.targetView,
        maxScore: question.maxScore,
        knowledgePoints: question.knowledgePoints,
        viewsSummary: summarizeViews(),
        studentLineSummary: summarizeLines(studentLines),
        grade: submitted && gradeResult
          ? { score: gradeResult.score, diagnostics: gradeResult.diagnostics }
          : null,
        selectedFeatureId: activeDiagnostic?.featureId ?? selectedFeatureId,
        history: next.slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content })),
        question: text,
        mode: chatMode,
      });
      const answer = res.ok && res.content
        ? res.content
        : chatMode === 'socratic'
          ? localSocraticHint()
          : fallbackTip(res.error);
      setMessages((m) => [...m, { role: 'assistant', content: answer }]);
    } catch {
      setChatError('请求失败，请重试。');
    } finally {
      setChatLoading(false);
    }
  };

  /** 切换教学模式：切换时清空对话与分级进度 */
  const switchMode = (m: ChatMode) => {
    if (m === chatMode) return;
    setChatMode(m);
    setMessages([]);
    setChatError(null);
    socraticCount.current = 0;
  };

  /** Coze 不可用时的本地苏格拉底回退：按数据包 hints 分级递进 */
  const localSocraticHint = (): string => {
    const hints = question.hints;
    if (hints.length === 0) return fallbackTip();
    const idx = Math.min(socraticCount.current - 1, hints.length - 1);
    const h = hints[idx];
    return `【分级提示 ${idx + 1}/${hints.length}】${h.title}：${h.text}`;
  };

  /** 按失败原因给出可读提示，避免一律显示"不可用" */
  const fallbackTip = (err?: string): string => {
    if (err && err.includes('未配置')) return '当前未连接 Coze 制图老师，已使用本地提示。';
    if (err && err.includes('超时')) return 'Coze 制图老师响应超时，请稍后重试，或先继续绘图。';
    if (err) return `Coze 制图老师暂时不可用：${err}。可稍后重试。`;
    return 'Coze 制图老师暂时不可用，请稍后重试，或先使用本地提示。';
  };

  const summarizeViews = (): Record<string, string[]> =>
    Object.fromEntries(
      Object.entries(question.givenViews).map(([view, entities]) => [
        view,
        (entities ?? []).map((e) => {
          const geom = e.type === 'circle'
            ? [e.center, e.radius]
            : e.type === 'curve' || e.type === 'polyline' || e.type === 'spline'
              ? e.points
              : e.type === 'line'
                ? [e.start, e.end]
                : e.type === 'arc'
                  ? [e.center, e.radius, e.startAngleDeg, e.endAngleDeg]
                  : e.type === 'ellipse'
                    ? [e.center, e.radiusX, e.radiusY, e.rotationDeg]
                    : [...e.position];
          const lineType = 'lineType' in e ? e.lineType : 'visible';
          return `${e.id}:${lineType}@${JSON.stringify(geom)}`;
        }),
      ]),
    );

  const online = aiOnline === true;

  return (
    <div className="ai-panel">
      <div className="panel-title">
        问老师
        <span className={`ai-status${online ? ' ai-status--on' : ''}`}>
          {aiOnline === null ? <Loader2 size={12} className="spin" /> : online ? <Wifi size={12} /> : <WifiOff size={12} />}
          {aiOnline === null ? '检测中' : online ? 'Coze 制图老师在线' : '问老师未连接'}
        </span>
      </div>

      <div className="ai-mode" role="tablist" aria-label="问答模式">
        <button
          role="tab"
          aria-selected={chatMode === 'general'}
          className={`ai-mode__btn${chatMode === 'general' ? ' ai-mode__btn--active' : ''}`}
          onClick={() => switchMode('general')}
        >
          普通问答
        </button>
        <button
          role="tab"
          aria-selected={chatMode === 'socratic'}
          className={`ai-mode__btn${chatMode === 'socratic' ? ' ai-mode__btn--active' : ''}`}
          onClick={() => switchMode('socratic')}
        >
          苏格拉底提示
        </button>
      </div>
      {chatMode === 'socratic' && (
        <p className="ai-mode__tip">
          苏格拉底模式下，AI 不会直接给答案，而是逐级提问引导你完成这道题。
        </p>
      )}

      {!submitted ? (
        <p className="panel-empty">
          提交答案后，这里会根据判题结果生成个性化讲解。也可以现在就提问投影关系。
        </p>
      ) : explainLoading ? (
        <div className="ai-loading"><Loader2 size={16} className="spin" />正在生成讲解…</div>
      ) : explanation ? (
        <div className="ai-explanation">
          {explainFallback && (
        <div className="ai-fallback-tip">智能讲解暂时不可用，已显示本地演示讲解。</div>
          )}
          <p>{explanation}</p>
        </div>
      ) : null}

      <div className="ai-chat" ref={listRef} aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`chat-msg chat-msg--${m.role}`}>
            <span className="chat-role">{m.role === 'user' ? '我' : '老师'}</span>
            <div className="chat-bubble">{m.content}</div>
          </div>
        ))}
        {chatLoading && (
          <div className="chat-msg chat-msg--assistant">
            <span className="chat-role">老师</span>
            <div className="chat-bubble"><Loader2 size={14} className="spin" /> 正在思考…</div>
          </div>
        )}
        {chatError && <div className="chat-error">{chatError}</div>}
      </div>

      <div className="ai-suggest">
        {chatMode === 'socratic'
          ? socraticPrompts.map((q) => (
              <button key={q} className="suggest-chip" onClick={() => { setInput(q); }}>
                {q}
              </button>
            ))
          : question.suggestedQuestions.map((q) => (
              <button key={q} className="suggest-chip" onClick={() => { setInput(q); }}>
                {q}
              </button>
            ))}
      </div>

      <div className="ai-input-row">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend(); } }}
          placeholder="输入关于投影关系的问题…"
          aria-label="提问输入框"
          disabled={chatLoading}
        />
        <button className="tool-btn tool-btn--primary" onClick={() => void handleSend()} disabled={chatLoading || !input.trim()} title="发送">
          <Send size={14} />
        </button>
        <button className="tool-btn" onClick={() => setMessages([])} title="清空对话">
          <Trash2 size={14} />
        </button>
        <button className="tool-btn" onClick={() => { void loadExplanation(); }} title="重新生成讲解">
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
}

function summarizeLines(lines: DrawingLine[]): string {
  return lines
    .map((l) => `${l.lineType}[${l.start[0]},${l.start[1]}]->[${l.end[0]},${l.end[1]}]`)
    .join('; ');
}
