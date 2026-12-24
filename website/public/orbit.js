/* The orbit: professions circle the seal, and the chosen one shows what it can help with. Without this file the page shows a plain list of links. */
(()=>{const orb=document.querySelector('.orbit');if(!orb)return;
const $=s=>orb.querySelector(s),RM=matchMedia('(prefers-reduced-motion:reduce)').matches,st=$('.stage'),c=$('canvas'),x=c.getContext('2d'),card=$('.ocard'),stop=$('.ostop'),far=[1,3,5,6,8],near=[0,2,4,7];
let S,C,F,sel=0,ang=.35,spd=1,hold=false,last=0,on=false,id;
/* five on the outer ring and four in the gaps between them */
const B=[...orb.querySelectorAll('.olist a')].map((a,i)=>{const b=document.createElement('button'),o=far.indexOf(i);b.type='button';b.className='opl';b.textContent=a.querySelector('b').textContent;b.d=a.querySelector('span').textContent;b.u=a.getAttribute('href');b.far=o>=0;b.a=(b.far?o*72:36+near.indexOf(i)*72)*Math.PI/180;b.onclick=()=>{pick(i);draw(last)};st.append(b);return b});
const pick=i=>{sel=i;B.forEach((b,k)=>b.setAttribute('aria-pressed',k===i));card.querySelector('h3').textContent=B[i].textContent;card.querySelector('p').textContent=B[i].d;card.querySelector('.btn').href=B[i].u};
const paused=()=>stop.getAttribute('aria-pressed')==='true';
st.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')hold=!!e.target.closest('.opl')});st.addEventListener('pointerleave',()=>{hold=false});
st.addEventListener('focusin',e=>{hold=e.target.matches(':focus-visible')});st.addEventListener('focusout',()=>{hold=false});
if(RM)stop.hidden=true;else stop.onclick=()=>stop.setAttribute('aria-pressed',!paused());
const size=()=>{const d=Math.min(1.5,devicePixelRatio);S=st.clientWidth;F=st.clientHeight/S;C=c.clientWidth;c.width=C*d;c.height=C*F*d;x.setTransform(d,0,0,d,0,0);B.forEach(b=>{b.w=b.offsetWidth;b.h=b.offsetHeight});draw(last)};
const line=(x1,y1,x2,y2)=>{x.beginPath();x.moveTo(x1,y1);x.lineTo(x2,y2);x.stroke()};
const R=()=>S*(F>1?.4:.37),r1=()=>R()*(F>1?.7:.76),r2=()=>R()*1.08;
/* on a phone there is no room for a full turn, so the names sway in place and only the dial turns */
const place=()=>{const small=F>1,e=small?14:0,g=small?.35+Math.sin((ang-.35)*4)*.05:ang;B.forEach(b=>{const a=b.a+g,r=b.far?r2():r1();b.x=Math.max(b.w/2-e,Math.min(S+e-b.w/2,S/2+Math.cos(a)*r));b.y=S*F/2+Math.sin(a)*r*F})};
const draw=t=>{const dt=Math.min(.05,Math.max(0,t-last));last=t;spd+=((hold||paused()?0:1)-spd)*.08;ang+=dt*.11*spd;place();
 const m=C/2,n=m*F,q=R()*1.2;x.clearRect(0,0,C,C*F);x.lineWidth=1.5;
 [r1(),r2(),R()*1.42,R()*1.8].forEach((r,i)=>{x.strokeStyle=`rgba(255,255,255,${[.45,.32,.16,.09][i]})`;x.beginPath();x.ellipse(m,n,r,r*F,0,0,7);x.stroke()});
 for(let i=0;i<72;i++){const a=i/72*Math.PI*2-ang*.4,l=q+(i%6?7:16),u=Math.cos(a),v=Math.sin(a)*F;x.strokeStyle=i%2?'#E0A24E':'#7CC79B';line(m+u*q,n+v*q,m+u*l,n+v*l)}
 B.forEach((b,i)=>{if(i===sel){x.strokeStyle='#C8923F';x.lineWidth=4;line(m,n,m+b.x-S/2,n+b.y-S*F/2);x.lineWidth=1.5}b.style.transform=`translate(${b.x-b.w/2}px,${b.y-b.h/2}px)`})};
pick(0);new ResizeObserver(size).observe(st);document.fonts.ready.then(size);
/* 60 pictures a second are enough, also on faster screens */
const loop=ms=>{if(ms/1000-last>.0125)draw(ms/1000);if(on)id=requestAnimationFrame(loop)};
if(!RM)new IntersectionObserver(([e])=>{on=e.isIntersecting;cancelAnimationFrame(id);if(on)id=requestAnimationFrame(loop)}).observe(st);
})();
