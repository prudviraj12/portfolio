import { Vector3 } from 'three';
import { pointer, stage } from '@/stage/hooks';
import { useOpening } from '@/features/projects/shared/useOpening';

const lamp = new Vector3();
export default function Headlamp() {
  const root = useOpening('coaltrack-ai', (group, progress, time) => {
    const metal = stage.director?.metal;
    if (!metal) return;
    lamp.set(-0.58, 0.08, 0.825).applyMatrix4(metal.matrixWorld);
    group.position.copy(lamp);
    group.rotation.z = time ? Math.atan2(pointer.y - 0.06, pointer.x - 0.5) : Math.PI;
    group.children[1]!.scale.x = 0.5 + progress;
  });
  return (
    <group ref={root} visible={false}>
      <mesh renderOrder={12}>
        <planeGeometry args={[1.25, 1.25]} />
        <shaderMaterial
          transparent
          depthTest={false}
          depthWrite={false}
          vertexShader={vertex}
          fragmentShader={glow}
        />
      </mesh>
      <group>
        <mesh position-x={1.25} renderOrder={11}>
          <planeGeometry args={[2.5, 1.6]} />
          <shaderMaterial
            transparent
            depthTest={false}
            depthWrite={false}
            vertexShader={vertex}
            fragmentShader={beam}
          />
        </mesh>
      </group>
    </group>
  );
}
const vertex =
  'varying vec2 tex; void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const glow =
  'varying vec2 tex;void main(){float d=length(tex-.5);gl_FragColor=vec4(1.,.8,.4,exp(-10.*d)*.9+.5*(1.-smoothstep(.05,.13,d)));}';
const beam =
  'varying vec2 tex;void main(){float a=1.-smoothstep(.12,.5,abs(tex.y-.5)/(tex.x+.16));gl_FragColor=vec4(1.,.71,.3,a*.29*pow(1.-tex.x,2.));}';
