import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMotionConfig,DEFAULT_MEDIA_PLAYER } from '../custom_components/nabu_macs/www/shared/motionConfig.js';
import { mediaPlayerSnapshot } from '../custom_components/nabu_macs/www/backend/mediaPlayerTracker.js';
import { createSpeechFx,speechStyle } from '../custom_components/nabu_macs/www/frontend/scripts/speechFx.js';
import { createNaturalMotionFx } from '../custom_components/nabu_macs/www/frontend/scripts/naturalMotionFx.js';
import { createAnimationCoordinator } from '../custom_components/nabu_macs/www/frontend/scripts/animationCoordinator.js';
import { mixEmotion } from '../custom_components/nabu_macs/www/frontend/scripts/emotionMixer.js';
import { harness } from './harness.js';
import { createEmotionController } from '../custom_components/nabu_macs/www/frontend/scripts/emotionController.js';
import { exportConfig,importConfig } from '../custom_components/nabu_macs/www/shared/configCodec.js';
import { faceWeights } from '../custom_components/nabu_macs/www/frontend/scripts/faceRig.js';
import { MOODS } from '../custom_components/nabu_macs/www/shared/emotions.js';

function animationHarness(options={}){
    const nodes=new Map(),frames=new Map();let id=0;
    const node=()=>({style:{removeProperty(){}},setAttribute(){}});
    for(const key of ['face','emotion-mouth'])nodes.set(key,node());
    const classes=new Set();
    const doc={getElementById:key=>nodes.get(key),querySelectorAll:()=>[],documentElement:node(),body:{classList:{toggle(key,value){value?classes.add(key):classes.delete(key);},contains:key=>classes.has(key),remove:key=>classes.delete(key)}}};
    const controller=createEmotionController({doc,request:fn=>{frames.set(++id,fn);return id},cancel:key=>frames.delete(key),now:()=>0,...options});
    return {controller,frames,step(t){const queue=[...frames.values()];frames.clear();queue.forEach(fn=>fn(t));}};
}
test('media snapshots start only for playing and stop for paused, idle, missing or unavailable',()=>{
    assert.equal(DEFAULT_MEDIA_PLAYER,'','the published default does not expose a developer-specific Home Assistant entity');
    for(const state of ['playing','paused','idle','unavailable',null])assert.equal(mediaPlayerSnapshot({states:{'media_player.test':{state}}},{speech_media_player:'media_player.test'}).playing,state==='playing');
    assert.equal(mediaPlayerSnapshot({states:{}}).playing,false);
    assert.equal(mediaPlayerSnapshot({states:{'media_player.test':{state:'playing'}}},{speech_media_player:'media_player.test'}).playing,true);
    assert.equal(mediaPlayerSnapshot({states:{'media_player.test':{state:'playing'}}},{speech_enabled:false,speech_media_player:'media_player.test'}).playing,false);
});
test('animation FPS accepts only 30 or 60 and defaults invalid values to 30',()=>{
    assert.equal(normalizeMotionConfig({}).animation_fps,30);
    assert.equal(normalizeMotionConfig({animation_fps:'60'}).animation_fps,60);
    for(const invalid of [0,24,45,120,'fast',null])assert.equal(normalizeMotionConfig({animation_fps:invalid}).animation_fps,30);
    assert.equal(importConfig(exportConfig({animation_fps:60})).animation_fps,60);
});
test('one elapsed-time RAF loop targets 30/60 FPS independent of quality and disposes cleanly',()=>{
    const drawCounts=[];
    for(const fps of [30,60]){
        let draws=0;const h=animationHarness({onPose:()=>draws++});
        h.controller.configure({emotion_enabled:true,animation_fps:fps,quality:'low'});
        for(let t=0;t<=1000;t+=1000/60)h.step(t);
        drawCounts.push(draws);
        assert.equal(h.frames.size,1,'one pending animation frame at a time');
        h.controller.dispose();assert.equal(h.frames.size,0);
    }
    assert.ok(drawCounts[0]>=28&&drawCounts[0]<=32,`30 FPS produced ${drawCounts[0]} updates`);
    assert.ok(drawCounts[1]>=58&&drawCounts[1]<=62,`60 FPS produced ${drawCounts[1]} updates`);
});
test('switching FPS in place reuses the same RAF and pause/resume releases it',()=>{
    let draws=0;const h=animationHarness({onPose:()=>draws++});
    h.controller.configure({animation_fps:30});
    for(let t=0;t<=500;t+=1000/60)h.step(t);
    const at30=draws;assert.ok(at30>=13&&at30<=17);
    h.controller.configure({animation_fps:60});
    assert.equal(h.frames.size,1,'switch keeps one pending callback');
    for(let t=516.6667;t<=1000;t+=1000/60)h.step(t);
    assert.ok(draws-at30>=27&&draws-at30<=32,`60 FPS after switch produced ${draws-at30} updates`);
    h.controller.setPaused(true);assert.equal(h.frames.size,0);
    h.controller.setPaused(false);assert.equal(h.frames.size,1);
    h.controller.dispose();assert.equal(h.frames.size,0);
});
test('three speech styles differ, auto follows emotion, stop and disable restore neutral overlay',()=>{
    const result=[];
    for(const style of ['normal','excited','grumpy']){const fx=createSpeechFx(()=>.7),c=normalizeMotionConfig({speech_style:style});fx.setPlaying(true);fx.sample(1000,'idle',c);result.push(fx.sample(1040,'idle',c).open);fx.setPlaying(false);assert.equal(fx.sample(1100,'idle',c).open,0);}
    assert.equal(new Set(result).size,3);assert.equal(speechStyle('auto','angry'),'grumpy');assert.equal(speechStyle('auto','excited'),'excited');
});
test('speech adds subtle eye and brow motion without mutating or replacing the emotion pose',()=>{
    const fx=createSpeechFx(()=>.7),c=normalizeMotionConfig({speech_style:'normal'}),base=mixEmotion('happy');
    fx.setPlaying(true);
    assert.equal(fx.sample(1000,'happy',c,base).open,0,'attack starts at rest');
    const speaking=fx.sample(1040,'happy',c,base);
    assert.ok(speaking.pose);
    assert.notEqual(speaking.pose.eyeL,base.eyeL);
    assert.notEqual(speaking.pose.browY,base.browY);
    assert.equal(speaking.pose.curve,base.curve);
    assert.equal(base.eyeL,mixEmotion('happy').eyeL);
    fx.setPlaying(false);
    assert.equal(fx.sample(1100,'happy',c,base).pose,undefined);
});
test('speech test uses the shared speech controller for 8 seconds and composes with real player playback',()=>{
    const timers=new Map(),states=[];let nextId=0,delay=0;
    const fx=createAnimationCoordinator({random:()=>.7,setTimer:(fn,ms)=>{delay=ms;const id=++nextId;timers.set(id,fn);return id;},clearTimer:id=>timers.delete(id),onSpeechTestState:active=>states.push(active)});
    fx.configure({speech_enabled:true,speech_style:'normal'});
    assert.equal(fx.testSpeech(8000),true);assert.equal(delay,8000);assert.equal(fx.getState().speechTestActive,true);
    const mouth=mixEmotion('idle');assert.equal(fx.sample(100,mouth,'idle').open,0);assert.ok(fx.sample(140,mouth,'idle').open>0,'test animates the same speech mouth overlay without a player');
    fx.media({playing:true});const stopTest=[...timers.values()][0];timers.clear();stopTest();
    assert.equal(fx.getState().speechTestActive,false);assert.equal(fx.getState().speaking,true,'real player keeps speech active after the test expires');
    fx.media({playing:false});assert.equal(fx.sample(900,mouth,'idle').open,0,'player stop restores a quiet mouth');
    assert.equal(fx.testSpeech(8000),true);const stopAgain=[...timers.values()][0];timers.clear();stopAgain();
    assert.equal(fx.sample(1200,mouth,'idle').open,0,'test expiry restores the base mouth');
    assert.deepEqual(states,[true,false,true,false]);fx.dispose();assert.equal(timers.size,0);
});
test('natural motion keeps eyes open and pointer gaze works; disabled layer is neutral',()=>{
    const fx=createNaturalMotionFx(()=>.1),c=normalizeMotionConfig(),pose=mixEmotion('idle');
    fx.sample(0,pose,c);assert.equal(fx.sample(75,pose,c).blink,1);assert.equal(fx.sample(365,pose,c).blink,1);
    fx.pointer(1,-1,400);fx.sample(410,pose,c);const p=fx.sample(510,pose,c);assert.ok(p.gazeX>0&&p.gazeY<0);
    assert.equal(fx.sample(500,pose,{...c,natural_motion_enabled:false}).blink,1);
});
test('angry pose keeps eyes open and gaze easing is time based',()=>{
    const pose=mixEmotion('angry'),c=normalizeMotionConfig({blink_interval:2}),fx=createNaturalMotionFx(()=>.7);
    assert.ok(fx.sample(1800,pose,c).blink===1);
    assert.equal(fx.sample(1875,pose,c).blink,1);
    const fx1=createNaturalMotionFx(()=>.7),fx2=createNaturalMotionFx(()=>.7);fx1.pointer(1,0,2000);fx2.pointer(1,0,2000);
    fx1.sample(2000,pose,c);fx2.sample(2000,pose,c);
    fx1.sample(2016,pose,c);const oneFrame=fx1.sample(2032,pose,c).gazeX;
    const sameElapsed=fx2.sample(2032,pose,c).gazeX;
    assert.ok(Math.abs(oneFrame-sameElapsed)<.01);
});
test('coordinator keeps emotion during speech; long idle cannot sleep',()=>{
    const fx=createAnimationCoordinator({random:()=>.7}),base=mixEmotion('idle');
    fx.configure({idle_enabled:true,idle_bored_seconds:5,idle_sleepy_seconds:10,idle_sleep_seconds:15});
    assert.equal(fx.sample(6000,base,'idle').idle,'bored');assert.equal(fx.sample(11000,base,'idle').idle,'bored');assert.equal(fx.sample(16000,base,'idle').idle,'bored');assert.equal(fx.sample(86400000,base,'idle').idle,'bored');
    fx.activity();assert.equal(fx.sample(16001,base,'idle').idle,'idle');fx.media({playing:true});assert.equal(fx.sample(16050,base,'angry').open,0);assert.ok(fx.sample(16100,base,'angry').open>0);assert.deepEqual(base,mixEmotion('idle'));fx.dispose();assert.equal(fx.getState().speaking,false);
});
test('all selectable emotions and speech overlays keep both eyelid morphs at zero',()=>{
    for(const mood of MOODS){
        const pose=mixEmotion(mood);
        for(const overlay of [{},{blink:0,blinkLeft:0,blinkRight:0},{blink:0,open:32,mouthWidth:1.2}]){
            const result=faceWeights(pose,overlay);
            assert.equal(result.blinkLeft,0,mood);assert.equal(result.blinkRight,0,mood);
            assert.ok(result.browUpLeft>=0&&result.browDownRight>=0);
        }
    }
});
test('legacy sleep and blink settings import as an open-eyed idle profile',()=>{
    const config=importConfig(JSON.stringify({schema:'nabu-macs',version:1,config:{type:'custom:nabu-macs-card',emotion:'sleeping',emotion_mix:{sleepy:80,happy:20},blink_enabled:true,blink_interval:2,idle_sleepy_seconds:10,idle_sleep_seconds:15}}));
    assert.equal(config.emotion,'idle');assert.deepEqual(config.emotion_mix,{happy:20});
    for(const key of ['blink_enabled','blink_interval','idle_sleepy_seconds','idle_sleep_seconds'])assert.equal(key in config,false,key);
    assert.equal(faceWeights(mixEmotion(config.emotion,config)).blinkLeft,0);
});
test('critical reaction blends in, preserves base mood and returns on its configured timer',()=>{
    let now=0;const fx=createAnimationCoordinator({random:()=>.7,now:()=>now}),base=mixEmotion('happy');fx.configure({personality_enabled:true});fx.setBaseMood('happy');
    assert.equal(fx.event({trigger:'washer_done'}),false,'ordinary events do not replace a manual mood');
    assert.equal(fx.event({trigger:'alarm'}),true);assert.equal(fx.sample(0,base,'happy').pose.eyeL,base.eyeL);
    now=175;const midway=fx.sample(175,base,'happy').pose;assert.notEqual(midway.eyeL,base.eyeL);
    now=350;const reacted=fx.sample(350,base,'happy').pose;assert.notEqual(reacted.eyeL,base.eyeL);
    now=12350;fx.sample(12350,base,'happy');now=12700;const restored=fx.sample(12700,base,'happy').pose;assert.equal(restored.eyeL,base.eyeL);fx.dispose();
});
test('card media update is deduplicated and disconnect stops speech',async()=>{
    const h=await harness(),{MacsCard}=await h.import('backend/MacsCard.js');const card=new MacsCard();card.setConfig({speech_media_player:'media_player.test'});card._iframeBootstrapped=true;
    card._hass={states:{'media_player.test':{state:'playing'}}};const sent=[];card._postToIframe=p=>sent.push(p);
    card._sendMediaToIframe();card._sendMediaToIframe();assert.equal(sent.length,1);assert.equal(sent[0].playing,true);card.disconnectedCallback();assert.equal(sent.filter(p=>p.type==='nabu_macs:media').at(-1).playing,false);
});
test('speech-test request is transient, matched to the editor config and delivered only to the loaded iframe',async()=>{
    const h=await harness(),{MacsCard}=await h.import('backend/MacsCard.js'),card=new MacsCard();card.setConfig({emotion:'idle',speech_enabled:true,speech_style:'normal'});
    const sent=[];card._postToIframe=payload=>sent.push(payload);card._iframeBootstrapped=true;card._messageDisconnected=false;
    card._onSpeechTestRequest({detail:{config:{emotion:'idle',speech_enabled:true,speech_style:'normal'}}});
    assert.equal(sent.length,1);assert.equal(sent[0].type,'nabu_macs:speech_test');assert.equal(sent[0].recipient,'frontend');
    card._onSpeechTestRequest({detail:{config:{emotion:'idle',speech_enabled:true,speech_style:'auto'}}});assert.equal(sent.length,1,'another editor config does not start the test');
    assert.equal(card._config.speech_style,'normal','the test request does not change saved card settings');card.disconnectedCallback();
});
