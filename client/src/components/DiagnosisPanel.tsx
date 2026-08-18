// 诊断结果面板：分数、错误列表、标准答案叠加开关
import type { DiagnosticItem, GradeResult, Question } from '../types/drawing';
import { CheckCircle2, AlertTriangle, Eye, EyeOff, CircleOff, Filter } from 'lucide-react';

interface Props {
  question: Question;
  gradeResult: GradeResult | null;
  submitted: boolean;
  showOverlay: boolean;
  onToggleOverlay: () => void;
  overlayOpacity: number;
  onOpacityChange: (v: number) => void;
  activeDiagnosticId: string | null;
  onSelectDiagnostic: (d: DiagnosticItem | null) => void;
}

const codeMeta: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  missing_line: { label: '漏线', cls: 'diag-missing', icon: <CircleOff size={14} /> },
  extra_line: { label: '多余线', cls: 'diag-extra', icon: <Filter size={14} /> },
  wrong_line_type: { label: '线型错误', cls: 'diag-wrong', icon: <AlertTriangle size={14} /> },
  wrong_position: { label: '位置错误', cls: 'diag-wrong', icon: <AlertTriangle size={14} /> },
};

export function DiagnosisPanel(props: Props) {
  const {
    question,
    gradeResult,
    submitted,
    showOverlay,
    onToggleOverlay,
    overlayOpacity,
    onOpacityChange,
    activeDiagnosticId,
    onSelectDiagnostic,
  } = props;

  return (
    <div className="diagnosis-panel">
      <div className="panel-title">诊断结果</div>

      {!submitted ? (
        <p className="panel-empty">
          尚未提交。在画板中完成目标视图后点击「提交答案」，系统将逐线比对并给出诊断。
        </p>
      ) : gradeResult ? (
        <>
          <div className="score-box" aria-live="polite">
            <span className="score-num">{gradeResult.score}</span>
            <span className="score-max">/ {question.maxScore} 分</span>
          </div>

          <div className="legend-row" aria-label="判题颜色图例">
            <span className="legend-item"><i style={{ background: question.colors.correct }} />正确</span>
            <span className="legend-item"><i style={{ background: question.colors.wrong }} />错误</span>
            <span className="legend-item"><i style={{ background: question.colors.missing }} />漏画</span>
            <span className="legend-item"><i style={{ background: question.colors.extra }} />多余</span>
          </div>

          <div className="overlay-control">
            <button
              className={`overlay-toggle${showOverlay ? ' overlay-toggle--on' : ''}`}
              onClick={onToggleOverlay}
              aria-pressed={showOverlay}
            >
              {showOverlay ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>{showOverlay ? '隐藏标准答案' : '叠加标准答案'}</span>
            </button>
            <label className="opacity-label">
              透明度
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => onOpacityChange(Number(e.target.value))}
                disabled={!showOverlay}
              />
            </label>
          </div>

          {gradeResult.diagnostics.length === 0 ? (
            <p className="panel-empty panel-empty--ok">
              <CheckCircle2 size={16} />
              全部图元正确，与标准答案一致。
            </p>
          ) : (
            <ul className="diag-list" aria-label="错误列表">
              {gradeResult.diagnostics.map((d) => {
                const meta = codeMeta[d.code];
                return (
                  <li key={d.id}>
                    <button
                      className={`diag-item${activeDiagnosticId === d.id ? ' diag-item--active' : ''}`}
                      onClick={() =>
                        onSelectDiagnostic(activeDiagnosticId === d.id ? null : d)
                      }
                    >
                      <span className={`diag-badge ${meta.cls}`}>{meta.icon}{meta.label}</span>
                      <span className="diag-text">
                        {d.label}
                        <span className="diag-feature">{featureLabel(question, d.featureId)}</span>
                      </span>
                      <span className="diag-deduction">-{d.deduction}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {gradeResult.diagnostics.length > 0 && (
            <p className="diag-tip">点击错误项可高亮对应的二维图元与三维结构。</p>
          )}
        </>
      ) : null}
    </div>
  );
}

function featureLabel(question: Question, featureId: string): string {
  const f = question.features.find((x) => x.featureId === featureId);
  return f ? `（${f.label}）` : '';
}
