// Q001 题目数据：直接读取数据包 JSON（真源），转换为内部类型。
import type {
  DrawingCircle,
  DrawingEntity,
  DrawingLine,
  ErrorCode,
  FeatureInfo,
  Hint,
  LineType,
  Question,
  ViewName,
} from '../types/drawing';

import questionJson from './q001/question.json';
import dimensionsJson from './q001/dimensions.json';
import frontJson from './q001/front.json';
import topJson from './q001/top.json';
import leftJson from './q001/left.json';
import featureMapJson from './q001/feature-map.json';
import correctJson from './q001/correct-front.json';
import wrongJson from './q001/wrong-front.json';
import hintsJson from './q001/hints.json';

interface RawEntity {
  id: string;
  type: 'line' | 'circle';
  line_type?: LineType;
  start?: [number, number];
  end?: [number, number];
  center?: [number, number];
  radius?: number;
  feature_id?: string;
  label?: string;
  score_weight?: number;
}

interface RawView {
  bounds_mm: { min_x: number; min_y: number; max_x: number; max_y: number };
  entities: RawEntity[];
}

interface RawFeature {
  feature_id: string;
  label: string;
  model_node_ids: string[];
  view_entities: Partial<Record<ViewName, string[]>>;
  teaching_note: string;
}

interface RawHint {
  level: number;
  title: string;
  text: string;
  highlight_features?: string[];
  highlight_entities?: string[];
  reveal_answer_entities?: string[];
}

function toLineType(raw: string | undefined): LineType {
  return raw === 'hidden' || raw === 'center' ? raw : 'visible';
}

function convertEntity(raw: RawEntity): DrawingEntity {
  const base = {
    id: raw.id,
    type: raw.type,
    lineType: toLineType(raw.line_type),
    featureId: raw.feature_id ?? '',
    label: raw.label ?? '',
    scoreWeight: raw.score_weight ?? 0,
  };
  if (raw.type === 'circle') {
    const c: DrawingCircle = {
      ...base,
      type: 'circle',
      center: raw.center ?? [0, 0],
      radius: raw.radius ?? 0,
    };
    return c;
  }
  const l: DrawingLine = {
    ...base,
    type: 'line',
    start: raw.start ?? [0, 0],
    end: raw.end ?? [0, 0],
  };
  return l;
}

const frontEntities = (frontJson as unknown as RawView).entities.map(convertEntity);
const topEntities = (topJson as unknown as RawView).entities.map(convertEntity);
const leftEntities = (leftJson as unknown as RawView).entities.map(convertEntity);

const features = (featureMapJson as unknown as { features: RawFeature[] }).features.map((f) => {
  const info: FeatureInfo = {
    featureId: f.feature_id,
    label: f.label,
    modelNodeIds: f.model_node_ids,
    viewEntities: f.view_entities,
    teachingNote: f.teaching_note,
  };
  return info;
});

const featureMap: Record<string, string[]> = {};
for (const f of features) featureMap[f.featureId] = f.modelNodeIds;

const hints = (hintsJson as unknown as { hints: RawHint[] }).hints.map((h) => {
  const hint: Hint = {
    level: h.level,
    title: h.title,
    text: h.text,
    highlightFeatures: h.highlight_features,
    highlightEntities: h.highlight_entities,
    revealAnswerEntities: h.reveal_answer_entities,
  };
  return hint;
});

const localDemoExplanations = (hintsJson as unknown as {
  local_demo_explanations: Record<string, string>;
}).local_demo_explanations;

const suggestedQuestions = (hintsJson as unknown as {
  suggested_questions: string[];
}).suggested_questions;

const wrongSample = (wrongJson as unknown as {
  student_entities: RawEntity[];
}).student_entities.map(convertEntity).filter((e) => e.type === 'line') as DrawingLine[];

const wrongDiagnostics = (wrongJson as unknown as {
  expected_diagnostics: Array<{
    code: ErrorCode;
    student_entity_id?: string;
    answer_entity_id?: string;
    feature_id: string;
    label: string;
  }>;
}).expected_diagnostics.map((d) => ({
  code: d.code,
  studentEntityId: d.student_entity_id,
  answerEntityId: d.answer_entity_id,
  featureId: d.feature_id,
  label: d.label,
}));

const correctSample = (correctJson as unknown as {
  student_entities: RawEntity[];
}).student_entities.map(convertEntity).filter((e) => e.type === 'line') as DrawingLine[];

const bounds: Record<ViewName, { minX: number; minY: number; maxX: number; maxY: number }> = {
  front: (() => {
    const b = (frontJson as unknown as RawView).bounds_mm;
    return { minX: b.min_x, minY: b.min_y, maxX: b.max_x, maxY: b.max_y };
  })(),
  top: (() => {
    const b = (topJson as unknown as RawView).bounds_mm;
    return { minX: b.min_x, minY: b.min_y, maxX: b.max_x, maxY: b.max_y };
  })(),
  left: (() => {
    const b = (leftJson as unknown as RawView).bounds_mm;
    return { minX: b.min_x, minY: b.min_y, maxX: b.max_x, maxY: b.max_y };
  })(),
};

const question = questionJson as unknown as {
  grading: {
    max_score: number;
    snap_grid_mm: number;
    endpoint_tolerance_mm: number;
    position_error_threshold_mm: number;
  };
  display: {
    default_3d_camera: [number, number, number];
    default_3d_target: [number, number, number];
    answer_overlay_color: string;
    correct_color: string;
    wrong_color: string;
    missing_color: string;
    extra_color: string;
  };
  knowledge_points: string[];
};

const dimensions = dimensionsJson as unknown as {
  drawing: { grid_mm: number };
};

export const questionQ001: Question = {
  id: 'Q001',
  title: '空心圆筒方孔凸台——作主视图',
  projectionMethod: 'first_angle',
  unit: 'mm',
  instruction: '根据俯视图和左视图，在电子画板中补画主视图。',
  knowledgePoints: question.knowledge_points,
  givenViews: {
    top: topEntities,
    left: leftEntities,
  },
  targetView: 'front',
  answerLines: frontEntities.filter((e) => e.type === 'line') as DrawingLine[],
  tolerance: question.grading.endpoint_tolerance_mm,
  snapGrid: question.grading.snap_grid_mm || dimensions.drawing.grid_mm,
  positionErrorThreshold: question.grading.position_error_threshold_mm,
  maxScore: question.grading.max_score,
  bounds,
  featureMap,
  features,
  hints,
  localDemoExplanations,
  suggestedQuestions,
  correctSample,
  wrongSample,
  expectedWrongDiagnostics: wrongDiagnostics,
  colors: {
    correct: question.display.correct_color,
    wrong: question.display.wrong_color,
    missing: question.display.missing_color,
    extra: question.display.extra_color,
    overlay: question.display.answer_overlay_color,
  },
  defaultCamera: question.display.default_3d_camera,
  defaultTarget: question.display.default_3d_target,
};

// 导出纯数据（供 AI 摘要、测试使用）
export const q001RawData = {
  front: frontEntities,
  top: topEntities,
  left: leftEntities,
  features,
  hints,
  localDemoExplanations,
  suggestedQuestions,
};
