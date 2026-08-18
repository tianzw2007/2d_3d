// 主应用：三栏布局 + 状态管理 + 快捷键 + 判题 + 2D/3D 联动
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RotateCcw, Send, GitBranch, CheckCircle2, FileWarning, Box, GraduationCap, Stethoscope } from 'lucide-react';
import type { DiagnosticItem, DrawingEntity, DrawingLine, GradeResult, ToolName } from './types/drawing';
import { questionQ001 } from './data/questionQ001';
import { gradeDrawing } from './geometry/gradeDrawing';
import { DrawingCanvas } from './components/DrawingCanvas';
import { GivenView } from './components/GivenView';
import { ModelViewer } from './components/ModelViewer';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { AiTutorPanel } from './components/AiTutorPanel';
import { getHealth } from './services/aiApi';

type RightTab = 'model' | 'diagnosis' | 'ai';

export default function App() {
  const [tool, setTool] = useState<ToolName>('visible');
  const [entities, setEntities] = useState<DrawingEntity[]>([]);
  const [past, setPast] = useState<DrawingEntity[][]>([]);
  const [future, setFuture] = useState<DrawingEntity[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [gradeResult, setGradeResult] = useState<GradeResult | null>(null);
  const [showOverlay, setShowOverlay] = useState(false);
  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const [activeFeatureId, setActiveFeatureId] = useState<string | null>(null);
  const [hoverFeatureId, setHoverFeatureId] = useState<string | null>(null);
  const [activeDiagnosticId, setActiveDiagnosticId] = useState<string | null>(null);
  const [highlightStudentId, setHighlightStudentId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>('model');
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);

  useEffect(() => {
    void getHealth().then((r) => setAiOnline(r.online));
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
    setActiveFeatureId(null);
    setHoverFeatureId(null);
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

  const submit = useCallback(() => {
    // 判题仅针对线段；圆/矩形作为辅助图元不计分
    const studentLines = entities.filter((e): e is DrawingLine => e.type === 'line');
    const result = gradeDrawing(studentLines, questionQ001.answerLines, {
      tolerance: questionQ001.tolerance,
      snapGrid: questionQ001.snapGrid,
      positionErrorThreshold: questionQ001.positionErrorThreshold,
      maxScore: questionQ001.maxScore,
    });
    setGradeResult(result);
    setSubmitted(true);
    setRightTab('diagnosis');
    setShowOverlay(false);
  }, [entities]);

  const handleSelectDiagnostic = useCallback((d: DiagnosticItem | null) => {
    if (!d) {
      setActiveDiagnosticId(null);
      setHighlightStudentId(null);
      setActiveFeatureId(null);
      return;
    }
    setActiveDiagnosticId(d.id);
    setHighlightStudentId(d.studentEntityId ?? null);
    setActiveFeatureId(d.featureId);
  }, []);

  const handleSelectFeature = useCallback((featureId: string) => {
    setActiveFeatureId(featureId);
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

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar__brand">
          <GitBranch size={18} />
          <span>机械制图课程辅助平台</span>
        </div>
        <div className="topbar__title">
          {questionQ001.id} · {questionQ001.title}
          <span className="topbar__proj">第一角投影 / mm / 网格 5mm</span>
        </div>
        <div className="topbar__right">
          <span className={`ai-status${aiOnline ? ' ai-status--on' : ''}`}>
            {aiOnline === null ? '检测中…' : aiOnline ? '千问在线' : '本地演示模式'}
          </span>
          <button className="tool-btn" onClick={resetAll} title="重置本题">
            <RotateCcw size={14} />
            <span>重置本题</span>
          </button>
        </div>
      </header>

      <main className="layout">
        {/* 左栏：已知条件 */}
        <aside className="col-left">
          <section className="panel">
            <div className="panel-title">题目说明</div>
            <p className="panel-text">{questionQ001.instruction}</p>
            <p className="panel-text">
              长对正、高平齐、宽相等。圆筒内孔在主视图中以虚线表达，方形盲孔的内壁与底面同样不可见。
            </p>
          </section>
          <GivenView
            view="top"
            title="俯视图（已知）"
            activeFeatureId={activeFeatureId}
            hoverFeatureId={hoverFeatureId}
            onSelectFeature={handleSelectFeature}
            onHoverFeature={setHoverFeatureId}
          />
          <GivenView
            view="left"
            title="左视图（已知）"
            activeFeatureId={activeFeatureId}
            hoverFeatureId={hoverFeatureId}
            onSelectFeature={handleSelectFeature}
            onHoverFeature={setHoverFeatureId}
          />
          <section className="panel">
            <div className="panel-title">线型图例</div>
            <ul className="legend-list">
              <li><i className="legend-sample legend-sample--visible" />可见轮廓线</li>
              <li><i className="legend-sample legend-sample--hidden" />虚线（不可见轮廓）</li>
              <li><i className="legend-sample legend-sample--center" />中心线</li>
            </ul>
            <div className="panel-title">演示辅助</div>
            <div className="demo-actions">
              <button className="tool-btn" onClick={() => loadSample(questionQ001.wrongSample)} title="载入典型错误用于快速演示">
                <FileWarning size={14} />
                <span>载入典型错误</span>
              </button>
              <button className="tool-btn" onClick={() => loadSample(questionQ001.correctSample)} title="载入正确答案用于快速演示">
                <CheckCircle2 size={14} />
                <span>载入正确答案</span>
              </button>
            </div>
          </section>
        </aside>

        {/* 中栏：画板 */}
        <section className="col-center">
          <DrawingCanvas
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
            highlightStudentId={highlightStudentId}
            hoverFeatureId={hoverFeatureId}
            onHoverFeature={setHoverFeatureId}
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
              <ModelViewer activeFeatureId={activeFeatureId} hoverFeatureId={hoverFeatureId} />
            )}
            {rightTab === 'diagnosis' && (
              <DiagnosisPanel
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
