const get=s=>document.querySelector(s);
const story=get('#story'), art=get('.art'), intro=get('.intro'), second=get('.second'), third=get('.third'), scene=get('.scene'), phone=get('.phone');
const motion=matchMedia('(min-height:711px) and (prefers-reduced-motion:no-preference)');
const ease=n=>{const x=Math.max(0,Math.min(1,n));return x*x*(3-2*x)};
function layout(){
 story.style.height=motion.matches?'255svh':'';
 draw();
}
function draw(){
 const span=story.offsetHeight-get('.stage').offsetHeight;
 const p=span>0?Math.max(0,Math.min(1,-story.getBoundingClientRect().top/span)):0;
 const a=ease((p-.09)/.28), b=ease((p-.54)/.32);
 art.style.opacity=1-.89*a;
 const active=p<.23?intro:p<.70?second:third;
 for(const [el,opacity] of [[intro,1-ease(a*1.8)],[second,ease(a*1.8-.8)*(1-ease(b*1.75))],[third,ease(b*1.75-.75)]]){
 el.style.opacity=opacity;el.inert=el!==active;
 }
 scene.style.opacity=a;
 phone.style.transform='translateY('+((1-a)*35)+'%) rotateY('+(-32*(1-a)-180*b)+'deg) rotateZ('+(-5*(1-a))+'deg)';
 get('.save').style.opacity=ease((p-.37)/.12);
 get('#count').textContent='0'+(active===intro?1:active===second?2:3)+' / 03';
 story.style.setProperty('--progress',(33+67*p)+'%');
}
let scheduled=false;
addEventListener('scroll',()=>{if(!scheduled&&motion.matches){scheduled=true;requestAnimationFrame(()=>{draw();scheduled=false})}},{passive:true});
motion.addEventListener('change',layout);addEventListener('resize',layout);layout();
