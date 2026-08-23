import { describe, expect, it } from 'vitest';
import { loadQuestion } from '../data/loadQuestion';
import { gradeEntities } from '../geometry/gradeDrawing';

describe('loadQuestion', () => {
  it('保留圆形 correct sample，并继承标准答案的评分元数据', () => {
    const question = loadQuestion({
      questionJson: {
        question_id: 'QT-CIRCLE',
        title: '同心圆测试',
        instruction: '补画左视图',
        knowledge_points: [],
        given_views: ['front', 'top'],
        target_view: 'left',
        grading: {
          max_score: 100,
          snap_grid_mm: 5,
          endpoint_tolerance_mm: 1,
          position_error_threshold_mm: 6,
        },
        display: {
          default_3d_camera: [0, 0, 100],
          default_3d_target: [0, 0, 0],
          answer_overlay_color: '#7c3aed',
          correct_color: '#16a34a',
          wrong_color: '#dc2626',
          missing_color: '#2563eb',
          extra_color: '#f97316',
        },
      },
      dimensionsJson: {},
      frontJson: { bounds_mm: { min_x: -40, min_y: -40, max_x: 40, max_y: 40 }, entities: [] },
      topJson: { bounds_mm: { min_x: -40, min_y: -40, max_x: 40, max_y: 40 }, entities: [] },
      leftJson: {
        bounds_mm: { min_x: -40, min_y: -40, max_x: 40, max_y: 40 },
        entities: [
          { id: 'L-C01', type: 'circle', line_type: 'visible', center: [0, 0], radius: 25, feature_id: 'outer', label: '外圆', score_weight: 60 },
          { id: 'L-C02', type: 'circle', line_type: 'visible', center: [0, 0], radius: 15, feature_id: 'inner', label: '内圆', score_weight: 40 },
        ],
      },
      featureMapJson: {
        features: [
          { feature_id: 'outer', label: '外圆', model_node_ids: ['cylinder'], view_entities: { left: ['L-C01'] }, teaching_note: '' },
          { feature_id: 'inner', label: '内圆', model_node_ids: ['cone'], view_entities: { left: ['L-C02'] }, teaching_note: '' },
        ],
      },
      highlightMapJson: { highlight_groups: [] },
      correctJson: {
        student_entities: [
          { id: 'S-C01', type: 'circle', line_type: 'visible', center: [0, 0], radius: 25 },
          { id: 'S-C02', type: 'circle', line_type: 'visible', center: [0, 0], radius: 15 },
        ],
      },
      hintsJson: { hints: [], local_demo_explanations: {}, suggested_questions: [] },
    });

    expect(question.correctSample).toHaveLength(2);
    expect(question.correctSample.every((entity) => entity.type === 'circle')).toBe(true);
    expect(question.correctSample.map((entity) => entity.scoreWeight)).toEqual([60, 40]);

    const grade = gradeEntities(question.correctSample, question.answerEntities, {
      tolerance: question.tolerance,
      snapGrid: question.snapGrid,
      positionErrorThreshold: question.positionErrorThreshold,
      maxScore: question.maxScore,
    });
    expect(grade.score).toBe(100);
    expect(grade.diagnostics).toEqual([]);
  });
});
