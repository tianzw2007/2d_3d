// 结构化规则判题：逐线比对，几何正误不依赖大模型。
import type {
  DiagnosticItem,
  DrawingArc,
  DrawingCircle,
  DrawingEllipse,
  DrawingEntity,
  DrawingLabel,
  DrawingLine,
  DrawingPath,
  DrawingPoint,
  ErrorCode,
  GradeResult,
} from '../types/drawing';
import {
  dist,
  isParallel,
  lineLength,
  normalizeLine,
  segmentDistance,
  snap,
} from './lineUtils';
import { sampleCurve } from './sampleCurve';

type DrawingSampled = DrawingArc | DrawingEllipse | DrawingPath;

export interface GradeOptions {
  tolerance: number; // 端点容差
  snapGrid: number; // 吸附网格
  positionErrorThreshold: number; // 位置错误阈值
  maxScore: number;
  extraLinePenalty?: number; // 每条多余线扣分
}

interface Candidate {
  answer: DrawingLine;
  distance: number;
}

/** 判题主函数 */
export function gradeDrawing(
  studentLines: DrawingLine[],
  answerLines: DrawingLine[],
  options: GradeOptions,
): GradeResult {
  const {
    tolerance,
    snapGrid,
    positionErrorThreshold,
    maxScore,
    extraLinePenalty = 2,
  } = options;

  // 1. 学生与标准线统一吸附到网格（画板同样按网格吸附），再归一化方向
  const snapLine = (l: DrawingLine): DrawingLine => {
    const snapped: DrawingLine = {
      ...l,
      start: [snap(l.start[0], snapGrid), snap(l.start[1], snapGrid)],
      end: [snap(l.end[0], snapGrid), snap(l.end[1], snapGrid)],
    };
    const { start, end } = normalizeLine(snapped);
    return { ...snapped, start, end };
  };

  const students: Array<{ line: DrawingLine; snapped: DrawingLine }> = studentLines
    .filter((l) => l.type === 'line')
    .map((l) => ({ line: l, snapped: snapLine(l) }));

  const answers: DrawingLine[] = answerLines
    .filter((l) => l.type === 'line')
    .map(snapLine);

  const matchedAnswerIds = new Set<string>();
  const correct: GradeResult['correct'] = [];
  const diagnostics: DiagnosticItem[] = [];

  // 2-4. 端点匹配：几何一致再比线型
  for (const s of students) {
    const candidates: Candidate[] = [];
    for (const a of answers) {
      if (matchedAnswerIds.has(a.id)) continue;
      const d = lineDistance(s.snapped, a);
      candidates.push({ answer: a, distance: d });
    }
    candidates.sort((x, y) => x.distance - y.distance);
    const best = candidates[0];
    if (best && best.distance <= tolerance) {
      matchedAnswerIds.add(best.answer.id);
      if (best.answer.lineType === s.snapped.lineType) {
        correct.push({ studentId: s.line.id, answerId: best.answer.id });
      } else {
        diagnostics.push({
          id: `diag-${s.line.id}`,
          code: 'wrong_line_type',
          studentEntityId: s.line.id,
          answerEntityId: best.answer.id,
          featureId: best.answer.featureId,
          label: `线型错误：应为${lineTypeName(best.answer.lineType)}`,
          deduction: Math.round(best.answer.scoreWeight * 0.5),
        });
      }
      continue;
    }

    // 5. 未匹配学生线：在方向相近的标准线中找最近者，判断位置错误
    let nearest: Candidate | undefined;
    for (const a of answers) {
      if (matchedAnswerIds.has(a.id)) continue;
      if (!isParallel(s.snapped, a, 0.3)) continue; // 只考虑方向相近的线
      const d = segmentDistance(s.snapped, a);
      if (!nearest || d < nearest.distance) {
        nearest = { answer: a, distance: d };
      }
    }
    const nearAnswer =
      nearest && nearest.distance <= positionErrorThreshold
        ? nearest.answer
        : undefined;

    // 方向与长度接近但整体偏移 → 位置错误
    if (
      nearAnswer &&
      isParallel(s.snapped, nearAnswer) &&
      Math.abs(lineLength(s.snapped) - lineLength(nearAnswer)) <= positionErrorThreshold * 2
    ) {
      matchedAnswerIds.add(nearAnswer.id);
      diagnostics.push({
        id: `diag-${s.line.id}`,
        code: 'wrong_position',
        studentEntityId: s.line.id,
        answerEntityId: nearAnswer.id,
        featureId: nearAnswer.featureId,
        label: `位置偏移：与标准线「${nearAnswer.label}」未对齐`,
        deduction: Math.round(nearAnswer.scoreWeight * 0.5),
      });
      continue;
    }

    // 6. 多余线
    diagnostics.push({
      id: `diag-${s.line.id}`,
      code: 'extra_line',
      studentEntityId: s.line.id,
      featureId: s.line.featureId || guessFeature(s.snapped, answers),
      label: '多余线：在标准答案中找不到对应结构',
      deduction: extraLinePenalty,
    });
  }

  // 7. 漏画线
  for (const a of answers) {
    if (matchedAnswerIds.has(a.id)) continue;
    diagnostics.push({
      id: `diag-miss-${a.id}`,
      code: 'missing_line',
      answerEntityId: a.id,
      featureId: a.featureId,
      label: `漏画线：${a.label}`,
      deduction: a.scoreWeight,
    });
  }

  // 8. 计分：正确全权重、线型错误半权重、位置错误半权重、多余线固定扣分，限制 0~100
  let earned = 0;
  let totalWeight = 0;
  for (const a of answers) totalWeight += a.scoreWeight;
  for (const c of correct) {
    const a = answers.find((x) => x.id === c.answerId);
    if (a) earned += a.scoreWeight;
  }
  for (const d of diagnostics) {
    if (d.code === 'wrong_line_type' || d.code === 'wrong_position') {
      const a = answers.find((x) => x.id === d.answerEntityId);
      if (a) earned += Math.max(0, a.scoreWeight - Math.abs(d.deduction));
    }
  }
  let score = totalWeight > 0 ? (earned / totalWeight) * maxScore : 0;
  const extraCount = diagnostics.filter((d) => d.code === 'extra_line').length;
  score -= extraCount * extraLinePenalty;
  score = Math.max(0, Math.min(maxScore, Math.round(score)));

  return { score, correct, diagnostics };
}

