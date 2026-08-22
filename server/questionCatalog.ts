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
  {
    id: 'Q002',
    title: '矩形板圆通孔——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一块矩形平板，中央有一个沿高度方向贯穿的圆通孔。',
    viewSignatures: {
      front: '矩形板轮廓，内部有两条竖直虚线表示圆孔；俯视图为矩形内一个圆。',
      top: '矩形板轮廓，中央有一个圆表示孔口。',
      left: '矩形板轮廓，内部有两条竖直虚线表示圆孔。',
    },
  },
  {
    id: 'Q003',
    title: '阶梯块——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一个较大的长方体底座，上方叠加一个较小的长方体，形成阶梯状。',
    viewSignatures: {
      front: '下方较宽的矩形与上方较窄的矩形叠加；除阶梯外轮廓外，底座顶面与内缩上层之间有一条可见交界实线。',
      top: '一个大矩形内包含一个小矩形，表示上层叠加在底座上。',
      left: '阶梯形外轮廓，底座较宽、上层较窄；底座顶面与内缩上层之间有一条可见交界实线。',
    },
  },
  {
    id: 'Q004',
    title: '块体方槽——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一块长方体，顶部沿长方向挖有一个贯穿的矩形方槽。',
    viewSignatures: {
      front: '矩形轮廓顶部有一个矩形缺口，形成 U 形（槽口朝上）。',
      top: '矩形内沿长方向有两条贯穿直线，表示方槽的两侧边界。',
      left: '完整矩形外轮廓；槽底被近侧完整外壁遮挡，以一条贯穿水平虚线表示。',
    },
  },
  {
    id: 'Q005',
    title: '块体V槽——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一块长方体，顶部沿长方向挖有一个贯穿的 V 形槽（两斜面对称）。',
    viewSignatures: {
      front: '矩形轮廓顶部有一个 V 形缺口（两条斜线交于槽底）。',
      top: '矩形内沿长方向有两条贯穿直线，表示 V 槽的两侧边界。',
      left: '完整矩形外轮廓；V槽底被近侧完整外壁遮挡，以一条贯穿水平虚线表示。',
    },
  },
  {
    id: 'Q006',
    title: '块体圆孔——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一块长方体，中央有一个沿长方向贯穿的圆通孔。',
    viewSignatures: {
      front: '矩形轮廓中央有一个圆，表示沿长方向贯穿的圆孔口。',
      top: '矩形内沿长方向有两条贯穿虚线，表示圆孔的两侧边界。',
      left: '矩形轮廓内有两道贯穿虚线，表示圆孔的上下边界。',
    },
  },
  {
    id: 'Q007',
    title: '圆柱——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一个沿水平方向放置的实心圆柱。',
    viewSignatures: {
      front: '一个圆，表示圆柱的端面。',
      top: '一个矩形，表示圆柱的轴向投影。',
      left: '一个矩形，表示圆柱的轴向投影。',
    },
  },
  {
    id: 'Q008',
    title: '三棱锥——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一个正三棱锥，底面为正三角形，顶点在底面中心正上方。',
    viewSignatures: {
      front: '等腰三角形（侧面投影）。',
      top: '正三角形内部有三条棱线（Y 形）。',
      left: '等腰三角形（侧面投影）。',
    },
  },
  {
    id: 'Q009',
    title: '正六棱柱——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一个沿水平方向放置的正六棱柱。',
    viewSignatures: {
      front: '正六边形（端面）。',
      top: '矩形内有两道贯穿棱线。',
      left: '矩形内有一道中间棱线。',
    },
  },
  {
    id: 'Q010',
    title: '切角块——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '一块长方体，切去前上右一个角（斜面截切）。',
    viewSignatures: {
      front: '完整矩形外轮廓，内部远侧切角棱线使用虚线。',
      top: '完整矩形外轮廓，内部近侧切角棱线使用实线。',
      left: '完整矩形外轮廓，内部近侧切角棱线使用实线。',
    },
  },
  {
    id: 'Q011',
    title: '同轴叠加——作左视图',
    projectionMethod: 'first_angle',
    structureSummary: '圆柱与圆锥同轴叠加（圆柱在下，圆锥在上）。',
    viewSignatures: {
      front: '圆柱矩形与圆锥三角形同轴衔接；端面处有一条可见实线表示圆柱与圆锥的交界圆投影。',
      top: '圆柱矩形与圆锥三角形同轴衔接；端面处有一条可见实线表示圆柱与圆锥的交界圆投影。',
      left: '同心圆（外圆为圆柱，内圆为圆锥底面）。',
    },
  },
  {
    id: 'Q012',
    title: '3-1-1-1 · 基本平面体的三视图（正六棱柱）',
    projectionMethod: 'first_angle',
    structureSummary: '一个沿水平方向放置的正六棱柱。',
    viewSignatures: {
      front: '正六边形（端面）。',
      top: '矩形内有两道贯穿棱线。',
      left: '矩形内有一道中间棱线。',
    },
  },
  {
    id: 'Q013',
    title: '3-1-1-2 · 带通槽块体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q014',
    title: '3-1-1-3 · V槽棱柱的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q015',
    title: '3-1-1-4 · 正三棱锥的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q016',
    title: '3-1-2-1 · 圆柱的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q017',
    title: '3-1-2-2 · 圆锥的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q018',
    title: '3-1-2-3 · 球体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q019',
    title: '3-1-2-4 · 半圆环体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q020',
    title: '3-1-2-5 · 变径回转体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
  {
    id: 'Q021',
    title: '3-1-2-6 · 倾斜圆柱的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由 scene.v1 参数化基本体、变换、截切或布尔组合生成的三维实体。',
    viewSignatures: {
      front: '由统一正交投影与可见性内核生成并经教材答案复核。',
      top: '由统一正交投影与可见性内核生成并经教材答案复核。',
      left: '由统一正交投影与可见性内核生成并经教材答案复核。',
    },
  },
];
