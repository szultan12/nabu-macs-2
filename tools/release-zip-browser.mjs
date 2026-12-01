import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({headless:true,channel:'msedge',args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader']});
const page = await browser.newPage({viewport:{width:1200,height:900}});
const version = '2.0.1';
const requests = [], errors = [], missing = [];
page.on('request', request => requests.push(request.url()));
page.on('pageerror', error => errors.push(error.message));
page.on('response', response => {if(response.status()===404)missing.push(response.url());});
await page.route('**/shared/configCodec.js*', route => {
    const url = new URL(route.request().url());
    // A previous cached module deliberately lacks cleanCardConfig.
    if (!url.searchParams.has('v')) return route.fulfill({status:200,contentType:'text/javascript',body:'export const staleConfigCodec=true;'});
    return route.continue();
});
try {
    await page.goto(`http://127.0.0.1:8130/nabu_macs/macs.html?v=${version}`);
    await page.evaluate(async () => {
        await import('/nabu_macs/macs.js?v=2.0.1');
        const Card=customElements.get('nabu-macs-card');
        const Editor=customElements.get('nabu-macs-card-editor-v2');
        if (!Card || !Editor) throw Error('Card or editor custom element missing');
        const card=new Card(), editor=Card.getConfigElement();
        const config={type:'custom:nabu-macs-card',emotion:'happy',emotion_debug:true,speech_enabled:true,personality_enabled:true};
        const hass={states:{},connection:{subscribeEvents:async()=>()=>{}},callWS:async()=>({pipelines:[]})};
        card.setConfig(config);card.hass=hass;card.style.cssText='display:block;width:500px;height:500px';
        editor.setConfig(config);editor.hass=hass;
        document.body.replaceChildren(card,editor);
        window.releaseCard=card;window.releaseEditor=editor;
    });
    await page.waitForFunction(()=>window.releaseCard?._iframeBootstrapped,{timeout:60000});
    const frame=page.frames().find(item=>item!==page.mainFrame()&&item.url().includes('/macs.html?v=2.0.1'));
    assert.ok(frame,'versioned Lovelace iframe');
    await frame.waitForFunction(()=>window.nabuEmotionSnapshot?.().rig.loaded,{timeout:60000});
    const state=await frame.evaluate(()=>window.nabuEmotionSnapshot());
    assert.equal(state.rig.character,'nabu_default');
    assert.equal(state.rig.missing.length,0);
    assert.equal(Object.keys(state.rig.meshes[0]).length,19);
    assert.equal(state.rig.meshes[0].blinkLeft,0);
    assert.equal(state.rig.meshes[0].blinkRight,0);
    const moods=await page.evaluate(()=>[...window.releaseEditor.shadowRoot.querySelector('#setting-emotion').options].map(option=>option.value));
    assert.equal(moods.length,24);
    assert.ok(!moods.includes('sleepy')&&!moods.includes('sleeping'));
    const scripts=requests.filter(value=>new URL(value).pathname.endsWith('.js')&&new URL(value).pathname.startsWith('/nabu_macs/'));
    assert.ok(scripts.length>20,`only ${scripts.length} JavaScript requests`);
    assert.ok(scripts.every(value=>new URL(value).searchParams.get('v')===version),`unversioned modules: ${scripts.filter(value=>new URL(value).searchParams.get('v')!==version)}`);
    assert.ok(scripts.some(value=>value.includes('/shared/configCodec.js?v=2.0.1')));
    assert.ok(scripts.some(value=>value.includes('/frontend/scripts/MacsFrontend.js?v=2.0.1')));
    assert.ok(scripts.some(value=>value.includes('/backend/MacsCardEditor.js?v=2.0.1')));
    assert.deepEqual(missing,[]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({cardRegistered:true,editorRegistered:true,modelLoaded:true,morphs:19,emotions:moods.length,versionedModules:scripts.length,missing,errors},null,2));
} finally { await browser.close(); }
