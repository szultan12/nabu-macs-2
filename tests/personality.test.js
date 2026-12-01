import test from 'node:test';
import assert from 'node:assert/strict';
import { createReactionEngine } from '../custom_components/nabu_macs/www/frontend/scripts/reactionEngine.js';
import { normalizePersonalityConfig,normalizeRule,BUILTIN_REACTIONS } from '../custom_components/nabu_macs/www/shared/personalityConfig.js';
import { ReactionTracker } from '../custom_components/nabu_macs/www/backend/reactionTracker.js';
import { deferred,tick } from './harness.js';
test('personality is opt-in, protects manual mood, prioritizes alarms and expires to base',()=>{
    let time=1000;const engine=createReactionEngine({now:()=>time});assert.equal(engine.trigger({trigger:'alarm'}),false);
    engine.configure({personality_enabled:true});assert.equal(engine.trigger({trigger:'washer_done'},'grumpy'),false);
    assert.equal(engine.trigger({trigger:'washer_done'}),true);assert.equal(engine.trigger({trigger:'washer_done'}),false);
    assert.equal(engine.trigger({trigger:'alarm'},'grumpy'),true);assert.equal(engine.sample().mood,'shocked');
    time=14000;assert.equal(engine.sample(),null);engine.dispose();assert.equal(engine.getState().queued,0);
});
test('rule validation bounds memory and forbids broad state_changed subscriptions',()=>{
    assert.equal(normalizeRule({event_type:'*'}),null);assert.equal(normalizeRule({event_type:'state_changed'}),null);
    assert.equal(normalizeRule({event_type:'automation_triggered'}),null);assert.equal(normalizeRule({event_type:'call_service'}),null);
    const r=normalizeRule({event_type:'state_changed',match:{entity_id:'sensor.demo'},text:'x'.repeat(1000),duration:999});assert.equal(r.text.length,240);assert.equal(r.duration,30);
    const timing=normalizeRule({event_type:'alarm',delay:99,transition_ms:-5,cooldown:-1});assert.equal(timing.delay,10);assert.equal(timing.transition_ms,0);assert.equal(timing.cooldown,0);
    assert.equal(normalizePersonalityConfig({reaction_rules:Array(100).fill({event_type:'test'})}).reaction_rules.length,32);
    assert.equal(BUILTIN_REACTIONS.assist_listening.mood,'listening');assert.equal(BUILTIN_REACTIONS.assist_processing.mood,'thinking');assert.equal(BUILTIN_REACTIONS.assist_responding.mood,'happy');
});
test('reaction delay, duration, priority preemption and manual mood guard are deterministic',()=>{
    let time=0;const engine=createReactionEngine({now:()=>time});engine.configure({personality_enabled:true});
    assert.equal(engine.trigger({trigger:'assist_success'},'grumpy'),false);
    engine.configure({reaction_override_manual:true});assert.equal(engine.trigger({trigger:'assist_success'},'grumpy'),true);
    assert.equal(engine.sample().mood,'happy');engine.trigger({trigger:'alarm'});assert.equal(engine.sample().mood,'shocked');
    time=11999;assert.equal(engine.sample().mood,'shocked');time=12000;assert.equal(engine.sample(),null);
    engine.trigger({trigger:'custom',rule:{event_type:'custom',mood:'curious',priority:70,delay:2,duration:3,transition_ms:500}});
    assert.equal(engine.sample(),null);time=13999;assert.equal(engine.sample(),null);time=14000;assert.equal(engine.sample().mood,'curious');time=17000;assert.equal(engine.sample(),null);
});
test('repeated Assist failures progress from confused to annoyed; success clears the streak',()=>{
    let time=1000;const engine=createReactionEngine({now:()=>time});engine.configure({personality_enabled:true});
    engine.trigger({trigger:'assist_failure'});assert.equal(engine.sample().mood,'confused');time=5000;
    engine.trigger({trigger:'assist_failure'});assert.equal(engine.sample().mood,'annoyed');time=10000;
    engine.trigger({trigger:'assist_success'});time=15000;engine.trigger({trigger:'assist_failure'});assert.equal(engine.sample().mood,'confused');engine.dispose();
});
test('stale Assist failures do not accumulate across a long idle period',()=>{
    let time=1000;const engine=createReactionEngine({now:()=>time});engine.configure({personality_enabled:true});engine.trigger({trigger:'assist_failure'});time=125000;engine.trigger({trigger:'assist_failure'});assert.equal(engine.sample().mood,'confused');engine.dispose();
});
test('satellite success and failure outcomes map correctly and disposal clears its timer',async()=>{
    const originalSet=globalThis.setTimeout,originalClear=globalThis.clearTimeout,cleared=[];let timerId=0;
    const hadWindow=Object.hasOwn(globalThis,'window'),originalWindow=globalThis.window;globalThis.window={};
    globalThis.setTimeout=()=>++timerId;globalThis.clearTimeout=id=>cleared.push(id);
    try{
        const {SatelliteTracker}=await import('../custom_components/nabu_macs/www/backend/assistSatellite.js');
        const success=new SatelliteTracker();success.update('listening');success.update('processing');success.update('responding');success.update('idle');assert.equal(success.getOverrideMood(),'happy');success.dispose();assert.ok(cleared.includes(1));assert.equal(success.getOverrideMood(),null);
        const failure=new SatelliteTracker();failure.update('listening');failure.update('idle');assert.equal(failure.getOverrideMood(),'confused');failure.dispose();
    }finally{globalThis.setTimeout=originalSet;globalThis.clearTimeout=originalClear;if(hadWindow)globalThis.window=originalWindow;else delete globalThis.window;}
});
test('late event subscriptions are released on dispose and stale events cannot react',async()=>{
    const pending=deferred();let handler,closed=0,emitted=0;
    const tracker=new ReactionTracker(()=>emitted++),ha={connection:{subscribeEvents:fn=>{handler=fn;return pending.promise;}}};
    tracker.update(ha,{personality_enabled:true,reaction_rules:[{event_type:'test',match:{kind:'ok'}}]});await tick();tracker.dispose();pending.resolve(()=>closed++);await tick();handler({data:{kind:'ok'}});assert.equal(closed,1);assert.equal(emitted,0);
});
test('event tracker filters payload and reuses exactly one subscription per event type',async()=>{
    let count=0,handler,closed=0;const emitted=[];
    const tracker=new ReactionTracker(e=>emitted.push(e)),ha={connection:{subscribeEvents:async fn=>{count++;handler=fn;return()=>closed++;}}};
    const c={personality_enabled:true,reaction_rules:[{event_type:'test',match:{kind:'ok'}}]};tracker.update(ha,c);await tick();tracker.update(ha,c);handler({data:{kind:'bad'}});handler({data:{kind:'ok'}});
    assert.equal(count,1);assert.equal(emitted.length,1);tracker.update(ha,{personality_enabled:false});assert.equal(closed,1);
});
test('entity event filters match entity id and from/to state transitions',async()=>{
    let handler;const emitted=[],tracker=new ReactionTracker(e=>emitted.push(e));
    const rule={event_type:'state_changed',match:{entity_id:'alarm_control_panel.demo'},from_state:'armed',to_state:'triggered'};
    tracker.update({connection:{subscribeEvents:async fn=>{handler=fn;return()=>{};}}},{personality_enabled:true,reaction_rules:[rule]});await tick();
    const fire=(entity_id,from,to)=>handler({data:{entity_id,old_state:{state:from},new_state:{state:to}}});
    fire('alarm_control_panel.other','armed','triggered');fire('alarm_control_panel.demo','disarmed','triggered');fire('alarm_control_panel.demo','armed','disarmed');assert.equal(emitted.length,0);
    fire('alarm_control_panel.demo','armed','triggered');assert.equal(emitted.length,1);tracker.dispose();
});
test('automation and service events require and enforce their narrow filters',async()=>{
    const handlers={},emitted=[],tracker=new ReactionTracker(event=>emitted.push(event));
    const rules=[{event_type:'automation_triggered',match:{entity_id:'automation.demo'},mood:'happy'},{event_type:'call_service',match:{domain:'light',service:'turn_on'},mood:'excited'}];
    tracker.update({connection:{subscribeEvents:async(fn,type)=>{handlers[type]=fn;return()=>{};}}},{personality_enabled:true,reaction_rules:rules});await tick();
    handlers.automation_triggered({data:{entity_id:'automation.other'}});handlers.automation_triggered({data:{entity_id:'automation.demo'}});
    handlers.call_service({data:{domain:'switch',service:'turn_on'}});handlers.call_service({data:{domain:'light',service:'turn_off'}});handlers.call_service({data:{domain:'light',service:'turn_on'}});
    assert.deepEqual(emitted.map(item=>item.trigger),['automation_triggered','call_service']);tracker.dispose();
});