/**
 * 完整图元判题。线段沿用成熟的逐线规则，圆按圆心、半径和线型确定性比对。
 * 这样当上传“俯视图 + 左视图”并要求补主视图时，两个同心圆也属于标准答案。
 */
export function gradeEntities(
  studentEntities: DrawingEntity[],
  answerEntities: DrawingEntity[],
  options: GradeOptions,
): GradeResult {
  const studentLines = studentEntities.filter((entity): entity is DrawingLine => entity.type === 'line');
  const answerLines = answerEntities.filter((entity): entity is DrawingLine => entity.type === 'line');
  const studentCircles = studentEntities.filter((entity): entity is DrawingCircle => entity.type === 'circle');
  const answerCircles = answerEntities.filter((entity): entity is DrawingCircle => entity.type === 'circle');
  const lineResult = gradeDrawing(studentLines, answerLines, options);
  const correct = [...lineResult.correct];
  const diagnostics = [...lineResult.diagnostics];
  const matchedCircleIds = new Set<string>();

  for (const circle of studentCircles) {
    const candidates = answerCircles
      .filter((answer) => !matchedCircleIds.has(answer.id))
      .map((answer) => ({
        answer,
        distance: Math.max(dist(circle.center, answer.center), Math.abs(circle.radius - answer.radius)),
      }))
      .sort((a, b) => a.distance - b.distance);
    const best = candidates[0];
    if (best && best.distance <= options.tolerance) {
      matchedCircleIds.add(best.answer.id);
      if (circle.lineType === best.answer.lineType) {
        correct.push({ studentId: circle.id, answerId: best.answer.id });
      } else {
        diagnostics.push({
          id: `diag-${circle.id}`,
          code: 'wrong_line_type',
          studentEntityId: circle.id,
          answerEntityId: best.answer.id,
          featureId: best.answer.featureId,
          label: `圆的线型错误：应为${lineTypeName(best.answer.lineType)}`,
          deduction: Math.round(best.answer.scoreWeight * 0.5),
        });
      }
      continue;
    }

    const nearest = candidates[0];
    if (
      nearest &&
      nearest.distance <= options.positionErrorThreshold &&
      Math.abs(circle.radius - nearest.answer.radius) <= options.positionErrorThreshold
    ) {
      matchedCircleIds.add(nearest.answer.id);
      diagnostics.push({
        id: `diag-${circle.id}`,
        code: 'wrong_position',
        studentEntityId: circle.id,
        answerEntityId: nearest.answer.id,
        featureId: nearest.answer.featureId,
        label: `圆的位置或半径有偏差：${nearest.answer.label}`,
        deduction: Math.round(nearest.answer.scoreWeight * 0.5),
      });
      continue;
    }

    diagnostics.push({
      id: `diag-${circle.id}`,
      code: 'extra_line',
      studentEntityId: circle.id,
      featureId: circle.featureId,
      label: '多余圆：在标准答案中找不到对应结构',
      deduction: options.extraLinePenalty ?? 2,
    });
  }

  for (const answer of answerCircles) {
    if (matchedCircleIds.has(answer.id)) continue;
    diagnostics.push({
      id: `diag-miss-${answer.id}`,
      code: 'missing_line',
      answerEntityId: answer.id,
      featureId: answer.featureId,
      label: `漏画圆：${answer.label}`,
      deduction: answer.scoreWeight,
    });
  }

  // —— 以下为题库扩展图元（折线/样条/圆弧/椭圆/点/标注）的确定性判分 ——
  const isSampled = (entity: DrawingEntity): entity is DrawingSampled =>
    entity.type === 'arc' || entity.type === 'ellipse' || entity.type === 'polyline' || entity.type === 'spline';
  const studentSampled = studentEntities.filter(isSampled);
  const answerSampled = answerEntities.filter(isSampled);
  const matchedSampledIds = new Set<string>();

  for (const curve of studentSampled) {
    const candidates = answerSampled
      .filter((answer) => !matchedSampledIds.has(answer.id))
      .map((answer) => ({ answer, distance: sampledDistance(curve, answer) }))
      .sort((a, b) => a.distance - b.distance);
    const best = candidates[0];
    if (best && best.distance <= options.tolerance) {
      matchedSampledIds.add(best.answer.id);
      if (curve.lineType === best.answer.lineType) {
        correct.push({ studentId: curve.id, answerId: best.answer.id });
      } else {
        diagnostics.push({
          id: `diag-${curve.id}`,
          code: 'wrong_line_type',
          studentEntityId: curve.id,
          answerEntityId: best.answer.id,
          featureId: best.answer.featureId,
          label: `曲线线型错误：应为${lineTypeName(best.answer.lineType)}`,
          deduction: Math.round(best.answer.scoreWeight * 0.5),
        });
      }
      continue;
    }
    if (best && best.distance <= options.positionErrorThreshold) {
      matchedSampledIds.add(best.answer.id);
      diagnostics.push({
        id: `diag-${curve.id}`,
        code: 'wrong_position',
        studentEntityId: curve.id,
        answerEntityId: best.answer.id,
        featureId: best.answer.featureId,
        label: `曲线位置或形状有偏差：${best.answer.label}`,
        deduction: Math.round(best.answer.scoreWeight * 0.5),
      });
      continue;
    }
    diagnostics.push({
      id: `diag-${curve.id}`,
      code: 'extra_line',
      studentEntityId: curve.id,
      featureId: curve.featureId,
      label: '多余曲线：在标准答案中找不到对应结构',
      deduction: options.extraLinePenalty ?? 2,
    });
  }
  for (const answer of answerSampled) {
    if (!matchedSampledIds.has(answer.id)) {
      diagnostics.push({
        id: `diag-miss-${answer.id}`,
        code: 'missing_line',
        answerEntityId: answer.id,
        featureId: answer.featureId,
        label: `漏画曲线：${answer.label}`,
        deduction: answer.scoreWeight,
      });
    }
  }

  const studentPoints = studentEntities.filter((entity): entity is DrawingPoint => entity.type === 'point');
  const answerPoints = answerEntities.filter((entity): entity is DrawingPoint => entity.type === 'point');
  const matchedPointIds = new Set<string>();
  for (const point of studentPoints) {
    const candidates = answerPoints
      .filter((answer) => !matchedPointIds.has(answer.id))
      .map((answer) => ({ answer, distance: dist(point.position, answer.position) }))
      .sort((a, b) => a.distance - b.distance);
    const best = candidates[0];
    if (best && best.distance <= options.tolerance) {
      matchedPointIds.add(best.answer.id);
      if (point.visibility === best.answer.visibility) {
        correct.push({ studentId: point.id, answerId: best.answer.id });
      } else {
        diagnostics.push({
          id: `diag-${point.id}`,
          code: 'wrong_line_type',
          studentEntityId: point.id,
          answerEntityId: best.answer.id,
          featureId: best.answer.featureId,
          label: `点的可见性错误：应为${best.answer.visibility === 'hidden' ? '不可见' : '可见'}`,
          deduction: Math.round(best.answer.scoreWeight * 0.5),
        });
      }
      continue;
    }
    if (best && best.distance <= options.positionErrorThreshold) {
      matchedPointIds.add(best.answer.id);
      diagnostics.push({
        id: `diag-${point.id}`,
        code: 'wrong_position',
        studentEntityId: point.id,
        answerEntityId: best.answer.id,
        featureId: best.answer.featureId,
        label: `点位置有偏差：${best.answer.label}`,
        deduction: Math.round(best.answer.scoreWeight * 0.5),
      });
      continue;
    }
    diagnostics.push({
      id: `diag-${point.id}`,
      code: 'extra_line',
      studentEntityId: point.id,
      featureId: point.featureId,
      label: '多余点',
      deduction: options.extraLinePenalty ?? 2,
    });
  }
  for (const answer of answerPoints) {
    if (!matchedPointIds.has(answer.id)) {
      diagnostics.push({
        id: `diag-miss-${answer.id}`,
        code: 'missing_line',
        answerEntityId: answer.id,
        featureId: answer.featureId,
        label: `漏标点：${answer.label}`,
        deduction: answer.scoreWeight,
      });
    }
  }

  const studentLabels = studentEntities.filter((entity): entity is DrawingLabel => entity.type === 'label');
  const answerLabels = answerEntities.filter((entity): entity is DrawingLabel => entity.type === 'label');
  const matchedLabelIds = new Set<string>();
  for (const label of studentLabels) {
    const candidates = answerLabels
      .filter((answer) => !matchedLabelIds.has(answer.id))
      .map((answer) => ({ answer, distance: dist(label.position, answer.position) }))
      .sort((a, b) => a.distance - b.distance);
    const best = candidates[0];
    if (best && best.distance <= options.positionErrorThreshold) {
      matchedLabelIds.add(best.answer.id);
      if (label.text.trim() === best.answer.text.trim()) {
        correct.push({ studentId: label.id, answerId: best.answer.id });
      } else {
        diagnostics.push({
          id: `diag-${label.id}`,
          code: 'wrong_line_type',
          studentEntityId: label.id,
          answerEntityId: best.answer.id,
          featureId: best.answer.featureId,
          label: `标注字母错误：应为「${best.answer.text}」`,
          deduction: Math.round(best.answer.scoreWeight * 0.5),
        });
      }
      continue;
    }
    diagnostics.push({
      id: `diag-${label.id}`,
      code: 'extra_line',
      studentEntityId: label.id,
      featureId: label.featureId,
      label: `多余标注：${label.text || '未命名'}`,
      deduction: options.extraLinePenalty ?? 2,
    });
  }
  for (const answer of answerLabels) {
    if (matchedLabelIds.has(answer.id)) continue;
    diagnostics.push({
      id: `diag-miss-${answer.id}`,
      code: 'missing_line',
      answerEntityId: answer.id,
      featureId: answer.featureId,
      label: `漏标字母：${answer.text}`,
      deduction: answer.scoreWeight,
    });
  }

  const answerById = new Map(answerEntities.map((entity) => [entity.id, entity]));
  const totalWeight = answerEntities.reduce((sum, entity) => sum + entity.scoreWeight, 0);
  let earned = correct.reduce((sum, item) => sum + (answerById.get(item.answerId)?.scoreWeight ?? 0), 0);
  for (const diagnostic of diagnostics) {
    if (diagnostic.code !== 'wrong_line_type' && diagnostic.code !== 'wrong_position') continue;
    const answer = diagnostic.answerEntityId ? answerById.get(diagnostic.answerEntityId) : undefined;
    if (answer) earned += Math.max(0, answer.scoreWeight - Math.abs(diagnostic.deduction));
  }
  let score = totalWeight > 0 ? (earned / totalWeight) * options.maxScore : 0;
  score -= diagnostics.filter((item) => item.code === 'extra_line').length * (options.extraLinePenalty ?? 2);
  return {
    score: Math.max(0, Math.min(options.maxScore, Math.round(score))),
    correct,
    diagnostics,
  };
}

