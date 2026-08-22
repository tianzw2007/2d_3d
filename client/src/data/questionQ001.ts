// Q001 题目数据：直接读取数据包 JSON（真源），转换为内部类型。
import type {
  DrawingCircle,
  DrawingEntity,
  DrawingLine,
  FeatureInfo,
  HighlightGroup,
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
import highlightMapJson from './q001/highlight-map.json';
import correctJson from './q001/correct-left.json';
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
const leftAnswerLines = leftEntities.filter((e) => e.type === 'line') as DrawingLine[];

function lineGeometryKey(line: DrawingLine): string {
  const points = [line.start, line.end]
    .map(([x, y]) => `${x},${y}`)
    .sort()
    .join('|');
  return `${line.lineType}:${points}`;
}

interface RawHighlightGroup {
  id: string;
  label: string;
  feature_id: string;
  view: ViewName;
  entity_ids: string[];
  model_node_ids: string[];
}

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

const highlightGroups = (highlightMapJson as unknown as {
  highlight_groups: RawHighlightGroup[];
}).highlight_groups.map((group): HighlightGroup => ({
  id: group.id,
  label: group.label,
  featureId: group.feature_id,
  view: group.view,
  entityIds: group.entity_ids,
  modelNodeIds: group.model_node_ids,
}));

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

const answerByGeometry = new Map(leftAnswerLines.map((line) => [lineGeometryKey(line), line]));
const correctSample = (correctJson as unknown as {
  student_entities: RawEntity[];
}).student_entities
  .map(convertEntity)
  .filter((e) => e.type === 'line')
  .map((line) => {
    const answer = answerByGeometry.get(lineGeometryKey(line));
    return answer
      ? { ...line, featureId: answer.featureId, label: answer.label, scoreWeight: answer.scoreWeight }
      : line;
  }) as DrawingLine[];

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
  title: '空心圆筒方孔凸台——作左视图',
  projectionMethod: 'first_angle',
  unit: 'mm',
  instruction: '根据左上主视图和左下俯视图，在电子画板中补画右上方的左视图。',
  teachingNote: '左上和左下是已知视图，右上为标准答案位置。绘制时用高平齐、宽相等确定左视图轮廓和孔的虚线。',
  knowledgePoints: question.knowledge_points,
  givenViews: {
    front: frontEntities,
    top: topEntities,
  },
  targetView: 'left',
  answerEntities: leftEntities,
  answerLines: leftAnswerLines,
  tolerance: question.grading.endpoint_tolerance_mm,
  snapGrid: question.grading.snap_grid_mm || dimensions.drawing.grid_mm,
  positionErrorThreshold: question.grading.position_error_threshold_mm,
  maxScore: question.grading.max_score,
  bounds,
  featureMap,
  features,
  highlightGroups,
  hints,
  localDemoExplanations,
  suggestedQuestions,
  correctSample,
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

const VIEW_LABELS: Record<ViewName, string> = {
  front: '主视图',
  top: '俯视图',
  left: '左视图',
};

const ALL_VIEW_ENTITIES: Record<ViewName, DrawingEntity[]> = {
  front: frontEntities,
  top: topEntities,
  left: leftEntities,
};

/**
 * 根据本次上传的任意两个视图，生成同一道题的练习变体。
 * 源 JSON 中作为已知图的图元权重为 0；成为答案时在这里统一赋予有效权重。
 */
export function createQ001ViewVariant(givenViews: readonly ViewName[]): Question {
  const uniqueViews = Array.from(new Set(givenViews));
  if (uniqueViews.length !== 2) throw new Error('必须提供两个不同的已知视图');
  const targetView = (['front', 'top', 'left'] as ViewName[]).find((view) => !uniqueViews.includes(view));
  if (!targetView) throw new Error('无法确定缺失视图');

  const sourceAnswer = ALL_VIEW_ENTITIES[targetView];
  const defaultWeight = question.grading.max_score / sourceAnswer.length;
  const answerEntities = sourceAnswer.map((entity) => ({
    ...entity,
    scoreWeight: entity.scoreWeight > 0 ? entity.scoreWeight : defaultWeight,
  }));
  const answerLines = answerEntities.filter((entity): entity is DrawingLine => entity.type === 'line');
  const selectedGivenViews: Partial<Record<ViewName, DrawingEntity[]>> = {};
  for (const view of uniqueViews) selectedGivenViews[view] = ALL_VIEW_ENTITIES[view];

  return {
    ...questionQ001,
    title: `空心圆筒方孔凸台——作${VIEW_LABELS[targetView]}`,
    instruction: `根据已上传并识别出的${uniqueViews.map((view) => VIEW_LABELS[view]).join('和')}，在电子画板中补画${VIEW_LABELS[targetView]}。`,
    teachingNote: `当前缺失的是${VIEW_LABELS[targetView]}。画板标准答案、判题范围和答案叠加已同步切换。`,
    givenViews: selectedGivenViews,
    targetView,
    answerEntities,
    answerLines,
    correctSample: answerEntities.map((entity) => ({ ...entity, id: `sample-${entity.id}` })),
  };
}
