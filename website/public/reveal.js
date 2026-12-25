/* The leaders on the first picture. Moving the mouse wipes the picture away and shows portraits carved underneath. It closes again softly.
   When nobody moves the mouse, and on touch screens, the light moves by itself. Without this file, or with less movement, the portraits simply stay visible. */
(()=>{const F=document.querySelector('.faces'),T=document.querySelector('.faces-btn');if(!F||!T||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
const S=F.parentElement,G=[...F.querySelectorAll('figure')],P=G.map(g=>g.querySelector('img')),C=document.createElement('canvas'),X=C.getContext('2d'),field=document.createElement('canvas'),FX=field.getContext('2d'),mask=document.createElement('canvas'),M=mask.getContext('2d'),dot=document.createElement('canvas'),D=dot.getContext('2d');if(!X)return;
C.setAttribute('aria-hidden','true');F.append(C);F.classList.add('live');T.hidden=false;
const LIFE=3200,SMALL=6;let w=0,h=0,r=0,dabs=[],last=null,raf=0,seen=true,mouse=0,spots=[],t0=performance.now();
/* a soft round brush */
dot.width=dot.height=128;const g=D.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#000000e0');g.addColorStop(.45,'#000000b0');g.addColorStop(1,'#0000');D.fillStyle=g;D.fillRect(0,0,128,128);
const build=()=>{const k=Math.min(devicePixelRatio||1,1.5);w=F.clientWidth;h=F.clientHeight;if(!w||!h)return;r=Math.min(250,Math.max(120,w*.15));C.width=field.width=Math.ceil(w*k);C.height=field.height=Math.ceil(h*k);mask.width=Math.ceil(w/SMALL);mask.height=Math.ceil(h/SMALL);
 FX.setTransform(k,0,0,k,0,0);spots=[];G.forEach((f,i)=>{const im=P[i];if(!f.offsetWidth)return;spots.push([f.offsetLeft+f.offsetWidth/2,f.offsetTop+im.offsetHeight/2]);if(im.naturalWidth)FX.drawImage(im,f.offsetLeft,f.offsetTop,im.offsetWidth,im.offsetHeight)});wake()};
const dab=(x,y,t)=>{const p=last||[x,y],n=Math.max(1,Math.ceil(Math.hypot(x-p[0],y-p[1])/34));if(n===1&&dabs.length&&Math.hypot(x-dabs.at(-1)[0],y-dabs.at(-1)[1])<14)dabs.at(-1)[2]=t;else for(let i=1;i<=n;i++)dabs.push([p[0]+(x-p[0])*i/n,p[1]+(y-p[1])*i/n,t]);last=[x,y];if(dabs.length>160)dabs.splice(0,dabs.length-160)};
/* the light that moves by itself, from one portrait to the next */
const drift=t=>{if(spots.length<2)return;const u=Math.max(0,t-t0)/2600,i=Math.floor(u),k=Math.min(1,(u-i)*1.7),e=k*k*(3-2*k),a=spots[i*3%spots.length],b=spots[(i+1)*3%spots.length];dab(a[0]+(b[0]-a[0])*e,a[1]+(b[1]-a[1])*e,t)};
const tick=t=>{raf=0;if(!seen||document.hidden||F.classList.contains('all'))return;const own=t-mouse>4000||!mouse;if(own)drift(t);else if(at)dab(at[0],at[1],t);
 dabs=dabs.filter(d=>t-d[2]<LIFE);M.clearRect(0,0,mask.width,mask.height);for(const[x,y,s]of dabs){const k=Math.min(1,1-(t-s)/LIFE);M.globalAlpha=Math.max(0,k*k);M.drawImage(dot,(x-r)/SMALL,(y-r)/SMALL,2*r/SMALL,2*r/SMALL)}
 X.globalCompositeOperation='copy';X.drawImage(mask,0,0,C.width,C.height);X.globalCompositeOperation='source-in';X.drawImage(field,0,0);wake()};
const wake=()=>{if(!raf)raf=requestAnimationFrame(tick)};let at=null;
S.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;const b=F.getBoundingClientRect(),n=performance.now();if(!at||n-mouse>4000)last=null;at=[e.clientX-b.left,e.clientY-b.top];mouse=n;wake()});
S.addEventListener('pointerleave',()=>{at=null;last=null});
T.onclick=()=>{const on=F.classList.toggle('all');T.setAttribute('aria-pressed',String(on));dabs=[];last=null;X.clearRect(0,0,C.width,C.height);wake()};
new IntersectionObserver(l=>{seen=l.at(-1).isIntersecting;if(seen)wake()}).observe(S);document.addEventListener('visibilitychange',wake);
P.forEach(i=>{i.loading='eager';if(!i.complete)i.addEventListener('load',build)});new ResizeObserver(build).observe(F);build()})();
