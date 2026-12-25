/* The leaders on the first picture. Moving the mouse wipes the picture away and shows the portraits underneath. What the mouse is on stays clear, and the rest closes softly.
   With no mouse on the picture, and on phones, five whole portraits show at a time and take turns. Without this file, or with less movement, all of them simply stay visible. */
(()=>{const F=document.querySelector('.faces'),T=document.querySelector('.faces-btn');if(!F||!T||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const S=F.parentElement,G=[...F.querySelectorAll('figure')],P=G.map(g=>g.querySelector('img')),el=()=>document.createElement('canvas'),C=el(),X=C.getContext('2d'),field=el(),FX=field.getContext('2d'),mask=el(),M=mask.getContext('2d'),dot=el(),D=dot.getContext('2d');if(!X)return;
C.setAttribute('aria-hidden','true');F.append(C);F.classList.add('live');T.hidden=false;
const LIFE=2600,SMALL=6,phone=matchMedia('(max-width:600px)');let w=0,h=0,r=0,dabs=[],last=null,at=null,raf=0,seen=true,spots=[],turn=0,timer=0;

/* turns: every second portrait, then the others. On a phone the first five, then the last five, because they share the same places */
const show=()=>G.forEach((g,i)=>g.classList.toggle('on',!at&&(phone.matches?+(i>4):i%2)===turn));
const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(seen&&!document.hidden&&!at&&!F.classList.contains('all')){turn=1-turn;show()}wait()},4600)};

/* a soft round brush, fully clear in the middle */
dot.width=dot.height=128;const g=D.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#000');g.addColorStop(.5,'#000000f0');g.addColorStop(1,'#0000');D.fillStyle=g;D.fillRect(0,0,128,128);
const build=()=>{const k=Math.min(devicePixelRatio||1,2);w=F.clientWidth;h=F.clientHeight;if(!w||!h)return;C.width=field.width=Math.ceil(w*k);C.height=field.height=Math.ceil(h*k);mask.width=Math.ceil(w/SMALL);mask.height=Math.ceil(h/SMALL);
 FX.setTransform(k,0,0,k,0,0);const o=F.getBoundingClientRect();spots=P.map(im=>{const q=im.getBoundingClientRect(),s=Math.min(q.width/420,q.height/456),x=q.left-o.left+q.width/2,y=q.bottom-o.top;if(im.naturalWidth)FX.drawImage(im,x-210*s,y-456*s,420*s,456*s);r=Math.max(110,420*s*1.15);return[x,y-228*s]});wake()};
const dab=(x,y,t)=>{const p=last||[x,y],n=Math.max(1,Math.ceil(Math.hypot(x-p[0],y-p[1])/30)),e=dabs.at(-1);if(n===1&&e&&Math.hypot(x-e[0],y-e[1])<12)e[2]=t;else for(let i=1;i<=n;i++)dabs.push([p[0]+(x-p[0])*i/n,p[1]+(y-p[1])*i/n,t]);last=[x,y];if(dabs.length>140)dabs.splice(0,dabs.length-140)};
const tick=t=>{raf=0;if(!seen||document.hidden)return;if(at)dab(at[0],at[1],t);
 dabs=dabs.filter(d=>t-d[2]<LIFE);M.clearRect(0,0,mask.width,mask.height);for(const[x,y,s]of dabs){const k=Math.max(0,Math.min(1,1.25*(1-(t-s)/LIFE)));M.globalAlpha=k*k*(3-2*k);M.drawImage(dot,(x-r)/SMALL,(y-r)/SMALL,2*r/SMALL,2*r/SMALL)}
 X.globalCompositeOperation='copy';X.drawImage(mask,0,0,C.width,C.height);X.globalCompositeOperation='source-in';X.drawImage(field,0,0);
 G.forEach((f,i)=>f.classList.toggle('near',!!at&&Math.hypot(at[0]-spots[i][0],at[1]-spots[i][1])<r*.72));if(at||dabs.length)wake()};
const wake=()=>{if(!raf)raf=requestAnimationFrame(tick)};
S.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||phone.matches||F.classList.contains('all'))return;const b=F.getBoundingClientRect(),was=at;at=[e.clientX-b.left,e.clientY-b.top];if(!was){last=null;show()}wake()});
const leave=()=>{if(!at)return;at=null;last=null;show();wait();wake()};S.addEventListener('pointerleave',leave);
T.onclick=()=>{const on=F.classList.toggle('all');T.setAttribute('aria-pressed',String(on));dabs=[];at=last=null;show();build();wait()};
new IntersectionObserver(l=>{seen=l.at(-1).isIntersecting;if(seen)wake()}).observe(S);phone.addEventListener('change',()=>{leave();show()});
P.forEach(i=>{i.loading='eager';if(!i.complete)i.addEventListener('load',build)});new ResizeObserver(build).observe(F);build();show();wait()})();
