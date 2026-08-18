export type ViewName = 'front' | 'top' | 'left';

export interface QuestionMatchCandidate {
  id: string;
  title: string;
  projectionMethod: 'first_angle' | 'third_angle';
  structureSummary: string;
  viewSignatures: Record<ViewName, string>;
}

/**
 * 服务端题库匹配目录。这里只放识图需要的稳定结构摘要，不加载 Three.js 模型。
 * 新题接入前端题库时，应同时在这里登记用于视觉检索的候选描述。
 */
export const questionMatchCatalog: readonly QuestionMatchCandidate[] = [
  {
    id: 'Q001',
    title: '空心圆筒方孔凸台——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '沿水平方向延伸的空心圆筒，圆筒上方有方形凸台，凸台中央有与圆筒内腔连通的方形贯通孔。',
    viewSignatures: {
      front: '两个同心圆表示圆筒外圆与内孔；圆上方叠加方形凸台轮廓；通常带水平和竖直中心线，并有方孔内壁投影。',
      top: '整体为沿圆筒轴向延伸的长矩形轮廓；内部包含凸台矩形、方孔矩形和圆筒内孔的成对投影线。',
      left: '圆筒投影为横向长矩形，上方中央有矩形凸台；内部有圆筒孔和方形孔的虚线投影。',
    },
  },
];
