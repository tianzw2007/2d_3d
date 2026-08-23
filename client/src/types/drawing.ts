// 绘图图元与题目核心类型定义（与数据包 schema 对齐）

export type ViewName = 'front' | 'top' | 'left';
/** construction 为构造线：不计分、不参与高亮（题库数据使用）。 */
export type LineType = 'visible' | 'hidden' | 'center' | 'construction';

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

interface DrawingScoredEntity {
  id: string;
  featureId: string;
  label: string;
  scoreWeight: number;
}

/** 字母/点标注（如平面 P 的投影 p′、p″）。 */
export interface DrawingLabel extends DrawingScoredEntity {
  type: 'label';
  position: [number, number];
  text: string;
}

export interface DrawingArc extends DrawingScoredEntity {
  type: 'arc';
  center: [number, number];
  radius: number;
  startAngleDeg: number;
  endAngleDeg: number;
  lineType: LineType;
}

export interface DrawingEllipse extends DrawingScoredEntity {
  type: 'ellipse';
  center: [number, number];
  radiusX: number;
  radiusY: number;
  rotationDeg: number;
  lineType: LineType;
}

export interface DrawingPolyline extends DrawingScoredEntity {
  type: 'polyline';
  points: Array<[number, number]>;
  lineType: LineType;
}

export interface DrawingSpline extends DrawingScoredEntity {
  type: 'spline';
  points: Array<[number, number]>;
  lineType: LineType;
}

export type DrawingPath = DrawingPolyline | DrawingSpline;

export interface DrawingPoint extends DrawingScoredEntity {
  type: 'point';
  position: [number, number];
  visibility: 'visible' | 'hidden';
}

/** SampledPath：按控制点采样渲染/判距的题库图元（arc/ellipse/polyline/spline）。 */
export type DrawingSampledPath = DrawingArc | DrawingEllipse | DrawingPath;

export type DrawingEntity =
  | DrawingLine
  | DrawingCircle
  | DrawingCurve
  | DrawingLabel
  | DrawingPoint
  | DrawingSampledPath;

export type ToolName =
  | 'select'
  | 'visible'
  | 'hidden'
  | 'center'
  | 'circle'
  | 'curve'
  | 'rect'
  | 'eraser'
  /** 以下工具供题库扩展使用；默认工具栏不展示。 */
  | 'arc'
  | 'ellipse'
  | 'polyline'
  | 'spline'
  | 'point'
  | 'label';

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
  /** 题集/来源追溯字段（题库数据可选）。 */
  collectionId?: string;
  sourceExerciseId?: string;
  sectionId?: string;
  sectionTitle?: string;
  title: string;
  projectionMethod: 'first_angle' | 'third_angle';
  unit: 'mm';
  instruction: string;
  teachingNote?: string;
  knowledgePoints: string[];
  givenViews: Partial<Record<ViewName, DrawingEntity[]>>;
  targetView: ViewName;
  /** 本题允许作答的视图；省略时等价于 [targetView]。 */
  editableViews?: ViewName[];
  /** 每个可编辑视图的标准答案。 */
  answerViews?: Partial<Record<ViewName, DrawingEntity[]>>;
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
  /** 每个可编辑视图的满分样例。 */
  correctSamplesByView?: Partial<Record<ViewName, DrawingEntity[]>>;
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
