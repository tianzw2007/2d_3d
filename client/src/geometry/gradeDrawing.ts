// 结构化规则判题：逐线比对，几何正误不依赖大模型。
import type {
  DiagnosticItem,
  DrawingLine,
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

/** 两条线段端点比较距离：归一化后逐端点求最大偏差 */
function lineDistance(l1: DrawingLine, l2: DrawingLine): number {
  const n1 = normalizeLine(l1);
  const n2 = normalizeLine(l2);
  return Math.max(dist(n1.start, n2.start), dist(n1.end, n2.end));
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
