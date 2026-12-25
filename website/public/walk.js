/* The story on the first screen. Scrolling walks through 15 parts and then the chairman, slowly past the key people and quickly in between. Scrolling up walks back.
   Without this file, or with less movement, the section is a title and a row of photos. */
(()=>{const S=document.querySelector('.walk');if(!S||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const $=s=>S.querySelector(s),stick=$('.wstick'),intro=$('.wintro'),L=[...S.querySelectorAll('.wpart')],rail=$('.wrail'),count=$('.wcount'),bar=$('.wbar i'),[back,fwd]=rail.querySelectorAll('button'),N=L.length,side=S.classList.contains('wside');
/* the path: a short stop on the title, then for each part a move (MOVE) and a stop (hold), in hundredths of a screen */
const MOVE=62,HOLD=S.dataset.hold.split(' ').map(Number),at=[0];let end=8;const stops=[[0,end]];HOLD.forEach((k,i)=>{const a=end+MOVE;at[i+1]=a+k*.35;end=a+k;stops.push([a,end])});
S.style.setProperty('--len',end);S.classList.add('live');rail.hidden=false;$('.wparts').removeAttribute('tabindex');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ease=k=>k*k*(3-2*k);
/* scroll distance to place in the story. During a stop the photo still drifts a little, so the page never feels stuck */
const DRIFT=.07,place=d=>{for(let i=0;i<=N;i++){const[a,b]=stops[i];if(d<=b){if(d>=a)return i+(b>a?((d-a)/(b-a)-.5)*2*DRIFT:0)*(i>0&&i<N?1:0)-(i===N?DRIFT*(1-(d-a)/(b-a)):0);const from=i-1?i-1+DRIFT:0,to=i-DRIFT;return from+(to-from)*ease((d-stops[i-1][1])/(a-stops[i-1][1]))}}return N};
const parts=L.map((li,i)=>({li,lead:li.classList.contains('wlead'),cap:li.querySelector('.wcap'),ghost:li.querySelector('.wghost'),pics:[...li.querySelectorAll('.wpic')].map((el,j)=>({el,j,main:!j})),flip:i%2?-1:1,on:null}));
let w=1,ht=1,unit=1,top=0,goal=0,cur=-1,raf=0,last=0,now=-1,small=false;
/* small screens: each part's text stays above the buttons, however long it is, and its photo takes the room that is left */
const RAIL=70,fit=()=>{const wide=w>ht;for(const p of parts){for(const v of ['--cap','--my','--ph'])p.li.style.removeProperty(v);p.room=0;p.li.classList.remove('tight')}if(!small)return;
 for(const p of parts){const free=ht-RAIL-p.cap.offsetHeight;p.top=wide?Math.max(4,free/2):Math.max(6,Math.min(ht*.54,free))}
 parts.forEach((p,i)=>{const st=p.li.style,room=wide?ht-RAIL:side?Math.min(...parts.slice(Math.max(0,i-1),i+2).map(q=>q.top)):p.top;p.li.classList.toggle('tight',room<290);
  const label=room<290?null:p.pics[0].el.querySelector('figcaption'),pad=label?label.offsetHeight+6:0;
  p.room=room;st.setProperty('--cap',p.top+'px');st.setProperty('--my',room/2+'px');st.setProperty('--ph',Math.max(40,room-pad-28)+'px')})};

/* photos come towards you: far away and small, then close, then past your shoulder */
const front=(p,d,e)=>{for(const{el,j,main}of p.pics){const x=main?0:(j===1?-1:1)*p.flip*(small?.36:.272),y=main?0:(j===1?-.12:.16),q=d+(main?0:.16+.1*j),z=q>0?-q*1500:-q*900,o=q>0?clamp((2.7-q)/1.5,0,1):clamp(1+(q+.12)*2.6,0,1),away=q<0?-q:0,s=main?0:1;
  el.style.transform=`translate(-50%,-50%) translate3d(${(x*w+(p.flip*(q>0?q*.05:away*.55)+(s?x*away*1.6:0))*w).toFixed(1)}px,${(y*(p.room?p.room*1.85:ht)-(q>0?q*.035:0)*ht).toFixed(1)}px,${z.toFixed(1)}px) rotateY(${(p.flip*(main?-5:9)-x*22).toFixed(2)}deg)`;el.style.opacity=o.toFixed(3)}
 p.ghost.style.transform=`translate(-50%,-50%) translate3d(0,0,${(d>0?-d*700-500:-d*500-500).toFixed(0)}px)`;p.ghost.style.opacity=(1-clamp(Math.abs(d)*1.7,0,1)).toFixed(3)};
/* photos turn past from the side, on a curve, as in the design page */
const turn=(p,d,e)=>{const a=d*.57,m=Math.abs(d);for(const{el,j,main}of p.pics){if(!main){const k=clamp(1-m*2.4,0,1),x=(j===1?-1:1)*(small?.36:.31);el.style.transform=`translate(-50%,-50%) translate3d(${((x+d*.5)*w).toFixed(1)}px,${((j===1?-.1:.1)*(p.room?p.room*1.85:ht)).toFixed(1)}px,-260px) rotateY(${(-x*70).toFixed(1)}deg)`;el.style.opacity=k.toFixed(3);continue}
  el.style.transform=`translate(-50%,-50%) translate3d(${(Math.sin(a)*w*.61).toFixed(1)}px,${(-m*24+Math.sin(a)*22).toFixed(1)}px,${((Math.cos(a)-1)*780).toFixed(1)}px) rotateY(${(-a*50.4).toFixed(2)}deg) rotateZ(${(Math.sin(a)*7).toFixed(2)}deg)`;el.style.opacity=clamp(1-(m-1.8)*.55,0,1).toFixed(3)}
 p.ghost.style.transform=`translate(-50%,-50%) translate3d(${(d*w*.35).toFixed(0)}px,0,-500px)`;p.ghost.style.opacity=(1-clamp(m*1.7,0,1)).toFixed(3)};
/* the last scene: the chairman's photo grows until it fills most of the screen */
const grow=(p,d)=>{const q=clamp(d,0,1.4),el=p.pics[0].el;el.style.transform=`translate3d(${(q*(small?0:7)).toFixed(2)}%,${(q*16).toFixed(2)}%,0) scale(${(1-q*.5).toFixed(4)})`;el.style.opacity=clamp((1-q)*1.7,0,1).toFixed(3)};
const move=(p,d)=>{if(p.lead)return grow(p,d);(side?turn:front)(p,d);const k=clamp(1-(cur-N+1)*1.7,0,1);if(side&&k<1)p.pics.forEach(({el})=>el.style.opacity*=k)};
const draw=()=>{const i=clamp(Math.round(cur),0,N);
 parts.forEach((p,k)=>{const d=k+1-cur,show=side?Math.abs(d)<3.4:d<2.9&&d>-.75;if(show!==p.on){p.on=show;p.li.style.visibility=show?'visible':'hidden';p.li.style.zIndex=N-k}if(side)p.li.style.zIndex=100-Math.round(Math.abs(d)*10);if(show)move(p,d)});
 const k=clamp(1-cur*2.4,0,1);intro.style.opacity=k.toFixed(3);intro.style.transform=`translate3d(0,${(-cur*60).toFixed(1)}px,0)`;intro.style.visibility=k?'visible':'hidden';bar.style.transform=`scaleX(${(clamp(cur,0,N)/N).toFixed(4)})`;
 if(i!==now){now=i;L.forEach((l,j)=>{l.classList.toggle('on',j===i-1);l.classList.toggle('past',j<i-1)});S.classList.toggle('dusk',!!i&&L[i-1].classList.contains('now'));S.classList.toggle('start',!i);S.classList.toggle('end',i===N);count.textContent=i?`${i} / ${N}`:'';back.disabled=!i;fwd.disabled=i===N}};
const here=()=>document.documentElement.classList.toggle('instory',scrollY-top<end*unit+ht*.3);
const tick=t=>{raf=0;const dt=clamp(t-last,1,100);last=t;cur+=(goal-cur)*(1-Math.exp(-dt/110));if(Math.abs(goal-cur)<.0006)cur=goal;draw();if(cur!==goal)wake()};
const wake=()=>{if(!raf)raf=requestAnimationFrame(tick)};
const scroll=()=>{here();const y=scrollY-top;if(y>end*unit+ht*1.5&&cur===N)return;const g=place(clamp(y/unit,0,end));if(g!==goal||cur<0){goal=g;if(cur<0)cur=g;if(!raf)last=performance.now();wake()}};
const size=()=>{const r=stick.getBoundingClientRect();w=stick.clientWidth;ht=stick.clientHeight;small=w<861||matchMedia('(max-height:480px) and (orientation:landscape)').matches;fit();top=S.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(stick).top)||0);unit=(S.offsetHeight-ht)/end;scroll();last=performance.now();wake()};
const go=i=>{i=clamp(i,0,N);scrollTo({top:top+(i?at[i]:0)*unit+(i?1:-top),behavior:Math.abs(i-cur)<1.6?'smooth':'auto'})};
back.onclick=()=>go(now-1);fwd.onclick=()=>go(now+1);
S.addEventListener('keydown',e=>{const k={ArrowRight:1,ArrowLeft:-1}[e.key];if(k){e.preventDefault();go(now+k)}});
$('.wskip').onclick=e=>{const n=document.getElementById('after-walk');e.preventDefault();scrollTo({top:n.getBoundingClientRect().top+scrollY-130,behavior:'instant'});n.focus({preventScroll:true})};
new ResizeObserver(size).observe(document.body);addEventListener('scroll',scroll,{passive:true});addEventListener('resize',size);document.fonts?.ready.then(size);size()})();
