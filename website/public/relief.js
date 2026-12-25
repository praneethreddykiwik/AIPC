/* About us. First part: the mouse wipes the cover away and shows the stone portraits; the cover closes again softly.
   Second part: the exhibition. Scrolling turns the photos past on a curve. Both follow the design page AIPC sent. */
(()=>{const hero=document.querySelector('.relief');if(!hero)return;
const btn=hero.querySelector('.rtools button'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),cover=document.createElement('canvas'),K=cover.getContext('2d');if(!ctx)return;
const still=matchMedia('(prefers-reduced-motion: reduce)'),touch=matchMedia('(pointer: coarse)');
canvas.className='rveil';hero.querySelector('.rfield').after(canvas);hero.classList.add('lit');
let w=0,h=0,scale=1,active=false,raf=0,point=null,last=null,until=0,visible=true;const off=()=>still.matches||touch.matches||hero.classList.contains('all');
const paint=a=>{ctx.globalCompositeOperation='source-over';ctx.globalAlpha=a;ctx.drawImage(cover,0,0,w,h);ctx.globalAlpha=1},plain=()=>paint(1);
/* the cover has the same green light as our other dark sections */
const resize=()=>{const b=hero.getBoundingClientRect();w=b.width;h=b.height;if(!w||!h)return;scale=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);ctx.setTransform(scale,0,0,scale,0,0);
 cover.width=canvas.width;cover.height=canvas.height;K.setTransform(cover.width*.6,0,0,cover.height*.9,cover.width*.72,cover.height*.5);const g=K.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#2C6B52');g.addColorStop(.55,'#1B4636');g.addColorStop(1,'#12291F');K.fillStyle=g;K.fillRect(-3,-3,6,6);plain();last=null};
new ResizeObserver(resize).observe(hero);resize();
const dab=(x,y)=>{const r=Math.min(250,Math.max(135,w*.17)),g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(0,0,0,.88)');g.addColorStop(.45,'rgba(0,0,0,.7)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=1;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)};
const tick=t=>{raf=0;if(!visible||off())return;paint(.023);if(active&&point){const p=last||point,n=Math.max(1,Math.ceil(Math.hypot(point.x-p.x,point.y-p.y)/26));for(let i=1;i<=n;i++)dab(p.x+(point.x-p.x)*i/n,p.y+(point.y-p.y)*i/n);last={...point}}if(active||t<until)raf=requestAnimationFrame(tick);else plain()};
const run=()=>{if(!raf&&visible&&!off())raf=requestAnimationFrame(tick)};
hero.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const b=hero.getBoundingClientRect();point={x:e.clientX-b.left,y:e.clientY-b.top};active=true;until=performance.now()+7000;run()});
hero.addEventListener('pointerleave',()=>{active=false;point=last=null;until=performance.now()+7000;run()});
new IntersectionObserver(l=>{visible=l.at(-1).isIntersecting;if(!visible){active=false;point=last=null;cancelAnimationFrame(raf);raf=0;plain()}}).observe(hero);
const mode=()=>{btn.hidden=still.matches||touch.matches};still.addEventListener('change',mode);touch.addEventListener('change',mode);mode();
btn.onclick=()=>{const on=hero.classList.toggle('all');btn.setAttribute('aria-pressed',String(on));btn.firstElementChild.textContent=on?btn.dataset.on:btn.dataset.off;plain();if(!on){active=false;point=last=null}}})();

