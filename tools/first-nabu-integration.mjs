import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,channel:'msedge',args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1200,height:900}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.goto('http://127.0.0.1:8130/nabu_macs/preview.html');
  await page.evaluate(async()=>{
    await import('/nabu_macs/macs.js?v=2.0.1');
    const Card=customElements.get('nabu-macs-card');
    const card=document.createElement('nabu-macs-card');
    const editor=Card.getConfigElement();
    const hass={states:{},connection:{subscribeEvents:async()=>()=>{}},callWS:async()=>({pipelines:[]})};
    const config={type:'custom:nabu-macs-card',emotion:'idle',emotion_debug:true,diagnostics_enabled:true,speech_enabled:true,personality_enabled:true,assist_pipeline_enabled:false,assist_satellite_enabled:false};
    card.setConfig(config);card.hass=hass;card.style.cssText='display:block;width:500px;height:500px';editor.hass=hass;editor.setConfig(config);
    editor.addEventListener('config-changed',event=>{window.savedConfig=event.detail.config;card.setConfig(event.detail.config);});
    document.body.replaceChildren(card,editor);window.testCard=card;window.testEditor=editor;window.savedConfig=config;
  });
  await page.waitForFunction(()=>window.testCard?._iframeBootstrapped,{timeout:60000});
  const frame=page.frames().filter(item=>item.url().includes('macs.html')).at(-1);
  await frame.waitForFunction(()=>window.nabuEmotionSnapshot?.().rig.loaded,{timeout:60000});
  const initial=await frame.evaluate(()=>window.nabuEmotionSnapshot());
  assert.equal(initial.rig.character,'nabu_default');
  assert.equal(initial.rig.rigProfile,'nabu-face-19');
  assert.equal(initial.rig.missing.length,0);
  assert.equal(initial.rig.meshes[0].blinkLeft,0);
  const moods=await page.evaluate(()=>[...window.testEditor.shadowRoot.querySelector('#setting-emotion').options].map(option=>option.value));
  assert.equal(moods.length,24);
  assert.ok(!moods.includes('sleepy')&&!moods.includes('sleeping'));
  const seen=new Set();
  for(const mood of moods){
    await page.evaluate(id=>{const select=window.testEditor.shadowRoot.querySelector('#setting-emotion');select.value=id;select.dispatchEvent(new Event('change'));},mood);
    await frame.waitForFunction(id=>window.nabuEmotionSnapshot?.().controller.mood===id,mood);
    await page.waitForTimeout(120);
    const state=await frame.evaluate(()=>window.nabuEmotionSnapshot());
    assert.equal(state.rig.meshes[0].blinkLeft,0,mood);assert.equal(state.rig.meshes[0].blinkRight,0,mood);
    seen.add(mood);
  }
  assert.equal(seen.size,24);
  const afterEmotions=await frame.evaluate(()=>window.nabuEmotionSnapshot());
  assert.deepEqual(afterEmotions.rig.memory,initial.rig.memory);
  await page.evaluate(()=>window.testCard.setConfig({...window.savedConfig,emotion:'sleeping',blink_enabled:true,idle_sleep_seconds:15}));
  await frame.waitForFunction(()=>window.nabuEmotionSnapshot?.().controller.mood==='idle');
  await page.evaluate(()=>window.testCard._postToIframe({type:'nabu_macs:reaction',recipient:'frontend',trigger:'alarm'}));
  await frame.waitForFunction(()=>window.nabuEmotionSnapshot?.().reactionMood==='shocked');
  await page.evaluate(()=>window.testCard._postToIframe({type:'nabu_macs:mood',recipient:'frontend',mood:'listening'}));
  await frame.waitForFunction(()=>window.nabuEmotionSnapshot?.().controller.mood==='listening');
  await page.evaluate(()=>window.testCard._postToIframe({type:'nabu_macs:media',recipient:'frontend',playing:true}));
  await frame.waitForFunction(()=>window.nabuEmotionSnapshot?.().controller.framePending);
  const speech=[];
  for(let i=0;i<8;i++){await page.waitForTimeout(70);speech.push(await frame.locator('#avatar3d').evaluate(el=>JSON.parse(el.dataset.weights||'{}')));}
  assert.ok(speech.some(weights=>weights.jawOpen>0.02),'speech animates the final mouth');
  assert.ok(speech.every(weights=>weights.blinkLeft===0&&weights.blinkRight===0));
  await page.evaluate(()=>window.testCard._postToIframe({type:'nabu_macs:media',recipient:'frontend',playing:false}));
  await page.evaluate(()=>window.testEditor.shadowRoot.querySelector('#nabu-speech-test').click());
  await frame.waitForFunction(()=>document.documentElement.dataset.speaking==='true',{},{timeout:5000});
  await frame.waitForFunction(()=>Number(JSON.parse(document.getElementById('avatar3d').dataset.weights||'{}').jawOpen)>.02,{},{timeout:5000});
  await frame.locator('#avatar3d').screenshot({path:'docs/first-nabu/webgl-integrated-card.png'});
  const final=await frame.evaluate(()=>window.nabuEmotionSnapshot());
  assert.deepEqual(final.rig.memory,initial.rig.memory);
  const drawsBefore=Number(await frame.locator('#avatar3d').getAttribute('data-draws'));
  await page.waitForTimeout(1000);
  const drawsAfter=Number(await frame.locator('#avatar3d').getAttribute('data-draws'));
  console.log('rendered frames in one second',drawsAfter-drawsBefore);
  assert.ok(drawsAfter-drawsBefore>0&&drawsAfter-drawsBefore<=65,'shared WebGL render loop stays bounded');
  for(let cycle=0;cycle<3;cycle++){
    await page.evaluate(()=>{
      const old=window.testCard;old.remove();
      const Card=customElements.get('nabu-macs-card');const card=new Card();
      card.setConfig({...window.savedConfig,emotion:'idle',emotion_debug:true});
      card.hass={states:{},connection:{subscribeEvents:async()=>()=>{}},callWS:async()=>({pipelines:[]})};
      card.style.cssText='display:block;width:500px;height:500px';document.body.prepend(card);window.testCard=card;
    });
    await page.waitForFunction(()=>window.testCard?._iframeBootstrapped);
    const mounted=page.frames().filter(item=>item.url().includes('macs.html')).at(-1);
    await mounted.waitForFunction(()=>window.nabuEmotionSnapshot?.().rig.loaded);
    assert.deepEqual((await mounted.evaluate(()=>window.nabuEmotionSnapshot())).rig.memory,initial.rig.memory);
  }
  assert.deepEqual(errors,[]);
  await fs.writeFile('docs/first-nabu/integration-check.json',JSON.stringify({model:'nabu-mouth-final.glb',moods:moods.length,rigTargets:initial.rig.meshes[0],memory:initial.rig.memory,speechSamples:speech.length,renderedFrames:drawsAfter-drawsBefore,remountCycles:3,errors},null,2));
  console.log(JSON.stringify({model:'nabu-mouth-final.glb',moods:moods.length,speechSamples:speech.length,renderedFrames:drawsAfter-drawsBefore,remountCycles:3,memoryStable:true,errors},null,2));
}finally{await browser.close();}
