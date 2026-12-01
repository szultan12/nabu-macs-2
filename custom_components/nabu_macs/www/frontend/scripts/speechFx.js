export const SPEECH_STYLES=Object.freeze({normal:{period:155,open:28,nod:1.8},excited:{period:95,open:42,nod:3},grumpy:{period:235,open:16,nod:.8}});
export function speechStyle(style,mood){return style!=='auto'?style:(['excited','happy','laughing','troll'].includes(mood)?'excited':['angry','furious','grumpy','annoyed'].includes(mood)?'grumpy':'normal');}
export function createSpeechFx(random=Math.random){
    let playing=false,next=0,opening=0,width=1,start=0,duration=155,amplitude=0,fromWidth=1,targetWidth=1,nod=0;
    return {
        setPlaying(value){if(playing!==!!value){playing=!!value;next=0;opening=0;width=1;}},
        sample(time,mood,config,pose){
            if(!playing || !config.speech_enabled || config.reduced_motion)return {open:0,mouthWidth:1,headY:0};
            const p=SPEECH_STYLES[speechStyle(config.speech_style,mood)]||SPEECH_STYLES.normal;
            if(time>=next){start=time;amplitude=random()<.18?0:p.open*(.3+random()*.7);fromWidth=width;targetWidth=.82+random()*.35;
                duration=p.period*(.8+random()*.9)/config.speech_speed;next=time+duration;nod=random()<.3?(random()-.5)*p.nod:0;}
            const phase=Math.max(0,Math.min(1,(time-start)/duration)),ease=t=>t*t*(3-2*t);
            // Attack, short sustain, slower release; every syllable returns smoothly.
            const envelope=phase<.3?ease(phase/.3):phase<.48?1:1-ease((phase-.48)/.52);
            opening=amplitude*envelope;width=fromWidth+(targetWidth-fromWidth)*ease(phase);
            // Speech is an additive expression layer: preserve the selected emotion and
            // only let active syllables make small eye/brow adjustments.
            const face=pose&&opening>0?{...pose}:undefined;
            if(face){
                const beat=Math.sin(time/(p.period*1.7));
                const emphasis=opening/Math.max(1,p.open);
                const styleLift=p===SPEECH_STYLES.excited?1:p===SPEECH_STYLES.grumpy?-1:0;
                face.eyeL=Math.max(.025,face.eyeL+beat*.035*emphasis);
                face.eyeR=Math.max(.025,face.eyeR+Math.sin(time/(p.period*1.9)+.8)*.03*emphasis);
                face.browY+=(-1.3+styleLift*1.2)*emphasis;
                face.browL+=styleLift*1.1*emphasis;
                face.browR-=styleLift*1.1*emphasis;
            }
            return {open:opening,mouthWidth:width,headY:config.head_enabled?nod*envelope*config.head_intensity:0,pose:face};
        },
        get playing(){return playing;},
        dispose(){playing=false;opening=0;next=0;},
    };
}