(()=>{const S=document.querySelector('.hist');if(!S)return;const q=s=>S.querySelector(s),scene=q('.hscene'),cards=[...S.querySelectorAll('.hcard')],n=cards.length,[prev,next]=S.querySelectorAll('.hbtns button'),jump=q('select'),bar=q('.hbar i'),hint=q('.hhint'),dlg=q('dialog');
const still=matchMedia('(prefers-reduced-motion: reduce)'),compact=matchMedia('(max-width:760px),(max-height:650px),(prefers-reduced-motion:reduce)');
let pos=0,target=0,active=-1,raf=0,down=null,dragged=false;const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),wide=()=>!compact.matches;
S.classList.add('on');q('.hcap').hidden=q('.hbar').hidden=false;cards.forEach(c=>c.querySelector('img').loading='eager');
const render=()=>{raf=0;pos=still.matches?target:pos+(target-pos)*.16;if(Math.abs(target-pos)<.008)pos=target;const i=Math.round(pos),w=scene.clientWidth,small=!wide(),flat=still.matches;
 cards.forEach((c,j)=>{const d=j-pos,a=d*.57,abs=Math.abs(d),show=flat?j===i:abs<3.45,s=c.style;s.visibility=show?'visible':'hidden';s.opacity=show?String(flat?1:clamp(1-(abs-1.8)*.55,0,1)):'0';s.zIndex=String(100-Math.round(abs*20));s.pointerEvents=show&&abs<2.3?'auto':'none';c.tabIndex=j===i?0:-1;c.setAttribute('aria-hidden',String(!show));
  const r=w*(small?.57:.61),x=flat?0:Math.sin(a)*r,z=flat?0:(Math.cos(a)-1)*(small?410:780),y=flat?0:-abs*(small?12:30)+Math.sin(a)*22,turn=flat?0:-a*180/Math.PI*.88,roll=flat?0:Math.sin(a)*7;s.transform=`translate(-50%,-50%) translate3d(${x}px,${y}px,${z}px) rotateY(${turn}deg) rotateZ(${roll}deg)`});
 if(i!==active){active=i;const d=cards[i].dataset;jump.value=String(i);q('.hnow strong').textContent=d.year;q('.htitle').textContent=d.title;q('.hjob').textContent=d.job;q('.hcount').textContent=String(i+1).padStart(2,'0')+' / '+n;prev.disabled=i===0;next.disabled=i===n-1}
 bar.style.width=pos/(n-1)*100+'%';if(pos!==target)wake()};
const wake=()=>{if(!raf)raf=requestAnimationFrame(render)},top=()=>parseFloat(getComputedStyle(q('.hstick')).top)||0,span=()=>Math.max(1,S.offsetHeight-q('.hstick').offsetHeight);
const fromScroll=()=>{if(!wide())return;target=clamp((top()-S.getBoundingClientRect().top)/span(),0,1)*(n-1);wake()};
const go=i=>{i=clamp(i,0,n-1);target=i;if(wide())scrollTo({top:scrollY+S.getBoundingClientRect().top-top()+span()*i/(n-1),behavior:'instant'});wake()};
const mode=()=>{hint.textContent=wide()?hint.dataset.scroll:hint.dataset.swipe;fromScroll();wake()};
jump.onchange=()=>go(+jump.value);prev.onclick=()=>go(Math.round(target)-1);next.onclick=()=>go(Math.round(target)+1);
addEventListener('scroll',fromScroll,{passive:true});addEventListener('resize',mode);compact.addEventListener('change',mode);
S.addEventListener('keydown',e=>{if(e.target===jump||dlg.open)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();go(Math.round(target)+(e.key==='ArrowRight'?1:-1))}});
scene.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};dragged=false});scene.addEventListener('pointercancel',()=>{down=null});scene.addEventListener('dragstart',e=>e.preventDefault());
scene.addEventListener('pointerup',e=>{if(!down)return;const x=e.clientX-down.x,y=e.clientY-down.y;down=null;if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)){dragged=true;go(Math.round(target)+(x<0?1:-1))}});
cards.forEach((c,j)=>c.onclick=()=>{if(dragged){dragged=false;return}if(j!==active){go(j);return}const im=dlg.querySelector('img');im.src=c.querySelector('img').src;im.alt=c.dataset.title;dlg.querySelector('p').textContent=c.dataset.year+' · '+c.dataset.title;dlg.showModal()});
dlg.querySelector('button').onclick=()=>dlg.close();dlg.onclick=e=>{if(e.target===dlg)dlg.close()};mode()})();
