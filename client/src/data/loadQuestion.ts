// 通用题目装载器：把 9 个数据包 JSON 转换为 Question。
// 支持任意模板（cylinder-boss / plate-with-hole / stepped-block），
// 从 question.json 读取 given_views 与 target_view，动态组装。
import type {
  DrawingCircle,
  DrawingArc,
  DrawingEllipse,
  DrawingEntity,
  DrawingLabel,
  DrawingLine,
  DrawingPath,
  DrawingPoint,
  FeatureInfo,
  HighlightGroup,
  Hint,
  LineType,
  Question,
  ViewName,
} from '../types/drawing';

interface RawEntity {
  id: string;
  type: 'line' | 'circle' | 'arc' | 'ellipse' | 'polyline' | 'spline' | 'point' | 'label';
  line_type?: LineType;
  start?: [number, number];
  end?: [number, number];
  center?: [number, number];
  radius?: number;
  radius_x?: number;
  radius_y?: number;
  rotation_deg?: number;
  start_angle_deg?: number;
  end_angle_deg?: number;
  points?: Array<[number, number]>;
  position?: [number, number];
  visibility?: 'visible' | 'hidden';
  text?: string;
  feature_id?: string;
  label?: string;
  score_weight?: number;
}

interface RawView {
  role?: 'given' | 'target_answer' | 'mixed';
  bounds_mm: { min_x: number; min_y: number; max_x: number; max_y: number };
  entities: RawEntity[];
  given_entities?: RawEntity[];
  expected_entities?: RawEntity[];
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

interface RawHighlightGroup {
  id: string;
  label: string;
  feature_id: string;
  view: ViewName;
  entity_ids: string[];
  model_node_ids: string[];
}

interface RawQuestion {
  question_id?: string;
  collection_id?: string;
  source_exercise_id?: string;
  section_id?: string;
  section_title?: string;
  title?: string;
  instruction?: string;
  given_views?: ViewName[];
  target_view?: ViewName;
  editable_views?: ViewName[];
  knowledge_points: string[];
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
}

export interface QuestionJsonData {
  questionJson: unknown;
  dimensionsJson: unknown;
  frontJson: unknown;
  topJson: unknown;
  leftJson: unknown;
  featureMapJson: unknown;
  highlightMapJson: unknown;
  correctJson: unknown;
  hintsJson: unknown;
}

function toLineType(raw: string | undefined): LineType {
  return raw === 'hidden' || raw === 'center' || raw === 'construction' ? raw : 'visible';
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
  if (raw.type === 'label') {
    const l: DrawingLabel = {
      ...base,
      type: 'label',
      position: raw.position ?? [0, 0],
      text: raw.text ?? '',
    };
    return l;
  }
  if (raw.type === 'point') {
    const p: DrawingPoint = {
      id: raw.id,
      type: 'point',
      position: raw.position ?? [0, 0],
      visibility: raw.visibility ?? 'visible',
      featureId: raw.feature_id ?? '',
      label: raw.label ?? '',
      scoreWeight: raw.score_weight ?? 0,
    };
    return p;
  }
  if (raw.type === 'arc') {
    const a: DrawingArc = {
      ...base,
      type: 'arc',
      center: raw.center ?? [0, 0],
      radius: raw.radius ?? 0,
      startAngleDeg: raw.start_angle_deg ?? 0,
      endAngleDeg: raw.end_angle_deg ?? 0,
    };
    return a;
  }
  if (raw.type === 'ellipse') {
    const e: DrawingEllipse = {
      ...base,
      type: 'ellipse',
      center: raw.center ?? [0, 0],
      radiusX: raw.radius_x ?? 0,
      radiusY: raw.radius_y ?? 0,
      rotationDeg: raw.rotation_deg ?? 0,
    };
    return e;
  }
  if (raw.type === 'polyline' || raw.type === 'spline') {
    const p: DrawingPath = {
      ...base,
      type: raw.type,
      points: raw.points ?? [],
    };
    return p;
  }
  const l: DrawingLine = {
    ...base,
    type: 'line',
    start: raw.start ?? [0, 0],
    end: raw.end ?? [0, 0],
  };
  return l;
}

function lineGeometryKey(line: DrawingLine): string {
  const points = [line.start, line.end]
    .map(([x, y]) => `${x},${y}`)
    .sort()
    .join('|');
  return `${line.lineType}:${points}`;
}

function entityGeometryKey(entity: DrawingEntity): string {
  if (entity.type === 'line') return `line:${lineGeometryKey(entity)}`;
  if (entity.type === 'label') return `label:${entity.text}:${entity.position[0]},${entity.position[1]}`;
  if (entity.type === 'point') return `point:${entity.visibility}:${entity.position[0]},${entity.position[1]}`;
  if (entity.type === 'circle') return `circle:${entity.lineType}:${entity.center[0]},${entity.center[1]}:${entity.radius}`;
  if (entity.type === 'arc') return `arc:${entity.lineType}:${entity.center.join(',')}:${entity.radius}:${entity.startAngleDeg}:${entity.endAngleDeg}`;
  if (entity.type === 'ellipse') return `ellipse:${entity.lineType}:${entity.center.join(',')}:${entity.radiusX}:${entity.radiusY}:${entity.rotationDeg}`;
  return `${entity.type}:${entity.lineType}:${entity.points.map((point) => point.join(',')).join('|')}`;
}

/** 把 9 个数据包 JSON 转换为 Question（通用，任意模板）。 */
export function loadQuestion(data: QuestionJsonData): Question {
  const questionJson = data.questionJson as RawQuestion;
  const frontJson = data.frontJson as RawView;
  const topJson = data.topJson as RawView;
  const leftJson = data.leftJson as RawView;
  const featureMapJson = data.featureMapJson as { features: RawFeature[] };
  const highlightMapJson = data.highlightMapJson as { highlight_groups: RawHighlightGroup[] };
  const correctJson = data.correctJson as { student_entities: RawEntity[] };
  const hintsJson = data.hintsJson as {
    hints: RawHint[];
    local_demo_explanations: Record<string, string>;
    suggested_questions: string[];
  };
  const dimensionsJson = data.dimensionsJson as { drawing: { grid_mm: number } };

  const targetView = questionJson.target_view ?? 'left';
  const givenViews = questionJson.given_views ?? ['front', 'top'];
  const editableViews = questionJson.editable_views ?? [targetView];

  const allEntities: Record<ViewName, DrawingEntity[]> = {
    front: frontJson.entities.map(convertEntity),
    top: topJson.entities.map(convertEntity),
    left: leftJson.entities.map(convertEntity),
  };

  const rawViews: Record<ViewName, RawView> = { front: frontJson, top: topJson, left: leftJson };
  const answerViews: Partial<Record<ViewName, DrawingEntity[]>> = {};
  const baseViews: Partial<Record<ViewName, DrawingEntity[]>> = {};
  for (const view of (['front', 'top', 'left'] as ViewName[])) {
    const rawView = rawViews[view];
    if (rawView.expected_entities) {
      answerViews[view] = rawView.expected_entities.map(convertEntity);
      baseViews[view] = (rawView.given_entities ?? rawView.entities).map(convertEntity);
    } else if (editableViews.includes(view)) {
      answerViews[view] = allEntities[view];
      baseViews[view] = [];
    } else {
      baseViews[view] = allEntities[view];
    }
  }

  const answerEntities = answerViews[targetView] ?? [];
  const answerLines = answerEntities.filter((e) => e.type === 'line') as DrawingLine[];

  const features = featureMapJson.features.map((f): FeatureInfo => ({
    featureId: f.feature_id,
    label: f.label,
    modelNodeIds: f.model_node_ids,
    viewEntities: f.view_entities,
    teachingNote: f.teaching_note,
  }));

  const featureMap: Record<string, string[]> = {};
  for (const f of features) featureMap[f.featureId] = f.modelNodeIds;

  const highlightGroups = highlightMapJson.highlight_groups.map((group): HighlightGroup => ({
    id: group.id,
    label: group.label,
    featureId: group.feature_id,
    view: group.view,
    entityIds: group.entity_ids,
    modelNodeIds: group.model_node_ids,
  }));

  const hints = hintsJson.hints.map((h): Hint => ({
    level: h.level,
    title: h.title,
    text: h.text,
    highlightFeatures: h.highlight_features,
    highlightEntities: h.highlight_entities,
    revealAnswerEntities: h.reveal_answer_entities,
  }));

  const answerByGeometry = new Map(answerEntities.map((entity) => [entityGeometryKey(entity), entity]));
  const correctSample = correctJson.student_entities
    .map(convertEntity)
    .map((entity) => {
      const answer = answerByGeometry.get(entityGeometryKey(entity));
      return answer
        ? { ...entity, featureId: answer.featureId, label: answer.label, scoreWeight: answer.scoreWeight }
        : entity;
    });
  const correctSamplesByView: Partial<Record<ViewName, DrawingEntity[]>> = {};
  for (const view of editableViews) {
    const answers = answerViews[view] ?? [];
    correctSamplesByView[view] = view === targetView
      ? correctSample
      : answers.map((entity) => ({ ...entity, id: `sample-${entity.id}` }));
  }

  const bounds: Record<ViewName, { minX: number; minY: number; maxX: number; maxY: number }> = {
    front: (() => {
      const b = frontJson.bounds_mm;
      return { minX: b.min_x, minY: b.min_y, maxX: b.max_x, maxY: b.max_y };
    })(),
    top: (() => {
      const b = topJson.bounds_mm;
      return { minX: b.min_x, minY: b.min_y, maxX: b.max_x, maxY: b.max_y };
    })(),
    left: (() => {
      const b = leftJson.bounds_mm;
      return { minX: b.min_x, minY: b.min_y, maxX: b.max_x, maxY: b.max_y };
    })(),
  };

  const givenViewMap: Partial<Record<ViewName, DrawingEntity[]>> = {};
  for (const view of (['front', 'top', 'left'] as ViewName[])) {
    const entities = baseViews[view] ?? [];
    if (givenViews.includes(view) || entities.length > 0) givenViewMap[view] = entities;
  }

  return {
    id: questionJson.question_id ?? 'Q000',
    collectionId: questionJson.collection_id,
    sourceExerciseId: questionJson.source_exercise_id,
    sectionId: questionJson.section_id,
    sectionTitle: questionJson.section_title,
    title: questionJson.title ?? '题目',
    projectionMethod: 'first_angle',
    unit: 'mm',
    instruction: questionJson.instruction ?? '根据已知视图补画缺失视图。',
    teachingNote: '已知视图在左栏，目标视图为画板标准答案位置。',
    knowledgePoints: questionJson.knowledge_points,
    givenViews: givenViewMap,
    targetView,
    editableViews,
    answerViews,
    answerEntities,
    answerLines,
    tolerance: questionJson.grading.endpoint_tolerance_mm,
    snapGrid: questionJson.grading.snap_grid_mm || dimensionsJson.drawing.grid_mm,
    positionErrorThreshold: questionJson.grading.position_error_threshold_mm,
    maxScore: questionJson.grading.max_score,
    bounds,
    featureMap,
    features,
    highlightGroups,
    hints,
    localDemoExplanations: hintsJson.local_demo_explanations,
    suggestedQuestions: hintsJson.suggested_questions,
    correctSample,
    correctSamplesByView,
    colors: {
      correct: questionJson.display.correct_color,
      wrong: questionJson.display.wrong_color,
      missing: questionJson.display.missing_color,
      extra: questionJson.display.extra_color,
      overlay: questionJson.display.answer_overlay_color,
    },
    defaultCamera: questionJson.display.default_3d_camera,
    defaultTarget: questionJson.display.default_3d_target,
  };
}

/** 为多目标题切换当前画板视图，同时保留整题答案映射。 */
export function withEditableView(question: Question, view: ViewName): Question {
  const editableViews = question.editableViews ?? [question.targetView];
  if (!editableViews.includes(view)) throw new Error(`${question.id} 不允许编辑 ${view} 视图`);
  const answerEntities = question.answerViews?.[view]
    ?? (view === question.targetView ? question.answerEntities : []);
  const correctSample = question.correctSamplesByView?.[view]
    ?? answerEntities.map((entity) => ({ ...entity, id: `sample-${entity.id}` }));
  return {
    ...question,
    targetView: view,
    answerEntities,
    answerLines: answerEntities.filter((entity): entity is DrawingLine => entity.type === 'line'),
    correctSample,
  };
}
