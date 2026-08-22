import { describe, expect, it } from 'vitest';
import type { DrawingLine, LineType } from '../types/drawing';
import { gradeDrawing, gradeEntities } from '../geometry/gradeDrawing';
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
    const result = gradeEntities(questionQ001.correctSample, questionQ001.answerEntities, opts);
    expect(result.score).toBe(100);
    expect(result.diagnostics).toHaveLength(0);
  });

  it('内孔上虚线不与凸台底部实线重合', () => {
    const bossBottom = questionQ001.answerLines.find((item) => item.id === 'L-V09');
    const boreTopSegments = questionQ001.answerLines.filter((item) =>
      ['L-H02', 'L-H03'].includes(item.id),
    );

    expect(bossBottom?.start[1]).toBe(30);
    expect(boreTopSegments).toHaveLength(2);
    expect(boreTopSegments.every((item) => item.start[1] === 35 && item.end[1] === 35)).toBe(true);
  });

});
