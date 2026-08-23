// 服务端共享类型（与前端判题诊断结构一致）
export type ErrorCode =
  | 'missing_line'
  | 'extra_line'
  | 'wrong_line_type'
  | 'wrong_position';

export interface DiagnosticItem {
  id: string;
  code: ErrorCode;
  studentEntityId?: string;
  answerEntityId?: string;
  featureId: string;
  label: string;
  deduction: number;
}
