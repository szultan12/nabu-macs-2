import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,channel:'msedge',args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1100,height:850}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const send=async(type,payload={})=>page.evaluate(({type,payload})=>{
  document.querySelector('#character').contentWindow.postMessage({type:`nabu_macs:${type}`,sender:'backend',recipient:'frontend',...payload},location.origin);
},{type,payload});
const weights=frame=>frame.locator('#avatar3d').evaluate(el=>JSON.parse(el.dataset.weights||'{}'));
const open=async(frame,label)=>{
  const value=await weights(frame);
  assert.equal(value.blinkLeft,0,`${label}: left eye`);
  assert.equal(value.blinkRight,0,`${label}: right eye`);
};
try{
  await page.goto('http://127.0.0.1:8130/nabu_macs/preview.html');
  const frame=page.frames().find(item=>item.url().includes('macs.html'));
  await frame.waitForFunction(()=>document.querySelector('#avatar3d')?.dataset.loaded==='true',null,{timeout:60000});
  assert.equal(await frame.locator('#avatar3d').getAttribute('data-character'),'nabu_default');
  await open(frame,'reload');
  for(const mood of ['idle','happy','laughing','angry','sleepy','sleeping']){
    await send('mood',{mood});await page.waitForTimeout(140);await open(frame,`emotion ${mood}`);
  }
  await send('config',{config:{emotion:'idle',idle_enabled:true,idle_bored_seconds:5,idle_sleep_seconds:15,blink_enabled:true,blink_interval:2,natural_motion_enabled:true}});
  await page.waitForTimeout(5500);await open(frame,'idle');
  await send('media',{playing:true});await page.waitForTimeout(350);await open(frame,'speech');
  await send('reaction',{trigger:'assist_listening'});await page.waitForTimeout(350);await open(frame,'Assist');
  await send('config',{config:{personality_enabled:true,reaction_rules:[{event_type:'custom_sleep',mood:'sleeping'}]}});
  await send('reaction',{trigger:'custom_sleep'});await page.waitForTimeout(350);await open(frame,'personality');
  await frame.locator('#avatar3d').screenshot({path:'docs/first-nabu/webgl-open-eyes.png'});
  await page.reload();
  const refreshedFrame=page.frames().find(item=>item.url().includes('macs.html'));
  await refreshedFrame.waitForFunction(()=>document.querySelector('#avatar3d')?.dataset.loaded==='true',null,{timeout:60000});
  await open(refreshedFrame,'page reload');
  const candidatePage=await browser.newPage({viewport:{width:1100,height:850}});
  await candidatePage.route('**/models/nabu-mouth-final.glb',async route=>route.fulfill({status:200,contentType:'model/gltf-binary',body:await fs.readFile('custom_components/nabu_macs/www/models/nabu-animated.glb')}));
  await candidatePage.goto('http://127.0.0.1:8130/nabu_macs/preview.html');
  const candidateFrame=candidatePage.frames().find(item=>item.url().includes('macs.html'));
  await candidateFrame.waitForFunction(()=>document.querySelector('#avatar3d')?.dataset.loaded==='true',null,{timeout:60000});
  assert.equal(await candidateFrame.locator('#avatar3d').getAttribute('data-rig'),'calibrated');
  await open(candidateFrame,'original backup');
  await candidateFrame.locator('#avatar3d').screenshot({path:'docs/first-nabu/webgl-original-backup.png'});
  await candidatePage.close();
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({webgl:'passed',checks:14,errors},null,2));
}finally{await browser.close();}
