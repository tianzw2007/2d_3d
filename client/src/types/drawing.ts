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

export type DrawingEntity = DrawingLine | DrawingCircle;

export type ToolName =
  | 'select'
  | 'visible'
  | 'hidden'
  | 'center'
  | 'circle'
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
  projectionMethod: 'first_angle';
  unit: 'mm';
  instruction: string;
  knowledgePoints: string[];
  givenViews: {
    top: DrawingEntity[];
    left: DrawingEntity[];
  };
  targetView: 'front';
  answerLines: DrawingLine[];
  tolerance: number;
  snapGrid: number;
  positionErrorThreshold: number;
  maxScore: number;
  bounds: Record<ViewName, { minX: number; minY: number; maxX: number; maxY: number }>;
  featureMap: Record<string, string[]>;
  features: FeatureInfo[];
  hints: Hint[];
  localDemoExplanations: Record<string, string>;
  suggestedQuestions: string[];
  correctSample: DrawingLine[];
  wrongSample: DrawingLine[];
  expectedWrongDiagnostics: Array<{
    code: ErrorCode;
    studentEntityId?: string;
    answerEntityId?: string;
    featureId: string;
    label: string;
  }>;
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
