const get = selector => document.querySelector(selector);
const story = get('#story'), stage = get('.stage'), art = get('.art');
const intro = get('.intro'), second = get('.second'), third = get('.third');
const scene = get('.scene'), phone = get('.phone'), demo = get('.demo');
const motion = matchMedia('(min-height:690px) and (prefers-reduced-motion:no-preference)');
const clamp = n => Math.max(0, Math.min(1,n));
const ease = n => {const x=clamp(n); return x*x*(3-2*x)};
let distance=0, dx=0, dy=0, scheduled=false, playback=0;

// Extend only the App Clip beat, keeping the original scroll speed elsewhere.
const clipHold = .14;
const timelineLength = 1 + clipHold;
const demoEnd = .635 + clipHold;
const demoDuration = 4700 * demoEnd / .635;

function layout(){
  stopDemo();
  story.style.height = motion.matches ? (100 + 215 * timelineLength) + 'svh' : '';
  demo.hidden = !motion.matches;
  distance = story.offsetHeight-stage.offsetHeight;
  const tag = get('.mark').getBoundingClientRect();
  const area = scene.getBoundingClientRect();
  // Bring the top edge of the handset to the badge, even after a responsive crop.
  dx = tag.left+tag.width/2 - (area.left+area.width/2);
  dy = tag.top+tag.height*.83 - (area.top+(area.height-phone.offsetHeight)/2);
  draw();
}

function draw(){
  const progress=distance>0 ? clamp(-story.getBoundingClientRect().top/distance) : 0;
  const elapsed = progress * timelineLength;
  const p = elapsed - Math.min(clipHold, Math.max(0, elapsed - .36));
  const phase=(start,end)=>ease((p-start)/(end-start));
  const approach=phase(.025,.215), away=ease((elapsed-.256)/(.47-.256));
  const open=phase(.426,.51), saved=phase(.54,.60), report=phase(.70,.88);
  const pulse=clamp((p-.208)/.12);
  const ring=get('.mark span');
  ring.style.transform='scale('+(1+pulse*2.25)+')';
  ring.style.opacity=Math.sin(Math.PI*pulse);
  art.style.opacity=1-.91*away;
  const active=p<.24?intro:p<.79?second:third;
  for(const [el,opacity] of [[intro,1-phase(.13,.25)],[second,ease((elapsed-.25)/.12)*(1-phase(.70,.79))],[third,phase(.79,.88)]]){
    el.style.opacity=opacity;
    el.inert=el!==active;
  }
  scene.style.opacity=phase(.025,.135);
  const tilt=1-away;
  const x=(dx+(1-approach)*phone.offsetWidth*.86)*tilt;
  const y=(dy+(1-approach)*phone.offsetHeight*.82)*tilt;
  const scale=.76+.24*away;
  phone.style.transform='translate3d('+x+'px,'+y+'px,0) perspective(1500px) rotateZ('+(-18*tilt)+'deg) rotateY('+(-22*tilt-180*report)+'deg) rotateX('+(12*tilt)+'deg) scale('+scale+')';
  get('.standby').style.opacity=1-phase(.265,.36);
  const clip=phase(.23,.30);
  get(".clip").style.opacity=clip*(1-phase(.40,.44));
  get(".clip").style.transform="translateY("+((1-clip)*100)+"%)";
  get(".clip span").style.transform="scale("+(1-.14*Math.sin(Math.PI*clamp((p-.36)/.052)))+")";
  get('.collection').style.opacity=open;
  get('.collection').style.transform='translateY('+((1-open)*1.8)+'em)';
  get('.save').style.opacity=saved;
  phone.style.setProperty('--heart',saved>.35?'"♥"':'"♡"');
  phone.style.setProperty('--saved',saved>.35?'var(--lime)':'white');
  get('#count').textContent='0'+(active===intro?1:active===second?2:3)+' / 03';
  story.style.setProperty('--progress',(33+67*progress)+'%');
}
function stopDemo(){cancelAnimationFrame(playback);playback=0}
demo.addEventListener('click',()=>{
  stopDemo();
  const start=performance.now(), from=scrollY, to=story.getBoundingClientRect().top+scrollY+distance*demoEnd/timelineLength;
  function step(now){
    const t=clamp((now-start)/demoDuration);
    window.scrollTo(0,from+(to-from)*t);
    if(t<1) playback=requestAnimationFrame(step);
  }
  playback=requestAnimationFrame(step);
});
for(const type of ['wheel','pointerdown','touchstart','keydown'])addEventListener(type,stopDemo,{passive:true});
addEventListener('scroll',()=>{
  if(!scheduled&&motion.matches){scheduled=true;requestAnimationFrame(()=>{draw();scheduled=false})}
},{passive:true});
motion.addEventListener('change',layout);
new ResizeObserver(layout).observe(stage);
layout();
