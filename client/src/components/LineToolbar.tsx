// 画板工具工具栏：选择 / 三种线型 / 圆 / 矩形 / 橡皮擦
import { MousePointer2, Minus, SquareDashed, Crosshair, Circle, Square, Eraser } from 'lucide-react';
import type { ToolName } from '../types/drawing';

interface Props {
  tool: ToolName;
  onToolChange: (t: ToolName) => void;
  disabled?: boolean;
}

const lineTools: Array<{ name: ToolName; label: string; icon: React.ReactNode }> = [
  { name: 'select', label: '选择', icon: <MousePointer2 size={16} /> },
  { name: 'visible', label: '可见轮廓线', icon: <Minus size={16} /> },
  { name: 'hidden', label: '虚线', icon: <SquareDashed size={16} /> },
  { name: 'center', label: '中心线', icon: <Crosshair size={16} /> },
];

const shapeTools: Array<{ name: ToolName; label: string; icon: React.ReactNode }> = [
  { name: 'circle', label: '圆', icon: <Circle size={16} /> },
  { name: 'rect', label: '矩形', icon: <Square size={16} /> },
  { name: 'eraser', label: '橡皮擦', icon: <Eraser size={16} /> },
];

function ToolButton({
  label,
  icon,
  active,
  onClick,
  disabled,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className={`tool-btn${active ? ' tool-btn--active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={label}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export function LineToolbar({ tool, onToolChange, disabled }: Props) {
  return (
    <div className="line-toolbar" role="toolbar" aria-label="作图工具">
      {lineTools.map((t) => (
        <ToolButton
          key={t.name}
          label={t.label}
          icon={t.icon}
          active={tool === t.name}
          onClick={() => onToolChange(t.name)}
          disabled={disabled}
        />
      ))}
      <span className="line-toolbar__sep" aria-hidden="true" />
      {shapeTools.map((t) => (
        <ToolButton
          key={t.name}
          label={t.label}
          icon={t.icon}
          active={tool === t.name}
          onClick={() => onToolChange(t.name)}
          disabled={disabled}
        />
      ))}
    </div>
  );
}
