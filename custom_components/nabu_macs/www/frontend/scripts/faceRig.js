import { getCharacter } from '../../shared/characterRegistry.js';
// Canonical morph interface for a calibrated derivative. Never invents missing targets.
export const FACE_TARGETS=Object.freeze(['jawOpen','blinkLeft','blinkRight','eyeWideLeft','eyeWideRight','browUpLeft','browUpRight','browDownLeft','browDownRight','smile','frown','smirkLeft','smirkRight','mouthWide','mouthNarrow','gazeLeft','gazeRight','gazeUp','gazeDown']);
const clamp=x=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
export function faceWeights(p,overlay={}){
    const gazeX=(p.gazeX||0)+(overlay.gazeX||0),gazeY=(p.gazeY||0)+(overlay.gazeY||0);
    return {jawOpen:clamp(((p.open||0)+(overlay.open||0))/60),blinkLeft:0,blinkRight:0,
        browUpLeft:clamp(-p.browL/30),browUpRight:clamp(p.browR/30),browDownLeft:clamp(p.browL/30),browDownRight:clamp(-p.browR/30),
        eyeWideLeft:clamp(((p.eyeL??1)-1)/.35),eyeWideRight:clamp(((p.eyeR??1)-1)/.35),
        smile:clamp(p.curve/44),frown:clamp(-p.curve/25),smirkLeft:clamp(-(p.asym||0)/24),smirkRight:clamp((p.asym||0)/24),
        mouthWide:clamp(((p.width||100)*(overlay.mouthWidth||1)-100)/40),mouthNarrow:clamp((100-(p.width||100)*(overlay.mouthWidth||1))/45),
        gazeLeft:clamp(-gazeX/25),gazeRight:clamp(gazeX/25),gazeUp:clamp(-gazeY/25),gazeDown:clamp(gazeY/25)};
}
export function bindFaceRig(root,profile=getCharacter()){
    const meshes=[];root.traverse(n=>{if(n.morphTargetDictionary&&n.morphTargetInfluences)meshes.push(n);});
    const supported=new Set(meshes.flatMap(n=>Object.keys(n.morphTargetDictionary)));
    const mapping=profile.morphs||{},bindings=[],boneBindings=[];
    for(const [channel,target] of Object.entries(mapping))for(const mesh of meshes){
        const name=typeof target==='string'?target:target.name,index=mesh.morphTargetDictionary[name];
        if(index!==undefined)bindings.push({mesh,index,channel,scale:typeof target==='string'?1:(target.scale??1)});
    }
    // Optional rotational channels for future calibrated rigs. Missing bones fail softly.
    // Do not map the head bone here as well as in profile.bones.head: one owner per bone.
    for(const [channel,target] of Object.entries(profile.boneChannels||{})){
        const bone=root.getObjectByName?.(target.name);
        if(bone?.isBone&&['x','y','z'].includes(target.axis)&&Number.isFinite(target.radians)&&target.name!==profile.bones?.head)
            boneBindings.push({bone,channel,axis:target.axis,radians:target.radians,rest:bone.rotation[target.axis]});
    }
    return {snapshot(){return meshes.map(n=>Object.fromEntries(FACE_TARGETS.map(k=>{
        const target=mapping[k],name=typeof target==='string'?target:target?.name,i=n.morphTargetDictionary[name];
        return [k,i===undefined?null:n.morphTargetInfluences[i]];
    })));},missing:FACE_TARGETS.filter(k=>![...bindings,...boneBindings].some(b=>b.channel===k)),supported:[...supported],
    apply(p,o,readback=false){
        const weights=faceWeights(p,o);let changed=false;const applied=readback?{}:null;
        for(const {mesh,index,channel,scale} of bindings){const v=clamp((weights[channel]||0)*scale);
            if(Math.abs(mesh.morphTargetInfluences[index]-v)>1e-6){mesh.morphTargetInfluences[index]=v;changed=true;}
            if(applied)applied[channel]=mesh.morphTargetInfluences[index];
        }
        for(const {bone,channel,axis,radians,rest} of boneBindings){const v=rest+(weights[channel]||0)*radians;if(Math.abs(bone.rotation[axis]-v)>1e-6){bone.rotation[axis]=v;changed=true;}}
        return {changed,weights,applied};
    }};
}
