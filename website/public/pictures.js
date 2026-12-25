/* pictures that draw themselves once, when they come into view */
(()=>{const o=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');o.unobserve(e.target)}}),{threshold:.3});document.querySelectorAll('.draw').forEach(e=>o.observe(e))})();
/* the 3D map loads only when it is about to be seen */
(()=>{const m=document.querySelector('.m3');if(!m||!window.WebGL2RenderingContext)return;const o=new IntersectionObserver(l=>{if(!l.some(e=>e.isIntersecting))return;o.disconnect();const s=document.createElement('script');s.src=m.dataset.src;document.head.append(s)},{rootMargin:'1400px'});o.observe(m)})();
/* group meetings in About us: they play when seen, one slides in after another, and stop on the last one (AIPC) */
(()=>{const F=document.querySelector('.flow');if(!F)return;const L=[...F.querySelectorAll('figure')],bars=[...F.querySelectorAll('.fls i')],play=F.querySelector('.flp'),[back,next]=F.querySelectorAll('[data-go]'),N=L.length-1,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;let now=0,on=!calm;
const list=F.querySelector('.fl');list.scrollLeft=0;list.removeAttribute('tabindex');F.classList.add('live');F.querySelector('.flc').hidden=false;
const show=i=>{now=Math.max(0,Math.min(N,i));if(now===N)on=false;L.forEach((f,j)=>{f.classList.toggle('on',j===now);f.classList.toggle('past',j<now);f.setAttribute('aria-hidden',j!==now);if(Math.abs(j-now)<2)f.firstElementChild.loading='eager'});bars.forEach((b,j)=>b.className=j<now||(j===now&&!on)?'full':j===now?'run':'');back.disabled=!now;next.disabled=now===N;state()};
const state=()=>{F.classList.toggle('going',on);play.setAttribute('aria-label',on?play.dataset.pause:play.dataset.play)};
F.addEventListener('animationend',e=>{if(e.target.className==='run'&&on)show(now+1)});
play.onclick=()=>{on=!on;show(on&&now===N?0:now)};back.onclick=()=>{on=false;show(now-1)};next.onclick=()=>{on=false;show(now+1)};
let x0=null;list.addEventListener('pointerdown',e=>x0=e.clientX);list.addEventListener('pointerup',e=>{if(x0===null)return;const d=e.clientX-x0;x0=null;if(Math.abs(d)>40){on=false;show(now+(d<0?1:-1))}});list.addEventListener('pointercancel',()=>x0=null);
new IntersectionObserver(l=>F.classList.toggle('seen',l[l.length-1].isIntersecting),{threshold:.45}).observe(F);show(0)})();
