import { describe, expect, it } from 'vitest';
import type { DrawingLine, LineType } from '../types/drawing';
import { gradeDrawing } from '../geometry/gradeDrawing';
import { questionQ001 } from '../data/questionQ001';

const opts = {
  tolerance: 1,
  snapGrid: 5,
  positionErrorThreshold: 6,
  maxScore: 100,
  extraLinePenalty: 2,
};

let seq = 0;
function line(
  start: [number, number],
  end: [number, number],
  lineType: LineType = 'visible',
  featureId = 'f',
  scoreWeight = 5,
): DrawingLine {
  seq += 1;
  return {
    id: `L${seq}`,
    type: 'line',
    start,
    end,
    lineType,
    featureId,
    label: '',
    scoreWeight,
  };
}

const answer = [
  line([-60, -45], [60, -45], 'visible', 'f-a', 5),
  line([-60, 30], [-35, 30], 'hidden', 'f-b', 5),
  line([-22.5, 35], [-22.5, 75], 'hidden', 'f-c', 8),
];

describe('gradeDrawing', () => {
  it('反向绘制仍匹配', () => {
    const student = [line([60, -45], [-60, -45])];
    const result = gradeDrawing(student, answer, opts);
    expect(result.correct).toHaveLength(1);
    expect(result.score).toBeGreaterThan(0);
  });

  it('容差内端点偏移仍匹配（0.5mm < 1mm）', () => {
    const student = [line([-60.5, -45], [59.5, -45])];
    const result = gradeDrawing(student, answer, opts);
    expect(result.correct).toHaveLength(1);
  });

  it('线型错误', () => {
    const student = [line([-60, 30], [-35, 30], 'visible')];
    const result = gradeDrawing(student, answer, opts);
    expect(result.diagnostics.some((d) => d.code === 'wrong_line_type')).toBe(true);
  });

  it('漏线', () => {
    const student = [line([-60, -45], [60, -45])];
    const result = gradeDrawing(student, answer, opts);
    const missing = result.diagnostics.filter((d) => d.code === 'missing_line');
    expect(missing).toHaveLength(2);
  });

  it('多余线', () => {
    const student = [line([-60, -45], [60, -45]), line([0, 10], [0, 60], 'visible')];
    const result = gradeDrawing(student, answer, opts);
    expect(result.diagnostics.some((d) => d.code === 'extra_line')).toBe(true);
  });

  it('位置偏移（偏移 5mm，阈值 6mm）', () => {
    const student = [line([30, 30], [30, 75])];
    const answerBoss = [line([35, 30], [35, 75], 'visible', 'boss', 5)];
    const result = gradeDrawing(student, answerBoss, opts);
    expect(result.diagnostics.some((d) => d.code === 'wrong_position')).toBe(true);
  });

  it('正确答案样例得 100 分', () => {
    const result = gradeDrawing(questionQ001.correctSample, questionQ001.answerLines, opts);
    expect(result.score).toBe(100);
    expect(result.diagnostics).toHaveLength(0);
  });

  it('典型错误样例产生预期诊断', () => {
    const result = gradeDrawing(questionQ001.wrongSample, questionQ001.answerLines, opts);
    const codes = result.diagnostics.map((d) => d.code).sort();
    expect(codes).toEqual(
      ['extra_line', 'missing_line', 'missing_line', 'wrong_line_type', 'wrong_position'].sort(),
    );
    // 预期诊断项一一对应
    for (const exp of questionQ001.expectedWrongDiagnostics) {
      expect(result.diagnostics.some((d) => d.code === exp.code)).toBe(true);
    }
  });
});
