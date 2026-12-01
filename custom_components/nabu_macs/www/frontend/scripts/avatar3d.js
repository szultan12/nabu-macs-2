import { normalizeAvatarConfig } from '../../shared/avatarConfig.js';
import { bindFaceRig } from './faceRig.js';
import { EMOTIONS } from '../../shared/emotions.js';
import { getCharacter, characterModelUrl } from '../../shared/characterRegistry.js';

export function qualityPixelRatio(devicePixelRatio, quality) {
    const dpr=Number.isFinite(Number(devicePixelRatio))?Math.max(.5,Number(devicePixelRatio)):1;
    const profile=['low','balanced','high'].includes(quality)?quality:'balanced';
    const factor=profile==='low'?.75:profile==='high'?1.5:1;
    const ceiling=profile==='low'?1.25:profile==='balanced'?1.5:2;
    return Math.min(dpr*factor,ceiling);
}

// Shares the emotion renderer's clock. No second animation loop or HA connection.
export function createAvatar3D({doc=document}={}) {
    const host=doc.getElementById('avatar3d');
    if(!host)return {configure(){},sample(){},dispose(){}};
    let config=normalizeAvatarConfig(), renderer, scene, camera, model, pivot, THREE, observer;
    let disposed=false, loading=false, failed=false, generation=0, dirty=true, quality='balanced', reduced=false, emotionEnabled=true;
    let size=1,center,lights=[],environment,rig,head,headRest,loader,profile=getCharacter(),loadedId=null,requestedId=null,lastPose=EMOTIONS.idle,lastOverlay={},lastMotion={};
    function label(){}
    function release(root) {
        const textures=new Set(),materials=new Set(),geometries=new Set();
        root?.traverse(n=>{if(n.geometry)geometries.add(n.geometry);for(const m of n.material?(Array.isArray(n.material)?n.material:[n.material]):[])materials.add(m);});
        for(const m of materials){for(const v of Object.values(m))if(v?.isTexture)textures.add(v);m.dispose();}
        for(const t of textures){t.source?.data?.close?.();t.dispose();}for(const g of geometries)g.dispose();
        const skeletons=new Set();root?.traverse(n=>{if(n.skeleton)skeletons.add(n.skeleton);});for(const s of skeletons)s.dispose();
    }
    function fallback(){failed=true;host.hidden=true;}
    function resize(){if(!renderer||disposed)return;const w=host.clientWidth||1,h=host.clientHeight||1,pixelRatio=qualityPixelRatio(globalThis.devicePixelRatio||1,quality);renderer.setPixelRatio(pixelRatio);renderer.setSize(w,h,false);host.dataset.pixelRatio=String(pixelRatio);host.dataset.quality=quality;camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;draw();}
    function positionCamera(){if(!camera||!center)return;
        const distance=size*profile.camera.distance/Math.min(1,camera.aspect)/(config.character_size/100);
        camera.position.set(center.x,center.y,center.z+distance);
        camera.lookAt(center);lights.forEach((l,i)=>l.intensity=profile.lighting[i]*config.light_intensity);dirty=true;}
    function draw(){if(!renderer||!model||disposed||failed||doc.hidden)return;positionCamera();renderer.render(scene,camera);host.dataset.triangles=String(renderer.info.render.triangles);host.dataset.draws=String(Number(host.dataset.draws||0)+1);dirty=false;}
    async function switchModel(id){
        if(!loader||disposed||requestedId===id)return;
        requestedId=id;const token=++generation,nextProfile=getCharacter(id);
        if(loadedId===id){host.dataset.loading='false';delete host.dataset.loadError;return;}
        host.dataset.loading='true';delete host.dataset.loadError;
        try{
            const gltf=await loader.loadAsync(characterModelUrl(nextProfile));
            if(disposed||token!==generation){release(gltf.scene);return;}
            const next=gltf.scene;next.rotation.y=nextProfile.camera.yaw;
            const bounds=new THREE.Box3().setFromObject(next),extent=bounds.getSize(new THREE.Vector3());
            if(bounds.isEmpty()||!Number.isFinite(extent.length())||extent.length()===0){release(next);throw new Error('Invalid bounds');}
            next.position.sub(bounds.getCenter(new THREE.Vector3()));
            const nextRig=bindFaceRig(next,nextProfile),old=model;
            if(old)pivot.remove(old);pivot.add(next);model=next;profile=nextProfile;loadedId=id;rig=nextRig;
            head=profile.bones.head?model.getObjectByName(profile.bones.head):null;headRest=head?.quaternion.clone();
            size=Math.max(...extent.toArray())*1.1;center=new THREE.Vector3(0,size*profile.camera.targetY,0);
            host.dataset.rig=rig.missing.length?'limited':'calibrated';host.dataset.rigMissing=JSON.stringify(rig.missing);
            host.dataset.rigTargets=JSON.stringify(rig.supported);host.dataset.loaded='true';host.dataset.character=id;
            host.dataset.rigProfile=profile.rigProfile;host.dataset.clips=String(gltf.animations.length);
            host.dataset.bounds=JSON.stringify(extent.toArray());host.dataset.capabilities=JSON.stringify(profile.capabilities);
            delete host.dataset.applied;delete host.dataset.head;release(old);failed=false;host.hidden=false;dirty=true;
            sample(lastPose,lastOverlay,lastMotion);resize();
        }catch(error){if(token===generation&&!disposed){host.dataset.loadError='A modell nem tölthető be; az előző karakter megmaradt.';requestedId=null;if(!model)fallback();}}
        finally{if(token===generation)host.dataset.loading='false';}
    }
    async function load(){
        if(loading||renderer||failed||disposed)return;loading=true;const token=++generation;label('3D modell betöltése…');
        try{
            const [three,{GLTFLoader},{MeshoptDecoder},{RoomEnvironment}]=await Promise.all([import('../../vendor/three.module.js'),import('../../vendor/GLTFLoader.js'),import('../../vendor/meshopt_decoder.module.js'),import('../../vendor/RoomEnvironment.js')]);
            if(disposed||token!==generation)return;THREE=three;
            renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
            renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
            host.replaceChildren(renderer.domElement);
            renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback();});
            scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(35,1,.001,100);
            const room=new RoomEnvironment(),pmrem=new THREE.PMREMGenerator(renderer);
            environment=pmrem.fromScene(room,.04);scene.environment=environment.texture;room.dispose();pmrem.dispose();
            lights=[new THREE.HemisphereLight(0xe3f5ff,0x38404b,2),new THREE.DirectionalLight(0xffffff,3),new THREE.DirectionalLight(0x8fdcff,1.5)];
            lights[1].position.set(2,3,4);lights[2].position.set(-3,1,-2);scene.add(...lights);
            loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
            pivot=new THREE.Group();scene.add(pivot);
            observer=new ResizeObserver(resize);observer.observe(host);
            await switchModel(config.character);resize();
        }catch(error){if(!disposed){fallback();release(model);environment?.dispose();renderer?.dispose();renderer?.forceContextLoss();renderer=undefined;}}
        finally{loading=false;}
    }
    function configure(c={}){
        config={...normalizeAvatarConfig({...config,...c}),glow:Math.max(0,Math.min(100,Number(c.glow??config.glow??70))),character_size:Math.max(60,Math.min(120,Number(c.character_size??config.character_size??100)))};quality=c.quality??quality;reduced=c.reduced_motion??reduced;
        emotionEnabled=c.emotion_enabled??emotionEnabled;
        doc.documentElement.style.setProperty('--nabu-glow-strength',String(config.glow));
        doc.documentElement.style.setProperty('--nabu-glow-blur',`${(config.glow*.16).toFixed(2)}px`);
        doc.documentElement.style.setProperty('--nabu-glow-opacity',String((config.glow*.0078).toFixed(3)));
        doc.documentElement.style.setProperty('--nabu-glow-falloff',String((config.glow*.004368).toFixed(3)));
        host.dataset.characterSize=String(config.character_size);host.dataset.glow=String(config.glow/100);
        if(model&&!emotionEnabled){const result=rig.apply(EMOTIONS.idle,{});host.dataset.weights=JSON.stringify(result.weights);if(head)head.quaternion.copy(headRest);dirty=true;}
        host.hidden=failed;
        if(loader){void switchModel(config.character);resize();}else if(!failed)void load();
    }
    function sample(p,overlay={},motion={}){
            lastPose=p;lastOverlay=overlay;lastMotion=motion;
            if(!model||failed)return;
            {const result=rig.apply(emotionEnabled?p:EMOTIONS.idle,emotionEnabled?overlay:{},motion.diagnostics_enabled===true);dirty||=result.changed;host.dataset.weights=JSON.stringify(result.weights);if(result.applied)host.dataset.applied=JSON.stringify(result.applied);}
            const tilt=emotionEnabled&&!reduced&&motion.head_enabled!==false&&profile.motion.head?(p.tilt+(overlay.headTilt||0))*.003:0;
            if(head){
                const nod=emotionEnabled&&!reduced&&profile.motion.head&&motion.head_enabled!==false?(overlay.headY||0)*.008:0;
                // Convert camera/world-space nod and tilt to the bone parent's basis.
                const parentBasis=head.parent.getWorldQuaternion(new THREE.Quaternion());
                const q=parentBasis.clone().invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(nod,0,tilt))).multiply(parentBasis).multiply(headRest);
                if(1-Math.abs(head.quaternion.dot(q))>1e-10){head.quaternion.copy(q);dirty=true;}
                host.dataset.head=JSON.stringify(head.quaternion.toArray());
            }else if(pivot.rotation.z!==tilt){pivot.rotation.z=tilt;dirty=true;}
            const breathe=emotionEnabled&&!reduced&&profile.motion.breathing?(overlay.breathing||0)*size*.0015:0;
            if(pivot.position.y!==breathe){pivot.position.y=breathe;dirty=true;}
            if(dirty)draw();
    }
    return {configure,sample, getEmotionSnapshot:()=>({loaded:!!model,failed,error:host.dataset.loadError||null,character:loadedId,rigProfile:profile.rigProfile,capabilities:profile.capabilities,missing:rig?.missing ?? [],meshes:rig?.snapshot() ?? [],memory:renderer?{...renderer.info.memory}:null}),
        dispose(){disposed=true;generation++;observer?.disconnect();release(model);environment?.dispose();renderer?.dispose();renderer?.forceContextLoss();host.replaceChildren();}
    };
}
