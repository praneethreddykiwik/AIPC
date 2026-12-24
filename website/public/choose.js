/* The four rings on the About page. */
(()=>{const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
const dial=$('.dial');if(dial){const li=$$('.rings li'),A=$$('.arc',dial);const go=i=>{dial.dataset.at=i;A.forEach((a,k)=>a.style.strokeDashoffset=k<=i?0:1);li.forEach((l,k)=>l.classList.toggle('now',k===i&&i<3))};
 new IntersectionObserver(([e],o)=>{if(!e.isIntersecting)return;o.disconnect();if(RM)return go(3);let i=0;go(0);const tm=setInterval(()=>{go(++i);if(i===3)clearInterval(tm)},1100)},{threshold:.35}).observe(dial)}
})();
