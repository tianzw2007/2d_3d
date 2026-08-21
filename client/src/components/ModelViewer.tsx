// 三维模型查看器：旋转 / 缩放 / 重置视角，featureId 联动高亮
import { Suspense, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Edges, Grid, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import type { ModelPartSpec, QuestionModelDefinition } from './model/buildModel';
import type { Question } from '../types/drawing';
import { RotateCcw } from 'lucide-react';

interface Props {
  question: Question;
  model: QuestionModelDefinition;
  activeHighlightId: string | null;
  hoverHighlightId: string | null;
  highlightEnabled: boolean;
}

const HIGHLIGHT_COLOR = '#38bdf8';

function ModelMesh({
  part,
  highlighted,
}: {
  part: ModelPartSpec;
  highlighted: boolean;
}) {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: highlighted ? HIGHLIGHT_COLOR : part.materialColor,
      roughness: highlighted ? 0.45 : 0.58,
      metalness: highlighted ? 0.08 : 0.12,
      side: part.materialSide ?? THREE.FrontSide,
    });
    if (highlighted) {
      m.emissive = new THREE.Color('#0284c7');
      m.emissiveIntensity = 0.42;
    }
    return m;
  }, [part.materialColor, part.materialSide, highlighted]);

  if (part.hiddenByDefault && !highlighted) return null;

  return (
    <mesh
      geometry={part.geometry}
      position={part.position}
      rotation={part.rotation}
      material={material}
    >
      {part.showEdges !== false && (
        <Edges
          threshold={25}
          color={highlighted ? '#e0f2fe' : '#526171'}
          lineWidth={highlighted ? 2 : 0.55}
        />
      )}
    </mesh>
  );
}

function ModelContent({ question, model, activeHighlightId, hoverHighlightId }: Omit<Props, 'highlightEnabled'>) {
  const parts = useMemo(() => model.buildParts(), [model]);
  // 悬停高亮优先；移开鼠标后回落到点击选中
  const effectiveHighlightId = hoverHighlightId ?? activeHighlightId;
  const activeNodes = useMemo(() => {
    const set = new Set<string>();
    const group = question.highlightGroups.find((item) => item.id === effectiveHighlightId);
    if (group) for (const nodeName of group.modelNodeIds) set.add(nodeName);
    return set;
  }, [effectiveHighlightId, question.highlightGroups]);

  return (
    <>
      <hemisphereLight args={['#f8fafc', '#6b7b88', 1.1]} />
      <directionalLight position={[120, 160, 90]} intensity={1.35} />
      <directionalLight position={[-90, 40, -70]} intensity={0.28} />
      {parts.map((p) => (
        <ModelMesh key={p.nodeName} part={p} highlighted={activeNodes.has(p.nodeName)} />
      ))}
      <Grid
        args={[320, 320]}
        cellSize={10}
        sectionSize={50}
        cellThickness={0.6}
        sectionThickness={1.1}
        cellColor="#d8e0e7"
        sectionColor="#aebbc6"
        fadeDistance={420}
        position={[0, -55, 0]}
      />
    </>
  );
}

export function ModelViewer({ question, model, activeHighlightId, hoverHighlightId, highlightEnabled }: Props) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [cam, target] = [question.defaultCamera, question.defaultTarget];

  const resetView = () => {
    const c = controlsRef.current;
    if (c) {
      c.object.position.set(...cam);
      c.target.set(...target);
      c.update();
    }
  };

  return (
    <div className="model-viewer">
      <div className="model-viewer__toolbar">
        <span className="panel-title">三维模型</span>
        <button className="tool-btn" onClick={resetView} title="重置视角">
          <RotateCcw size={14} />
          <span>重置视角</span>
        </button>
      </div>
      <div className="model-viewer__canvas">
        <Canvas camera={{ position: cam, fov: 45 }} dpr={[1, 1.5]}>
          <Suspense fallback={null}>
            <ModelContent
              question={question}
              model={model}
              activeHighlightId={activeHighlightId}
              hoverHighlightId={hoverHighlightId}
            />
            <OrbitControls
              ref={controlsRef as never}
              makeDefault
              target={target}
              enableDamping
              dampingFactor={0.12}
              minDistance={60}
              maxDistance={520}
            />
          </Suspense>
        </Canvas>
      </div>
      <div className="model-viewer__hint">
        {!highlightEnabled
          ? '高亮联动已关闭；可在画板工具栏打开“高亮”。'
          : hoverHighlightId
          ? `悬停高亮：${highlightLabel(question, hoverHighlightId)}`
          : activeHighlightId
            ? `已高亮：${highlightLabel(question, activeHighlightId)}`
            : '拖动模型可旋转；悬停左栏图元或判题后的画板线，可联动高亮三维结构'}
      </div>
    </div>
  );
}

function highlightLabel(question: Question, highlightId: string): string {
  const group = question.highlightGroups.find((item) => item.id === highlightId);
  return group?.label ?? highlightId;
}
