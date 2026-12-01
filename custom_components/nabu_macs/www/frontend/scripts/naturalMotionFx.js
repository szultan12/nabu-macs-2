// One clock, no timers. Smooth targets give bounded motion independent of FPS.
export function createNaturalMotionFx(random=Math.random){
    let gazeAt=0,x=0,y=0,tx=0,ty=0,pointerUntil=0,lastSample=null;
    let microAt=0,mx=0,my=0,mtx=0,mty=0,breathPhase=0,breathRate=.24,targetRate=.24,rateAt=0;
    return {
        pointer(nx,ny,time){tx=nx*18;ty=ny*10;pointerUntil=time+3000;},
        sample(time,pose,c,context={}){
            const dt=lastSample===null?0:Math.max(0,Math.min(100,time-lastSample));lastSample=time;
            if(!c.natural_motion_enabled || c.reduced_motion)return {blink:1,blinkLeft:1,blinkRight:1,gazeX:0,gazeY:0,headTilt:0,headY:0,breathing:0};
            const focused=context.mood==='listening'||context.mood==='thinking';
            if(time>=gazeAt && time>pointerUntil){const focus=focused?.3:context.speaking?.65:1;tx=(random()-.5)*28*focus;ty=(random()-.5)*18*focus;gazeAt=time+800+random()*3500;}
            // Fast saccade, then fixation, rather than continuously orbiting eyes.
            const ease=1-Math.exp(-dt/(time<pointerUntil?100:35));x+=(tx-x)*ease;y+=(ty-y)*ease;
            if(time>=microAt){mtx=(random()-.5)*2;mty=(random()-.5)*2;microAt=time+1200+random()*3000;}
            const drift=1-Math.exp(-dt/650);mx+=(mtx-mx)*drift;my+=(mty-my)*drift;
            if(time>=rateAt){targetRate=(.19+random()*.08)*(1+Math.min(1,pose.energy||0)*.2);rateAt=time+4000+random()*5000;}
            breathRate+=(targetRate-breathRate)*(1-Math.exp(-dt/2000));breathPhase+=dt*.001*breathRate*Math.PI*2;
            const breathing=c.breathing_enabled===false?0:Math.sin(breathPhase)+.12*Math.sin(breathPhase*2+.7);
            return {blink:1,blinkLeft:1,blinkRight:1,gazeX:c.gaze_enabled?x*c.gaze_intensity:0,gazeY:c.gaze_enabled?y*c.gaze_intensity:0,
                headTilt:c.head_enabled?mx*c.head_intensity:0,headY:c.head_enabled?(my+breathing*.35)*c.head_intensity:0,breathing};
        },
    };
}
