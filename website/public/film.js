/* The history film. Scrolling the page plays it forwards, and scrolling up plays it back.
   It is a set of pictures drawn on one canvas, so it stays smooth on phones. Without this file the section is a row of pictures. */
(()=>{const S=document.querySelector('.film');if(!S||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const $=s=>S.querySelector(s),C=$('canvas'),X=C.getContext('2d',{alpha:false}),L=[...S.querySelectorAll('.fscenes li')],B=[...S.querySelectorAll('.frail button')],Y=$('.fyear'),bar=$('.fbar'),list=$('.fscenes'),
 N=+S.dataset.frames,AT=S.dataset.at.split(' ').map(Number),PUSH=+S.dataset.push,K=L.length-1,years=L.map(l=>l.querySelector('b').textContent),dir=innerWidth*Math.min(2,devicePixelRatio)>1000?'f':'s',save=navigator.connection?.saveData,STEP=dir==='s'?2:1;
S.classList.add('live');S.style.setProperty('--n',K);C.hidden=Y.hidden=$('.frail').hidden=false;list.removeAttribute('tabindex');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ease=k=>k*k*(3-2*k),pics=Array(N),ready=[];let cur=0,goal=0,raf=0,last=0,on=-1,started=false,busy=0,top=0,span=1,drawn='';

/* pictures: one for each scene and every eighth one are always kept. The rest load only near where you are, and are let go when you are far away */
const keep=new Set(save?AT:[...AT,...Array.from({length:Math.ceil(N/8)},(_,i)=>i*8)]),asked=new Set,NEAR=48,FAR=110;
const next=()=>{const f=Math.round(frame(cur)/STEP)*STEP,ok=i=>i>=0&&i<N&&!asked.has(i);if(!save)for(let d=0;d<=6;d+=STEP){if(ok(f+d))return f+d;if(ok(f-d))return f-d}
 for(const i of keep)if(ok(i))return i;if(!save)for(let d=0;d<=NEAR;d+=STEP){if(ok(f+d))return f+d;if(ok(f-d))return f-d}return -1};
const tidy=()=>{const f=frame(cur);for(let j=ready.length;j--;){const i=ready[j];if(Math.abs(i-f)>FAR&&!keep.has(i)){pics[i]=null;ready.splice(j,1);asked.delete(i)}}};
const pump=()=>{while(started&&busy<6){const i=next();if(i<0)return;const im=new Image;asked.add(i);busy++;im.src=`/static/film/${dir}/${i}.webp?v=${S.dataset.v}`;
  im.decode().then(()=>{pics[i]=im;ready.push(i);S.classList.add('has');drawn='';wake()},()=>{}).finally(()=>{busy--;tidy();pump()})}};
const near=i=>pics[i]?i:ready.reduce((b,r)=>b<0||Math.abs(r-i)<Math.abs(b-i)?r:b,-1);
/* where you are, from 0 to the last scene, as a picture number */
const frame=p=>{const i=Math.min(K-1,Math.floor(p)),k=p-i;return AT[i]+(AT[i+1]-AT[i])*k};

const paint=(im,zoom,alpha)=>{const s=Math.max(C.width/im.naturalWidth,C.height/im.naturalHeight)*zoom,w=im.naturalWidth*s,q=im.naturalHeight*s;X.globalAlpha=alpha;X.drawImage(im,(C.width-w)/2,(C.height-q)/2,w,q)};
const draw=()=>{const f=frame(cur);if(!PUSH){/* one whole picture at a time: mixing two makes every face look double */const a=near(Math.round(f));if(a<0||drawn===a)return;drawn=a;paint(pics[a],1,1);return}
 const i=Math.floor(f),k=f-i,a=near(i),b=near(Math.min(N-1,i+1));if(a<0)return;/* still pictures: fly into one while the next appears behind it */const m=ease(clamp((k-.3)/.5,0,1));paint(pics[a],1+PUSH*k*k,1);if(m&&b!==a)paint(pics[b],1+.05*(1-m),m);X.globalAlpha=1};

const words=()=>{const i=clamp(Math.round(cur),0,K);if(i!==on&&Math.abs(goal-cur)<1.5){on=i;S.classList.toggle('first',!i);S.classList.toggle('now',!+years[i]);S.classList.toggle('end',i===K);L.forEach((l,j)=>{l.classList.toggle('on',j===i);l.classList.toggle('past',j<i)});B.forEach((b,j)=>j===i?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'))}
 const j=Math.min(K-1,Math.floor(cur)),k=ease(clamp((cur-j-.25)/.5,0,1)),y0=+years[j],y1=+years[j+1];Y.textContent=y0&&y1?Math.round(y0+(y1-y0)*k):years[k<.5?j:j+1];bar.style.scale=`${cur/K} 1`};
const tick=t=>{raf=0;const dt=clamp(t-last,1,200);last=t;cur+=(goal-cur)*(1-Math.exp(-dt/90));if(Math.abs(goal-cur)<.002)cur=goal;draw();words();pump();if(cur!==goal)wake()};
const wake=()=>{if(!raf){raf=requestAnimationFrame(tick)}};
const scroll=()=>{const y=scrollY-top;if(y<-innerHeight*1.2||y>span+innerHeight*1.2)return;S.style.setProperty('--open',clamp(1+y/innerHeight,0,1).toFixed(3));goal=clamp(y/span,0,1)*K;if(goal!==cur){if(!raf)last=performance.now();wake()}};
const size=()=>{const r=S.getBoundingClientRect(),d=Math.min(devicePixelRatio,2);top=r.top+scrollY-(parseFloat(getComputedStyle($('.fstick')).top)||0);span=Math.max(1,S.offsetHeight-$('.fstick').offsetHeight);const w=Math.round(C.clientWidth*d),q=Math.round(C.clientHeight*d);if(w!==C.width||q!==C.height){C.width=w;C.height=q;X.imageSmoothingQuality='high';drawn=''}scroll();wake()};
B.forEach((b,i)=>b.onclick=()=>scrollTo({top:top+span*i/K+1,behavior:Math.abs(i-cur)<3?'smooth':'auto'}));
$('.fskip').onclick=e=>{const n=document.getElementById('after-film');e.preventDefault();scrollTo({top:n.getBoundingClientRect().top+scrollY-120,behavior:'instant'});n.focus({preventScroll:true})};
new ResizeObserver(size).observe(document.body);addEventListener('scroll',scroll,{passive:true});addEventListener('resize',size);size();
new IntersectionObserver((l,o)=>{if(l.some(e=>e.isIntersecting)){o.disconnect();started=true;pump()}},{rootMargin:'1600px'}).observe(S)})();