/** 两条线段端点比较距离：归一化后逐端点求最大偏差 */
function lineDistance(l1: DrawingLine, l2: DrawingLine): number {
  const n1 = normalizeLine(l1);
  const n2 = normalizeLine(l2);
  return Math.max(dist(n1.start, n2.start), dist(n1.end, n2.end));
}

/** 两条采样曲线的距离：双向最大点到采样集最小距（形状一致即小）。 */
function sampledDistance(first: DrawingSampled, second: DrawingSampled): number {
  const a = sampleCurve(first, 96);
  const b = sampleCurve(second, 96);
  const directed = (from: Array<[number, number]>, to: Array<[number, number]>) =>
    Math.max(...from.map((point) => Math.min(...to.map((candidate) => dist(point, candidate)))));
  return Math.max(directed(a, b), directed(b, a));
}

function lineTypeName(t: DrawingLine['lineType']): string {
  if (t === 'hidden') return '虚线';
  if (t === 'center') return '中心线';
  return '可见轮廓线';
}

/** 多余线按最近未匹配标准线猜测特征归属（用于高亮） */
function guessFeature(line: DrawingLine, answers: DrawingLine[]): string {
  let nearest: DrawingLine | undefined;
  let best = Infinity;
  for (const a of answers) {
    const d = segmentDistance(line, a);
    if (d < best) {
      best = d;
      nearest = a;
    }
  }
  return nearest?.featureId ?? '';
}

export type { ErrorCode, DiagnosticItem };
