'use client'
import {useLayoutEffect,useRef} from 'react'
import {Color,type Group,type InstancedMesh,Object3D} from 'three'
import {useAnchoredGroup,useStageFrame,useCompiled,getProgress,stageLoop} from '@/stage/hooks'
import {stageState} from '@/stage/store'
import {city,level} from '@/features/coding/city'
export default function City(){
const group=useRef<Group>(null),tower=useRef<InstancedMesh>(null)
const days=city(s=>s.days)
const selected=city(s=>s.selected)
const ready=useCompiled(group,days)
const last=useRef(-1)
useAnchoredGroup('city',group,{fit:'width'})
useLayoutEffect(()=>{
last.current=-1
stageLoop.poke()
},[days,selected])
useStageFrame(()=>{
const root=group.current,mesh=tower.current
if(!root||!mesh)return
root.visible=ready.current&&!!days.length&&stageState().phase!=='departing'
if(!root.visible)return
mesh.rotation.y=city.getState().angle
const progress=stageState().motion==='reduced'?1:Math.min(1,getProgress('buildings')*1.6)
if(last.current===progress)return
last.current=progress
const max=Math.max(...days.map(d=>d.count))
const obj=new Object3D(),color=new Color()
const cols=Math.ceil(days.length/7),unit=1.58/Math.max(cols,14)
days.forEach(({count},i)=>{
const strength=level(count,max),p=1-Math.pow(1-Math.min(1,progress*(1.5-i/days.length*.5)),3)
const h=.009+.23*strength*p
const x=(Math.floor(i/7)-(cols-1)/2)*unit,z=(i%7-3)*unit*1.55
obj.position.set(p*x+(1-p)*(i%2?.22:-.22),h/2-.09+(1-p)*(.55+Math.sin(i)*.33),z)
obj.scale.set(unit*.82,h,unit*1.27)
obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix)
color.setHSL(.515,.68,count?.29+.46*strength:.14)
if(i===selected)color.set('#ffca78')
mesh.setColorAt(i,color)
})
mesh.instanceMatrix.needsUpdate=true
if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
mesh.count=days.length
})
return <group ref={group} visible={false} rotation={[.48,0,0]}>
<ambientLight intensity={.95}/><directionalLight position={[-3,5,2]} intensity={2.5}/>
<instancedMesh ref={tower} args={[undefined,undefined,366]} frustumCulled={false}><boxGeometry/><meshStandardMaterial roughness={.37} metalness={.18}/></instancedMesh>
</group>
}