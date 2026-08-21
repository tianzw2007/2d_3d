// 绘图图元与题目核心类型定义（与数据包 schema 对齐）

export type ViewName = 'front' | 'top' | 'left';
export type LineType = 'visible' | 'hidden' | 'center';

export interface DrawingLine {
  id: string;
  type: 'line';
  start: [number, number];
  end: [number, number];
  lineType: LineType;
  featureId: string;
  label: string;
  scoreWeight: number;
}

export interface DrawingCircle {
  id: string;
  type: 'circle';
  center: [number, number];
  radius: number;
  lineType: LineType;
  featureId: string;
  label: string;
  scoreWeight: number;
}

/** 平滑曲线必须经过所有控制点；点序即学生的作图顺序。 */
export interface DrawingCurve {
  id: string;
  type: 'curve';
  points: Array<[number, number]>;
  lineType: LineType;
  featureId: string;
  label: string;
  scoreWeight: number;
}

export type DrawingEntity = DrawingLine | DrawingCircle | DrawingCurve;

export type ToolName =
  | 'select'
  | 'visible'
  | 'hidden'
  | 'center'
  | 'circle'
  | 'curve'
  | 'rect'
  | 'eraser';

export type ErrorCode =
  | 'missing_line'
  | 'extra_line'
  | 'wrong_line_type'
  | 'wrong_position';

export interface DiagnosticItem {
  id: string;
  code: ErrorCode;
  studentEntityId?: string;
  answerEntityId?: string;
  featureId: string;
  label: string;
  deduction: number;
}

export interface GradeResult {
  score: number;
  correct: Array<{ studentId: string; answerId: string }>;
  diagnostics: DiagnosticItem[];
}

export interface FeatureInfo {
  featureId: string;
  label: string;
  modelNodeIds: string[];
  viewEntities: Partial<Record<ViewName, string[]>>;
  teachingNote: string;
}

/** 一组重要二维图元与可独立高亮三维表面的对应关系。 */
export interface HighlightGroup {
  id: string;
  label: string;
  featureId: string;
  view: ViewName;
  entityIds: string[];
  modelNodeIds: string[];
}

export interface Hint {
  level: number;
  title: string;
  text: string;
  highlightFeatures?: string[];
  highlightEntities?: string[];
  revealAnswerEntities?: string[];
}

export interface Question {
  id: string;
  title: string;
  projectionMethod: 'first_angle' | 'third_angle';
  unit: 'mm';
  instruction: string;
  teachingNote?: string;
  knowledgePoints: string[];
  givenViews: Partial<Record<ViewName, DrawingEntity[]>>;
  targetView: ViewName;
  /** 当前目标视图的完整标准答案（线和圆）。 */
  answerEntities: DrawingEntity[];
  /** 兼容既有线段联动和旧测试；等于 answerEntities 中的线段。 */
  answerLines: DrawingLine[];
  tolerance: number;
  snapGrid: number;
  positionErrorThreshold: number;
  maxScore: number;
  bounds: Record<ViewName, { minX: number; minY: number; maxX: number; maxY: number }>;
  featureMap: Record<string, string[]>;
  features: FeatureInfo[];
  highlightGroups: HighlightGroup[];
  hints: Hint[];
  localDemoExplanations: Record<string, string>;
  suggestedQuestions: string[];
  correctSample: DrawingEntity[];
  colors: {
    correct: string;
    wrong: string;
    missing: string;
    extra: string;
    overlay: string;
  };
  defaultCamera: [number, number, number];
  defaultTarget: [number, number, number];
}
