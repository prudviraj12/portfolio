'use client';

import { useRef } from 'react';
import { DoubleSide, type Group, type Mesh, type ShaderMaterial } from 'three';
import { damp } from '@/lib/math';
import { placeOf, pointer, stage, stageLoop, useCompiled, useStageFrame } from '@/stage/hooks';
import { stageState } from '@/stage/store';
import { useTakeover } from '@/stage/takeover';

const VERTEX = `
uniform float uAngle;
varying float vShade;
varying vec2 vPaper;
void main(){
 float t=uv.x;
 float bend=sin(uAngle);
 float angle=uAngle+bend*(.38-.69*t+.16*uv.y);
 float y=.43*sqrt(t+.004)*(1.-.72*t);
 vec3 p=vec3(.94*t*cos(angle),y+.92*t*sin(angle)-.112,-position.y);
 vShade=.94-.42*exp(-12.*t)-.3*abs(sin(angle))+.06*uv.y;
 vPaper=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const FRAGMENT = `
varying float vShade;
varying vec2 vPaper;
void main(){
 vec2 uv=vPaper;
 float ink=step(.14,uv.x)*step(uv.x,.86)*step(.17,uv.y)*step(uv.y,.82);
 float row=floor(uv.y*22.);
 ink*=step(fract(uv.y*22.),.24)*step(uv.x,.69+.13*sin(row*4.3));
 float grain=fract(sin(dot(floor(uv*480.),vec2(12.98,78.23)))*4321.);
 vec3 paper=vec3(1.,.918,.75)*(vShade+.04*grain);
 gl_FragColor=vec4(mix(paper,vec3(.045,.105,.072),ink*.52),1.);
 #include <colorspace_fragment>
}`;

function Leaf({ angle }: { angle: number }) {
  return (
    <mesh>
      <planeGeometry args={[0.94, 1.32, 42, 8]} />
      <shaderMaterial
        uniforms={{ uAngle: { value: angle } }}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        side={DoubleSide}
      />
    </mesh>
  );
}

export default function EducationScene() {
  const root = useRef<Group>(null);
  const turning = useRef<Group>(null);
  const ready = useCompiled(root);
  const amount = useTakeover({
    ready,
    shape: 'book',
    wanted: () => !stageState().preview && placeOf('education')?.parentElement?.dataset.book === 'open',
  });
  useStageFrame(({ dt }) => {
    const obj = root.current;
    const director = stage.director;
    if (!obj || !turning.current || !director) return;
    obj.visible = amount.current > 0;
    if (!obj.visible) return;
    obj.position.copy(director.metal.position);
    obj.rotation.copy(director.metal.rotation);
    obj.scale.copy(director.metal.scale);
    const leaf = turning.current.children[0] as Mesh;
    const material = leaf.material as ShaderMaterial;
    const angle = material.uniforms.uAngle!;
    const calm = stageState().motion === 'reduced';
    const target = calm ? 1.1 : amount.current * (1.36 - pointer.x * 0.75);
    angle.value = calm ? target : damp(angle.value, target, 7, dt);
    if (Math.abs(angle.value - target) > 0.002) stageLoop.poke(240);
  });
  return (
    <group ref={root} visible={false}>
      <group rotation-x={0.86}>
        {[-1, 1].map((sign) => (
          <group key={sign}>
            <mesh position={[sign * 0.508, -0.214, 0]} rotation-z={sign * 0.06}>
              <boxGeometry args={[1.02, 0.074, 1.465]} />
              <meshBasicMaterial color="#086244" />
            </mesh>
            <mesh position={[sign * 0.47, -0.092, 0]} rotation-z={sign * 0.085}>
              <boxGeometry args={[0.935, 0.15, 1.322]} />
              <meshBasicMaterial color="#c6b997" />
            </mesh>
            {Array.from({ length: 6 }, (_, i) => (
              <mesh key={i} position={[sign * 0.47, -0.16 + i * 0.023, 0]} rotation-z={sign * 0.085}>
                <boxGeometry args={[0.94, 0.008, 1.33]} />
                <meshBasicMaterial color="#efe5c9" />
              </mesh>
            ))}
          </group>
        ))}
        <Leaf angle={0} />
        <Leaf angle={Math.PI} />
        <group ref={turning} position-y={0.007}>
          <Leaf angle={0.02} />
        </group>
        <mesh position={[0.132, -0.115, 0.67]} rotation-z={-0.1}>
          <boxGeometry args={[0.078, 0.012, 0.49]} />
          <meshBasicMaterial color="#259568" />
        </mesh>
      </group>
    </group>
  );
}
