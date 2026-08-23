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
    id: 'Q004',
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
    id: 'Q005',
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
    id: 'Q006',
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
    id: 'Q007',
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
    id: 'Q008',
    title: '3-1-1-2 · 带通槽块体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '长方体上沿长度方向开有贯穿矩形通槽，属于带通槽的棱柱块体。',
    viewSignatures: {
      front: '外轮廓为顶部开口的 U 形，两条竖直侧壁和槽底可见实线。',
      top: '外轮廓为长矩形，槽的两条长边沿长度方向为可见实线。',
      left: '完整矩形外轮廓，通槽底部或远侧边界以水平虚线表示。',
    },
  },
  {
    id: 'Q009',
    title: '3-1-1-3 · V槽棱柱的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '长方体上沿长度方向开有贯穿 V 形槽，两条对称斜面相交于槽底。',
    viewSignatures: {
      front: '完整矩形外轮廓，内部有一条水平贯穿虚线；没有 V 形缺口。',
      top: '长矩形内有多条平行的横向可见实线，表示槽体的分层投影。',
      left: '矩形外轮廓顶部有 V 形缺口，两条对称斜线在槽底相交，并带竖直中心线。',
    },
  },
  {
    id: 'Q010',
    title: '3-1-1-4 · 正三棱锥的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '正三棱锥，底面为三角形，顶点与底面三角形各顶点形成三条棱。',
    viewSignatures: {
      front: '等腰三角形轮廓，顶点到底边中部有可见或中心对称棱线。',
      top: '正三角形外轮廓，中心向三个顶点发出 Y 形棱线。',
      left: '与主视图相似的等腰三角形，遮挡棱可能用虚线。',
    },
  },
  {
    id: 'Q011',
    title: '3-1-2-1 · 圆柱的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '轴线水平的实心圆柱，端面为圆，轴向投影为矩形并带中心线。',
    viewSignatures: {
      front: '圆柱端面为圆，包含水平/竖直中心线。',
      top: '矩形外轮廓，上下两条母线为可见实线，中间有轴向中心线。',
      left: '矩形外轮廓，上下母线和轴向中心线；与俯视图形状相同。',
    },
  },
  {
    id: 'Q012',
    title: '3-1-2-2 · 圆锥的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '轴线水平的实心圆锥，圆形底面逐渐收缩到一个顶点。',
    viewSignatures: {
      front: '等腰三角形轮廓，底部为圆锥底面投影，带水平中心线。',
      top: '等腰三角形或三角形与圆形端面组合的轴向投影，带中心线。',
      left: '圆形端面，带水平、竖直中心线。',
    },
  },
  {
    id: 'Q013',
    title: '3-1-2-3 · 球体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '球体，任意正投影均为同直径圆，圆心处有十字中心线。',
    viewSignatures: {
      front: '单个圆形外轮廓，水平和竖直中心线相交于圆心。',
      top: '单个圆形外轮廓，中心线十字；与主视图直径一致。',
      left: '单个圆形外轮廓，中心线十字；三视图形状相同。',
    },
  },
  {
    id: 'Q014',
    title: '3-1-2-4 · 半圆环体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '半圆环体，具有圆弧外轮廓、内圆弧和环形截面，投影含虚线与中心线。',
    viewSignatures: {
      front: '半圆环或拱形轮廓，内外圆弧同心，遮挡圆弧用虚线。',
      top: '长条或半环形轮廓，包含两组平行/同心圆弧与中心线。',
      left: '端部可见半圆环截面，内外轮廓和中心线成组出现。',
    },
  },
  {
    id: 'Q015',
    title: '3-1-2-5 · 变径回转体的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '由不同直径圆柱、圆锥或台阶段组成的变径回转体，轴线共线。',
    viewSignatures: {
      front: '轴向轮廓为阶梯、锥面或组合母线，段与段之间有直径变化和中心线。',
      top: '回转端视图包含多个不同直径的同心圆及中心线。',
      left: '回转端视图包含多个不同直径的同心圆及中心线。',
    },
  },
  {
    id: 'Q016',
    title: '3-1-2-6 · 倾斜圆柱的三视图',
    projectionMethod: 'first_angle',
    structureSummary: '轴线倾斜的圆柱，正投影中会出现椭圆端面、斜向母线和中心线。',
    viewSignatures: {
      front: '倾斜的平行四边形/矩形轮廓，端部可能为椭圆，带斜向中心线。',
      top: '椭圆或倾斜椭圆端面与斜向母线组合，遮挡边用虚线。',
      left: '椭圆端面或倾斜矩形投影，中心线方向与圆柱轴线一致。',
    },
  },
];
