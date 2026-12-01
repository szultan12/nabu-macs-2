import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { EMOTIONS,MOODS,CHANNELS,normalizeEmotionConfig,normalizeMood } from '../custom_components/nabu_macs/www/shared/emotions.js';
import { mixEmotion,interpolatePose,expressionAt,mouthPath } from '../custom_components/nabu_macs/www/frontend/scripts/emotionMixer.js';
import { createEmotionController } from '../custom_components/nabu_macs/www/frontend/scripts/emotionController.js';
test('24 selectable emotional profiles animate eyes, eyebrows, mouth and head with finite geometry',()=>{
    assert.equal(Object.keys(EMOTIONS).length,26);assert.equal(MOODS.length,24);assert.equal(normalizeMood('sleeping'),'idle');assert.equal(normalizeMood('sleepy'),'idle'); const signatures=new Set();
    for(const id of MOODS){const p=mixEmotion(id),a=expressionAt(p,0),b=expressionAt(p,1.2);
        assert.notEqual(a.eyeL,b.eyeL,id);assert.notEqual(a.browY,b.browY,id);assert.notEqual(a.curve,b.curve,id);assert.notEqual(a.tilt,b.tilt,id);
        assert.ok(CHANNELS.every(k=>Number.isFinite(p[k])));assert.ok(!mouthPath(a).includes('NaN')); signatures.add(JSON.stringify(p));}
    assert.equal(signatures.size,24);
});
test('intensity endpoints, weighted mixing, interpolation and malformed input',()=>{
    assert.deepEqual(mixEmotion('angry',{emotion_intensity:0}),mixEmotion('idle'));
    const mixed=mixEmotion('idle',{emotion_mix:{happy:3,excited:1,unknown:99}});
    for(const k of CHANNELS) assert.ok(Math.abs(mixed[k]-(EMOTIONS.happy[k]*.75+EMOTIONS.excited[k]*.25))<1e-9);
    assert.deepEqual(interpolatePose(mixed,mixEmotion('sad'),0),mixed);
    assert.equal(normalizeEmotionConfig({emotion_intensity:NaN}).emotion_intensity,100);
    assert.deepEqual(normalizeEmotionConfig({emotion_mix:{__proto__:{},bad:3,angry:-1}}).emotion_mix,{});
});
test('Python service/select catalog matches frontend emotional IDs',async()=>{
    const source=await fs.readFile(new URL('../custom_components/nabu_macs/const.py',import.meta.url),'utf8');
    const ids=[...source.split('MOODS = (')[1].split(')')[0].matchAll(/"([a-z]+)"/g)].map(m=>m[1]);
    assert.deepEqual(ids.sort(),[...MOODS].sort());
});
export function fakeRenderer(options={}){
    const nodes=new Map(), classes=new Set(),frames=new Map();let n=0,time=0;
    const node=()=>({style:{setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}},setAttribute(k,v){this[k]=v}});
    for(const id of ['face','emotion-mouth']) nodes.set(id,node());
    const doc={getElementById:id=>nodes.get(id),querySelectorAll:()=>[node(),node()],documentElement:node(),body:{classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k)}}};
    const controller=createEmotionController({doc,request:fn=>{frames.set(++n,fn);return n},cancel:id=>frames.delete(id),now:()=>time,...options});
    return {controller,frames,nodes,step(t){time=t;const f=[...frames.values()];frames.clear();f.forEach(fn=>fn(t))}};
}

test('100 renderer mount/pause/dispose cycles leave no pending animation frames',()=>{
    for(let i=0;i<100;i++){
        const h=fakeRenderer();h.controller.configure({});h.controller.setMood(MOODS[i%MOODS.length]);
        for(let t=16;t<400;t+=16)h.step(t);
        assert.equal(h.frames.size,1);
        h.controller.setPaused(true);assert.equal(h.frames.size,0);
        h.controller.setPaused(false);assert.equal(h.frames.size,1);
        h.controller.dispose();h.step(1000);assert.equal(h.frames.size,0);
    }
});
test('controller transitions, pauses, resumes, disables and disposes without pending frames',()=>{
    const h=fakeRenderer();h.controller.configure({});h.controller.setMood('furious');h.step(500);h.step(1000);
    assert.equal(h.controller.getState().mood,'furious');assert.equal(h.controller.getState().enabled,true);
    h.controller.setPaused(true);assert.equal(h.frames.size,0);h.controller.setPaused(false);assert.equal(h.frames.size,1);
    h.controller.configure({emotion_enabled:false});assert.equal(h.frames.size,0);
    h.controller.configure({emotion_enabled:true});assert.equal(h.frames.size,1);h.controller.dispose();assert.equal(h.frames.size,0);
});

test('configuration emotion retargets the renderer instead of leaving its previous mood active',()=>{
    const h=fakeRenderer();h.controller.configure({emotion:'idle',emotion_enabled:true,transition_ms:0});h.step(16);
    h.controller.configure({emotion:'surprised',emotion_intensity:100,transition_ms:0});h.step(64);
    assert.equal(h.controller.getState().mood,'surprised');
    assert.deepEqual(h.controller.getState().pose,mixEmotion('surprised',{emotion_intensity:100,transition_ms:0}));
    h.controller.configure({emotion:'laughing',emotion_intensity:50,emotion_mix:{},transition_ms:0});h.step(112);
    assert.equal(h.controller.getState().mood,'laughing');
    assert.deepEqual(h.controller.getState().pose,mixEmotion('laughing',{emotion_intensity:50,emotion_mix:{},transition_ms:0}));
    h.controller.dispose();
});
