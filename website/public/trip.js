/* The paper plane on the home page. It flies once when you reach it, and again when you ask. Without this file the picture and the steps still show. */
(()=>{const trip=document.querySelector('.trip');if(!trip)return;
const $$=s=>[...trip.querySelectorAll(s)],$=s=>trip.querySelector(s),RM=matchMedia('(prefers-reduced-motion:reduce)').matches,view=$('.tview'),world=$('.tworld'),plane=$('.plane'),list=$('.tsteps'),play=$('.tplay'),sky=$('.tworld svg'),signs=$$('.sign'),L=$$('.tworld path').slice(0,4);
const len=L.map(p=>p.getTotalLength()),at=(p,l)=>p.getPointAtLength(l),stops=[at(L[0],0),...L.map((p,i)=>at(p,len[i]))];
/* small dots that light up behind the plane */
const dots=L.map((p,i)=>Array.from({length:Math.floor(len[i]/42)},(_,k)=>{const c=document.createElementNS('http://www.w3.org/2000/svg','circle'),q=at(p,k*42);c.setAttribute('cx',q.x);c.setAttribute('cy',q.y);c.setAttribute('r',6.5);sky.append(c);return c}));
const light=(i,n)=>dots[i].forEach((d,k)=>d.classList.toggle('on',k<n));
let W=0,V=0,now=0,pos={x:stops[0].x,y:stops[0].y,a:-120},id=0,timer=0,auto=false,seen=false,cam=null;
const put=()=>{const k=W/2342,px=(pos.x-29)*k,py=(pos.y-29)*k,w=plane.w,h=w*2/3,flip=Math.cos(pos.a*Math.PI/180)<0?-1:1;plane.style.transform=`translate(${px-w/2}px,${py-h/2}px) rotate(${pos.a}deg) scaleY(${flip})`;
 /* on a phone the picture is wider than the screen, so it slides along with the plane */
 const goal=Math.min(0,Math.max(V-W,V/2-px));if(goal!==cam){cam=goal;world.style.transform=V<W-1?`translateX(${goal}px)`:''}};
const size=()=>{W=world.offsetWidth;V=view.clientWidth;plane.w=plane.getBoundingClientRect().width&&plane.clientWidth;cam=null;put()};
const B=$$('.tsteps li').map((li,i)=>{const b=document.createElement('button');li.className='js';b.type='button';b.textContent=i+1;li.querySelector('h3').id='trip-'+i;b.setAttribute('aria-labelledby','trip-'+i);b.onclick=()=>{halt();go(i)};li.prepend(b);return b});
const show=i=>{now=i;B.forEach((b,k)=>k===i?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'));signs.forEach((s,k)=>s.classList.toggle('on',k===i%4));if(list.scrollWidth>list.clientWidth+4)list.scrollTo({left:B[i].parentNode.offsetLeft-B[0].parentNode.offsetLeft,behavior:RM?'auto':'smooth'})};
const label=()=>{play.textContent=auto?play.dataset.stop:play.dataset.again};
const halt=()=>{auto=false;clearTimeout(timer);label()};
const ease=t=>t<.5?2*t*t:1-(2-2*t)**2/2;
/* the plane rests level, pointing where it goes next */
const rest=i=>[-158,-22,-18,-20,-158][i];
const go=i=>{cancelAnimationFrame(id);const next=i===now+1&&Math.hypot(pos.x-stops[now].x,pos.y-stops[now].y)<9,from={...pos},to=stops[i],p=L[i-1],far=next?len[i-1]:Math.hypot(to.x-from.x,to.y-from.y),mx=(from.x+to.x)/2,my=Math.min(from.y,to.y)-far*.22,ms=Math.min(3000,900+far*1.25);
 L.forEach((_,k)=>light(k,k<(next?i-1:i)?99:0));show(i);if(RM||far<9){pos={x:to.x,y:to.y,a:rest(i)};L.forEach((_,k)=>light(k,k<i?99:0));put();return done(i)}
 let t0=0,a=from.a;const step=t=>{t0||=t;const u=Math.min(1,(t-t0)/ms),e=ease(u);let q,d;if(next){const l=e*len[i-1];q=at(p,l);const r=at(p,Math.min(len[i-1],l+4)),s=at(p,Math.max(0,l-4));d=Math.atan2(r.y-s.y,r.x-s.x);light(i-1,Math.floor(l/42))}
  else{const v=1-e;q={x:v*v*from.x+2*v*e*mx+e*e*to.x,y:v*v*from.y+2*v*e*my+e*e*to.y};d=Math.atan2(v*(my-from.y)+e*(to.y-my),v*(mx-from.x)+e*(to.x-mx))}
  let g=d*180/Math.PI;if(u>.86)g+=turn(g,rest(i))*((u-.86)/.14);a+=turn(a,g)*(u>.86?.3:.22);pos={x:q.x,y:q.y,a};put();if(u<1)id=requestAnimationFrame(step);else{light(i-1,99);pos={x:to.x,y:to.y,a:rest(i)};put();done(i)}};id=requestAnimationFrame(step)};
const turn=(a,b)=>((b-a+540)%360+360)%360-180;
const done=i=>{if(!auto)return;if(i===4)return halt();timer=setTimeout(()=>go(now+1),1500)};
const start=()=>{cancelAnimationFrame(id);clearTimeout(timer);auto=true;label();pos={x:stops[0].x,y:stops[0].y,a:-158};L.forEach((_,k)=>light(k,0));show(0);put();timer=setTimeout(()=>go(1),1100)};
trip.classList.add('live');show(0);pos.a=-158;new ResizeObserver(size).observe(view);size();
if(!RM){play.hidden=false;label();play.onclick=()=>auto?(cancelAnimationFrame(id),halt()):start();
 /* it starts when the picture is well in view, and stops when you leave */
 new IntersectionObserver(l=>{const e=l.at(-1);if(e.intersectionRatio>=.55&&!seen){seen=true;start()}else if(!e.isIntersecting&&auto){cancelAnimationFrame(id);halt()}},{threshold:[0,.55]}).observe(view)}
})();
