/* The orbit: professions circle the seal on three rings. The largest ring turns fastest, the smallest slowest. The chosen one shows what it can help with. Without this file the page shows a plain list of links. */
(()=>{const orb=document.querySelector('.orbit');if(!orb)return;
const $=s=>orb.querySelector(s),RM=matchMedia('(prefers-reduced-motion:reduce)').matches,st=$('.stage'),c=$('canvas'),x=c.getContext('2d'),card=$('.ocard'),stop=$('.ostop'),COUNT=[4,6,8],SPEED=[.035,.07,.125];
let S=0,C,F,sel=0,turn=[2.6,.35,.1],dial=0,spd=1,hold=false,last=0,on=false,id;
const B=[...orb.querySelectorAll('.olist a')].map((a,i)=>{const b=document.createElement('button');let k=i,g=0;while(g<2&&k>=COUNT[g])k-=COUNT[g++];b.type='button';b.className='opl';b.textContent=a.querySelector('b').textContent;b.d=a.querySelector('span').textContent;b.u=a.getAttribute('href');b.g=g;b.a=k/COUNT[g]*Math.PI*2;b.onclick=()=>{pick(i);draw(last)};st.append(b);return b});
const pick=i=>{sel=i;B.forEach((b,k)=>b.setAttribute('aria-pressed',k===i));card.querySelector('h3').textContent=B[i].textContent;card.querySelector('p').textContent=B[i].d;card.querySelector('.btn').href=B[i].u};
const paused=()=>stop.getAttribute('aria-pressed')==='true';
st.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')hold=!!e.target.closest('.opl')});st.addEventListener('pointerleave',()=>{hold=false});
st.addEventListener('focusin',e=>{const b=e.target;hold=b.matches(':focus-visible');/* on a phone, bring a name that is off the screen to the top */if(hold&&F>1&&b.a!=null){turn[b.g]=-Math.PI/2-b.a;draw(last)}});st.addEventListener('focusout',()=>{hold=false});
if(RM){stop.hidden=true;orb.classList.add('still')}else stop.onclick=()=>stop.setAttribute('aria-pressed',!paused());
const size=()=>{const d=Math.min(1.5,devicePixelRatio);S=st.clientWidth;if(!S)return;F=st.clientHeight/S;C=c.clientWidth;c.width=C*d;c.height=C*F*d;x.setTransform(d,0,0,d,0,0);B.forEach(b=>{b.w=b.offsetWidth;b.h=b.offsetHeight});draw(last)};
const line=(x1,y1,x2,y2)=>{x.beginPath();x.moveTo(x1,y1);x.lineTo(x2,y2);x.stroke()};
/* each ring's half width and half height. On a phone the larger rings are wider than the screen, so names leave on one side and come back */
const ring=g=>F>1?[[.33,.3],[.62,.46],[.92,.62]][g].map(v=>v*S):[[.186,.18*F],[.282,.285*F],[.382,.39*F]][g].map(v=>v*S);
/* rings turn at different speeds, so names pass each other. A name on a larger ring moves outwards while it passes one on a smaller ring */
const place=()=>{const gap=ring(1)[1]-ring(0)[1];B.forEach((b,i)=>{const[rx,ry]=ring(b.g),a=b.a+turn[b.g],s=Math.cos(a)<0?-1:1;b.y=Math.sin(a)*ry;let v=Math.abs(Math.cos(a)*rx),far=v;
 for(let k=0;k<i;k++){const o=B[k];if(o.g===b.g)continue;const near=(b.h+o.h)/2+5,m=Math.max(0,Math.min(1,(Math.max(gap,near+6)-Math.abs(b.y-o.y))/Math.max(6,gap-near))),need=s*o.x+(b.w+o.w)/2+8;if(m&&need>v)far=Math.max(far,v+(need-v)*m*m*(3-2*m))}
 b.x=s*far})};
const draw=t=>{if(!S)return;const dt=Math.min(.05,Math.max(0,t-last));last=t;spd+=((hold||paused()?0:1)-spd)*.08;SPEED.forEach((v,g)=>{turn[g]+=dt*v*spd});dial+=dt*SPEED[2]*spd;place();
 const m=C/2,n=m*F,[qx,qy]=ring(2).map(v=>v*1.17);x.clearRect(0,0,C,C*F);x.lineWidth=1.5;
 [ring(0),ring(1),ring(2),ring(2).map(v=>v*1.45)].forEach(([a,b],i)=>{x.strokeStyle=`rgba(255,255,255,${[.45,.34,.26,.1][i]})`;x.beginPath();x.ellipse(m,n,a,b,0,0,7);x.stroke()});
 for(let i=0;i<72;i++){const a=i/72*Math.PI*2+dial,l=1+(i%6?7:16)/qx,u=Math.cos(a)*qx,v=Math.sin(a)*qy;x.strokeStyle=i%2?'#E0A24E':'#7CC79B';line(m+u,n+v,m+u*l,n+v*l)}
 B.forEach((b,i)=>{if(i===sel){x.strokeStyle='#C8923F';x.lineWidth=4;line(m,n,m+b.x,n+b.y);x.lineWidth=1.5}b.style.transform=`translate(${S/2+b.x-b.w/2}px,${S*F/2+b.y-b.h/2}px)`})};
pick(0);new ResizeObserver(size).observe(st);document.fonts.ready.then(size);
/* 60 pictures a second are enough, also on faster screens */
const loop=ms=>{if(ms/1000-last>.0125)draw(ms/1000);if(on)id=requestAnimationFrame(loop)};
if(!RM)new IntersectionObserver(([e])=>{on=e.isIntersecting;cancelAnimationFrame(id);if(on)id=requestAnimationFrame(loop)}).observe(st);
})();
