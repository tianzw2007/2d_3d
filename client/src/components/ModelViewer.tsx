// 三维模型查看器：旋转 / 缩放 / 重置视角，featureId 联动高亮
import { Suspense, useMemo, useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { buildModelParts, modelHighlightGroups } from './model/buildModel';
import { questionQ001 } from '../data/questionQ001';
import { RotateCcw } from 'lucide-react';

interface Props {
  activeFeatureId: string | null;
  hoverFeatureId: string | null;
}

const HIGHLIGHT_COLOR = '#f59e0b';

function ModelMesh({
  part,
  highlighted,
}: {
  part: (ReturnType<typeof buildModelParts>)[number];
  highlighted: boolean;
}) {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      color: highlighted ? HIGHLIGHT_COLOR : part.materialColor,
      roughness: highlighted ? 0.55 : 0.72,
      metalness: 0.08,
    });
    if (highlighted) {
      m.emissive = new THREE.Color('#7c2d12');
      m.emissiveIntensity = 0.35;
    }
    return m;
  }, [part.materialColor, highlighted]);

  return (
    <mesh geometry={part.geometry} position={part.position} material={material} />
  );
}

function ModelContent({ activeFeatureId, hoverFeatureId }: Props) {
  const parts = useMemo(buildModelParts, []);
  // 悬停高亮优先；移开鼠标后回落到点击选中
  const effectiveFeatureId = hoverFeatureId ?? activeFeatureId;
  const activeNodes = useMemo(() => {
    const set = new Set<string>();
    if (effectiveFeatureId && modelHighlightGroups[effectiveFeatureId]) {
      for (const n of modelHighlightGroups[effectiveFeatureId]) set.add(n);
    }
    return set;
  }, [effectiveFeatureId]);

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[120, 160, 90]} intensity={1.1} />
      <directionalLight position={[-90, 40, -70]} intensity={0.35} />
      {parts.map((p) => (
        <ModelMesh key={p.nodeName} part={p} highlighted={activeNodes.has(p.nodeName)} />
      ))}
      <Grid
        args={[320, 320]}
        cellSize={10}
        sectionSize={50}
        cellThickness={0.6}
        sectionThickness={1.1}
        cellColor="#cbd5e1"
        sectionColor="#94a3b8"
        fadeDistance={420}
        position={[-20, -60, -60]}
      />
    </>
  );
}

export function ModelViewer({ activeFeatureId, hoverFeatureId }: Props) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const [cam, target] = [questionQ001.defaultCamera, questionQ001.defaultTarget];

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
            <ModelContent activeFeatureId={activeFeatureId} hoverFeatureId={hoverFeatureId} />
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
        {hoverFeatureId
          ? `悬停高亮：${featureLabel(hoverFeatureId)}`
          : activeFeatureId
            ? `已高亮：${featureLabel(activeFeatureId)}`
            : '悬停左栏图元或画板答案线，可联动高亮三维结构'}
      </div>
    </div>
  );
}

function featureLabel(featureId: string): string {
  const f = questionQ001.features.find((x) => x.featureId === featureId);
  return f?.label ?? featureId;
}
