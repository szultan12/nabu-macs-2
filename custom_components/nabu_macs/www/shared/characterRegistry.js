// Asset names and calibration belong here, never in the animation engine.
const targets=['jawOpen','blinkLeft','blinkRight','eyeWideLeft','eyeWideRight','browUpLeft','browUpRight','browDownLeft','browDownRight','smile','frown','smirkLeft','smirkRight','mouthWide','mouthNarrow','gazeLeft','gazeRight','gazeUp','gazeDown'];
const freeze=value=>{Object.values(value).forEach(v=>{if(v&&typeof v==='object')freeze(v);});return Object.freeze(value);};
export const CHARACTERS=freeze({
    nabu_default:{id:'nabu_default',name:'Nabu',modelPath:'../models/nabu-mouth-final.glb',
        rigProfile:'nabu-face-19',morphs:Object.fromEntries(targets.map(k=>[k,k])),bones:{head:'NabuHead'},
        camera:{yaw:-Math.PI/2,distance:1.65,targetY:.12},lighting:[2,3,1.5],
        motion:{head:true,breathing:true},capabilities:{speech:true,blink:false,gaze:'stilizált morph',emotions:24},
        warning:'A tekintet stilizált arcfelület-deformáció, nem külön forgatható szemgolyó.'}
});
export function getCharacter(id){return Object.hasOwn(CHARACTERS,id)?CHARACTERS[id]:CHARACTERS.nabu_default;}
export function characterModelUrl(profile){return new URL(profile.modelPath,import.meta.url).href;}
