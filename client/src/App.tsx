// 主应用：三栏布局 + 状态管理 + 快捷键 + 判题 + 2D/3D 联动
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, RotateCcw, Send, GitBranch, CheckCircle2, Box, GraduationCap, Stethoscope } from 'lucide-react';
import type { DiagnosticItem, DrawingEntity, DrawingLine, GradeResult, Question, ToolName, ViewName } from './types/drawing';
import { defaultQuestionPackage, getQuestionPackage, getQuestionPackageForViews, isTwoViewPairSupported, supportedGivenPairs, questionCatalog } from './data/questionCatalog';
import { gradeEntities } from './geometry/gradeDrawing';
import { DrawingCanvas } from './components/DrawingCanvas';
import { ModelViewer } from './components/ModelViewer';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { AiTutorPanel } from './components/AiTutorPanel';
import { PhotoUploadPanel } from './components/PhotoUploadPanel';
import { BasicTutorPanel } from './components/BasicTutorPanel';
import { getHealth } from './services/aiApi';

type RightTab = 'model' | 'diagnosis' | 'ai';
const VIEW_ORDER: ViewName[] = ['front', 'top', 'left'];

export default function App() {
  const [screen, setScreen] = useState<'home' | 'example'>('home');
  const [activeQuestionId, setActiveQuestionId] = useState(defaultQuestionPackage.question.id);
  const [activeGivenViews, setActiveGivenViews] = useState<ViewName[] | null>(null);
  const [tool, setTool] = useState<ToolName>('visible');
  const [entities, setEntities] = useState<DrawingEntity[]>([]);
  const [past, setPast] = useState<DrawingEntity[][]>([]);
  const [future, setFuture] = useState<DrawingEntity[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [showOverlay, setShowOverlay] = useState(false);
  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const [highlightEnabled, setHighlightEnabled] = useState(false);
  const [activeFeatureId, setActiveFeatureId] = useState<string | null>(null);
  const [activeHighlightId, setActiveHighlightId] = useState<string | null>(null);
  const [hoverHighlightId, setHoverHighlightId] = useState<string | null>(null);
  const [activeDiagnosticId, setActiveDiagnosticId] = useState<string | null>(null);
  const [highlightStudentId, setHighlightStudentId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>('model');
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [pairNotice, setPairNotice] = useState<{ questionId: string; givenViews: ViewName[] } | null>(null);
  const activePackage = useMemo(
    () => activeGivenViews
      ? getQuestionPackageForViews(activeQuestionId, activeGivenViews)
      : getQuestionPackage(activeQuestionId),
    [activeGivenViews, activeQuestionId],
  );
  const question = activePackage.question;

  useEffect(() => {
    void getHealth().then((r) => setAiOnline(r.tutorOnline));
  }, []);

  const commit = useCallback((next: DrawingEntity[]) => {
    setPast((p) => [...p.slice(-49), entities]);
    setFuture([]);
    setEntities(next);
    setSelectedId(null);
  }, [entities]);

  const handleCanvasChange = useCallback((next: DrawingEntity[]) => {
    setPast((p) => [...p.slice(-49), entities]);
    setFuture([]);
    setEntities(next);
  }, [entities]);

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, entities]);
    setEntities(prev);
    setSelectedId(null);
  }, [past, entities]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[future.length - 1];
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p, entities]);
    setEntities(next);
    setSelectedId(null);
  }, [future, entities]);

  const clearAll = useCallback(() => {
    if (entities.length === 0) return;
    commit([]);
  }, [entities, commit]);

  const resetAll = useCallback(() => {
    setEntities([]);
    setPast([]);
    setFuture([]);
    setSelectedId(null);
    setSubmitted(false);
    setGradeResult(null);
    setShowOverlay(false);
    setOverlayOpacity(0.5);
    setHighlightEnabled(false);
    setActiveFeatureId(null);
    setActiveHighlightId(null);
    setHoverHighlightId(null);
    setActiveDiagnosticId(null);
    setHighlightStudentId(null);
    setRightTab('model');
  }, []);

  const loadSample = useCallback((sample: DrawingEntity[]) => {
    setEntities(sample);
    setPast([]);
    setFuture([]);
    setSubmitted(false);
    setGradeResult(null);
    setShowOverlay(false);
    setSelectedId(null);
  }, []);

  const openMatchedQuestion = useCallback((questionId: string, givenViews: ViewName[]) => {
    // 先确认视觉模型返回的是前端已登记题目，避免未知题号静默回退。
    getQuestionPackage(questionId);
    // 几何可确定性检查：若这两张视图不能唯一确定第三个视图，不打开例题，
    // 而是提示用户换一对能锁定形状的视图上传（例如圆柱用俯+左推不出主视图端形）。
    if (!isTwoViewPairSupported(questionId, givenViews)) {
      setPairNotice({ questionId, givenViews });
      return;
    }
    setPairNotice(null);
    resetAll();
    setActiveQuestionId(questionId);
    setActiveGivenViews(givenViews);
    setScreen('example');
  }, [resetAll]);

  const submit = useCallback(() => {
    // 判题仅针对线段；圆/矩形作为辅助图元不计分
    const result = gradeEntities(entities, question.answerEntities, {
      tolerance: question.tolerance,
      snapGrid: question.snapGrid,
      positionErrorThreshold: question.positionErrorThreshold,
      maxScore: question.maxScore,
    });
    setGradeResult(result);
    setSubmitted(true);
    setRightTab('diagnosis');
    setShowOverlay(false);
  }, [entities, question]);

  const handleSelectDiagnostic = useCallback((d: DiagnosticItem | null) => {
    if (!d) {
      setActiveDiagnosticId(null);
      setHighlightStudentId(null);
      setActiveFeatureId(null);
      setActiveHighlightId(null);
      return;
    }
    setActiveDiagnosticId(d.id);
    setHighlightStudentId(d.studentEntityId ?? null);
    setActiveFeatureId(d.featureId);
    const highlightGroup = d.answerEntityId
      ? question.highlightGroups.find(
          (group) => group.view === question.targetView && group.entityIds.includes(d.answerEntityId!),
        )
      : undefined;
    setActiveHighlightId(highlightGroup?.id ?? null);
  }, [question]);

  const handleSelectHighlight = useCallback((highlightId: string) => {
    setActiveHighlightId(highlightId);
    const group = question.highlightGroups.find((item) => item.id === highlightId);
    setActiveFeatureId(group?.featureId ?? null);
  }, [question.highlightGroups]);

  const handleHighlightEnabledChange = useCallback((enabled: boolean) => {
    setHighlightEnabled(enabled);
    if (!enabled) {
      setActiveHighlightId(null);
      setHoverHighlightId(null);
      setHighlightStudentId(null);
      setActiveFeatureId(null);
    }
  }, []);

  // 快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          commit(entities.filter((l) => l.id !== selectedId));
        }
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        redo();
      } else if (e.ctrlKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (e.key === 'Escape') {
        setSelectedId(null);
        setActiveDiagnosticId(null);
        setHighlightStudentId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, entities, commit, undo, redo]);

  const activeDiag = useMemo(
    () => gradeResult?.diagnostics.find((d) => d.id === activeDiagnosticId) ?? null,
    [gradeResult, activeDiagnosticId],
  );

  const tabs: Array<{ key: RightTab; label: string; icon: React.ReactNode }> = [
    { key: 'model', label: '三维模型', icon: <Box size={14} /> },
    { key: 'diagnosis', label: '诊断结果', icon: <Stethoscope size={14} /> },
    { key: 'ai', label: '问老师', icon: <GraduationCap size={14} /> },
  ];

  if (screen === 'home') {
    return (
      <StartScreen
        question={question}
        questions={questionCatalog.map((item) => item.question)}
        aiOnline={aiOnline}
        pairNotice={pairNotice}
        onDismissNotice={() => setPairNotice(null)}
        onOpenExample={() => setScreen('example')}
        onSelectQuestion={(questionId) => {
          getQuestionPackage(questionId);
          resetAll();
          setActiveGivenViews(null);
          setActiveQuestionId(questionId);
        }}
        onQuestionMatched={openMatchedQuestion}
      />
    );
  }

  const backToHome = () => {
    resetAll();
    setActiveGivenViews(null);
    setScreen('home');
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__brand">
          <GitBranch size={18} />
          <span>机械制图课程辅助平台</span>
        </div>
        <div className="topbar__title">
          {question.id} · {question.title}
          <span className="topbar__proj">
            {projectionLabel(question.projectionMethod)} / {question.unit} / 网格 {question.snapGrid}mm
          </span>
        </div>
        <div className="topbar__right">
          <span className={`ai-status${aiOnline ? ' ai-status--on' : ''}`}>
            {aiOnline === null ? '检测中…' : aiOnline ? 'Coze 在线' : '问老师未连接'}
          </span>
          <button className="tool-btn" onClick={backToHome} title="返回开始页面">
            <ArrowLeft size={14} />
            <span>返回首页</span>
          </button>
          <button className="tool-btn" onClick={resetAll} title="重置本题">
            <RotateCcw size={14} />
            <span>重置本题</span>
          </button>
        </div>
      </header>

      <main className="layout">
        <section className="col-center">
          <DrawingCanvas
            key={question.id}
            question={question}
            entities={entities}
            tool={tool}
            onToolChange={setTool}
            onChange={handleCanvasChange}
            selectedId={selectedId}
            onSelect={setSelectedId}
            gradeResult={gradeResult}
            submitted={submitted}
            showOverlay={showOverlay}
            overlayOpacity={overlayOpacity}
            highlightEnabled={highlightEnabled}
            onHighlightEnabledChange={handleHighlightEnabledChange}
            highlightStudentId={highlightStudentId}
            hoverHighlightId={hoverHighlightId}
            onHoverHighlight={setHoverHighlightId}
            onSelectHighlight={handleSelectHighlight}
          />
          <div className="canvas-actions">
            <button className="tool-btn" onClick={undo} disabled={past.length === 0} title="撤销 (Ctrl+Z)">
              <RotateCcw size={14} />
              <span>撤销</span>
            </button>
            <button className="tool-btn" onClick={redo} disabled={future.length === 0} title="重做 (Ctrl+Shift+Z)">
              <RotateCcw size={14} style={{ transform: 'scaleX(-1)' }} />
              <span>重做</span>
            </button>
            <button className="tool-btn" onClick={clearAll} disabled={entities.length === 0} title="清空画板">
              <span>清空</span>
            </button>
            <button className="tool-btn" onClick={() => loadSample(question.correctSample)} title="载入正确答案用于快速演示">
              <CheckCircle2 size={14} />
              <span>演示答案</span>
            </button>
            <span className="canvas-actions__spacer" />
            <button className="tool-btn tool-btn--primary tool-btn--submit" onClick={submit} disabled={entities.length === 0} title="提交答案进行判题">
              <Send size={14} />
              <span>提交答案</span>
            </button>
          </div>
        </section>

        {/* 右栏：3D / 诊断 / 问老师 */}
        <aside className="col-right">
          <div className="right-tabs" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={rightTab === t.key}
                className={`right-tab${rightTab === t.key ? ' right-tab--active' : ''}`}
                onClick={() => setRightTab(t.key)}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
          <div className="right-content">
            {rightTab === 'model' && (
              <ModelViewer
                key={question.id}
                question={question}
                model={activePackage.model}
                activeHighlightId={highlightEnabled ? activeHighlightId : null}
                hoverHighlightId={highlightEnabled ? hoverHighlightId : null}
                highlightEnabled={highlightEnabled}
              />
            )}
            {rightTab === 'diagnosis' && (
              <DiagnosisPanel
                question={question}
                gradeResult={gradeResult}
                submitted={submitted}
                showOverlay={showOverlay}
                onToggleOverlay={() => setShowOverlay((v) => !v)}
                overlayOpacity={overlayOpacity}
                onOpacityChange={setOverlayOpacity}
                activeDiagnosticId={activeDiagnosticId}
                onSelectDiagnostic={handleSelectDiagnostic}
              />
            )}
            {rightTab === 'ai' && (
              <AiTutorPanel
                key={question.id}
                question={question}
                aiOnline={aiOnline}
                gradeResult={gradeResult}
                submitted={submitted}
                studentLines={entities.filter((e): e is DrawingLine => e.type === 'line')}
                selectedFeatureId={activeFeatureId}
                activeDiagnostic={activeDiag}
              />
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}

function StartScreen({
  question,
  questions,
  aiOnline,
  pairNotice,
  onDismissNotice,
  onOpenExample,
  onSelectQuestion,
  onQuestionMatched,
}: {
  question: Question;
  questions: readonly Question[];
  aiOnline: boolean | null;
  pairNotice: { questionId: string; givenViews: ViewName[] } | null;
  onDismissNotice: () => void;
  onOpenExample: () => void;
  onSelectQuestion: (questionId: string) => void;
  onQuestionMatched: (questionId: string, givenViews: ViewName[]) => void;
}) {
  const givenViews = VIEW_ORDER
    .filter((view) => question.givenViews[view] !== undefined)
    .map(viewLabel)
    .join('＋');

  return (
    <div className="app app--start">
      <header className="topbar">
        <div className="topbar__brand">
          <GitBranch size={18} />
          <span>机械制图课程辅助平台</span>
        </div>
        <div className="topbar__title">选择开始方式</div>
      </header>

      <main className="start-page">
        <div className="start-page__intro">
          <h1>上传自己的题目，或先体验示例题</h1>
          <p>正式流程需要两张独立投影视图，并分别声明它们的视图名称。</p>
        </div>

        {pairNotice && (
          <div className="pair-notice" role="alert">
            <div className="pair-notice__body">
              <strong>这两张视图不能唯一确定第三个视图</strong>
              <p>
                已识别为 <b>{pairNotice.questionId}</b>，但你上传的
                {' '}{pairNotice.givenViews.map(viewLabel).join('＋')}
                {' '}无法唯一确定缺失的那个视图（例如圆柱用俯视图＋左视图推不出主视图的端面形状）。
                请改传以下任意一对能锁定形状的视图：
                {' '}{supportedGivenPairs(pairNotice.questionId)
                  .map((pair) => pair.map(viewLabel).join('＋'))
                  .join('、')}。
              </p>
            </div>
            <button className="tool-btn" type="button" onClick={onDismissNotice}>知道了</button>
          </div>
        )}

        <div className="start-page__options">
          <PhotoUploadPanel onQuestionMatched={onQuestionMatched} />

          <section className="panel example-option">
            <div className="example-option__icon"><BookOpen size={28} /></div>
            <span className="example-option__badge">内置示例题</span>
            <label className="example-option__selector">
              <span>选择已登记题目</span>
              <select
                aria-label="选择已登记题目"
                value={question.id}
                onChange={(event) => onSelectQuestion(event.target.value)}
              >
                {questions.map((item) => (
                  <option key={item.id} value={item.id}>{item.id} · {item.title}</option>
                ))}
              </select>
            </label>
            <h2>{question.id} · {question.title}</h2>
            <p>{question.instruction}</p>
            <dl className="example-option__meta">
              <div><dt>已知视图</dt><dd>{givenViews}</dd></div>
              <div><dt>目标视图</dt><dd>{viewLabel(question.targetView)}</dd></div>
              <div><dt>功能</dt><dd>绘图、判题、三维联动高亮</dd></div>
            </dl>
            <button className="tool-btn tool-btn--primary example-option__button" type="button" onClick={onOpenExample}>
              <BookOpen size={15} />打开示例题
            </button>
          </section>
        </div>
        <BasicTutorPanel aiOnline={aiOnline} />
      </main>
    </div>
  );
}

function viewLabel(view: ViewName): string {
  if (view === 'front') return '主视图';
  if (view === 'top') return '俯视图';
  return '左视图';
}

function projectionLabel(method: 'first_angle' | 'third_angle'): string {
  return method === 'first_angle' ? '第一角投影' : '第三角投影';
}
