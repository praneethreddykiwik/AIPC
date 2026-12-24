/* Home page: sliding rows, the history reel and the example conversation. Everything also works without this file. */
(()=>{const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],RM=matchMedia('(prefers-reduced-motion:reduce)').matches,to=(el,x)=>el.scrollTo({left:x,behavior:RM?'auto':'smooth'});
const slide=$('.slide');if(slide){const A=$('.topics .arrows'),B=$$('button',A);const set=()=>{A.hidden=slide.scrollWidth<=slide.clientWidth+2;B[0].disabled=slide.scrollLeft<4;B[1].disabled=slide.scrollLeft>slide.scrollWidth-slide.clientWidth-4};
 B.forEach(b=>b.onclick=()=>to(slide,slide.scrollLeft+b.dataset.go*(slide.firstElementChild.offsetWidth+24)));slide.addEventListener('scroll',set,{passive:true});new ResizeObserver(set).observe(slide)}
/* the reel: the picture in the middle faces you, the others turn away. FAST is how far the pictures move for each step of page scrolling */
const reel=$('.reel');if(reel){const L=$$('li',reel),Y=$$('.years button'),A=$('.hist .arrows'),B=$$('button',A),FAST=3.5;let at=-1,q=0,M=[],W=1,goal=null,last=0,rest=0;$('.years').hidden=A.hidden=false;reel.classList.add('live');reel.style.scrollBehavior='auto';
 const measure=()=>{W=L[0].offsetWidth;M=L.map(l=>l.offsetLeft+W/2-reel.clientWidth/2)},near=x=>M.reduce((b,m,i)=>Math.abs(m-x)<Math.abs(M[b]-x)?i:b,0);
 const draw=()=>{q=0;const c=reel.scrollLeft,best=near(c);if(!RM)L.forEach((l,i)=>{const k=Math.max(-2.2,Math.min(2.2,(M[i]-c)/W));l.firstElementChild.style.transform=`perspective(1100px) translateX(${-k*7}%) translateZ(${-Math.abs(k)*150}px) rotateY(${-k*24}deg)`;l.style.zIndex=20-Math.round(Math.abs(k)*3)});
  if(best!==at){at=best;L.forEach((l,i)=>l.classList.toggle('on',i===at));Y.forEach((b,i)=>b.setAttribute('aria-pressed',i===at));B[0].disabled=!at;B[1].disabled=at===L.length-1;const n=$('.years');to(n,Y[at].offsetLeft-n.clientWidth/2+Y[at].offsetWidth/2)}};
 /* glides to a place. Snapping is off while it moves, or the two would fight */
 const stop=()=>{goal=null;clearTimeout(rest);reel.style.scrollSnapType=''};
 const step=t=>{if(goal===null)return;const x=reel.scrollLeft,d=goal-x,dt=Math.max(1,Math.min(250,t-last));last=t;if(Math.abs(d)<1){reel.scrollLeft=goal;if(M.some(m=>Math.abs(m-goal)<1))return stop()}else reel.scrollLeft=x+Math.sign(d)*Math.min(Math.abs(d),Math.max(1,Math.abs(d)*(1-Math.exp(-dt/85))));requestAnimationFrame(step)};
 const glide=x=>{if(RM){reel.scrollLeft=x;return}const idle=goal===null;goal=x;if(idle){reel.style.scrollSnapType='none';last=performance.now();requestAnimationFrame(step)}};
 const go=i=>{clearTimeout(rest);glide(M[Math.max(0,Math.min(L.length-1,i))])};
 reel.addEventListener('scroll',()=>{if(!q)q=requestAnimationFrame(draw)},{passive:true});Y.forEach((b,i)=>b.onclick=()=>go(i));B.forEach(b=>b.onclick=()=>go((goal===null?at:near(goal))+ +b.dataset.go));L.forEach((l,i)=>l.addEventListener('click',()=>go(i)));
 new ResizeObserver(()=>{const i=Math.max(0,at);stop();measure();reel.scrollLeft=M[i];draw()}).observe(reel);
 if(!RM){let on=false,y=scrollY;
  /* scrolling the page down moves on through the years, and up goes back */
  addEventListener('scroll',()=>{const d=Math.max(-200,Math.min(200,scrollY-y));y=scrollY;if(!on||!d)return;glide(Math.max(M[0],Math.min(M[M.length-1],(goal??reel.scrollLeft)+d*FAST)));clearTimeout(rest);rest=setTimeout(()=>{if(goal!==null)goal=M[near(goal)]},140)},{passive:true});
  new IntersectionObserver(l=>on=l.at(-1).isIntersecting,{threshold:.3}).observe(reel);
  /* a finger, a sideways wheel or the keyboard takes over */
  reel.addEventListener('touchstart',stop,{passive:true});reel.addEventListener('wheel',e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY))stop()},{passive:true});reel.addEventListener('keydown',stop)}
 /* all pictures load just before the row is seen, so none is blank when they move fast */
 const soon=new IntersectionObserver(l=>{if(l.some(e=>e.isIntersecting)){soon.disconnect();$$('img',reel).forEach(i=>i.loading='eager')}},{rootMargin:'900px'});soon.observe(reel)}
if(RM)return;
/* the example conversation plays while it is on screen */
const log=$('#demo-chat'),all=$$('.m',log).map(m=>[m.classList[1],m.textContent]),wait=ms=>new Promise(r=>setTimeout(r,ms));let go=false;new IntersectionObserver(([e])=>go=e.isIntersecting).observe(log);
log.setAttribute('role','img');log.setAttribute('aria-label',all.map(a=>a[1]).join(' '));
const add=(k,t)=>{const d=document.createElement('div');d.className='m '+k;d.textContent=t;log.append(d);return d};
(async()=>{for(;;){log.replaceChildren();for(const[k,t]of all){while(!go)await wait(300);if(k==='a'){const d=add('a','');d.innerHTML='<span class="ty"><i></i><i></i><i></i></span>';await wait(1200);d.remove()}add(k,t);await wait(k==='n'?1100:1700)}await wait(6000)}})();
})();
