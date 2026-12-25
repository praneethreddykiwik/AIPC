/* The circles of professionals: only the pause button. The turning itself is in site.css, and it stops for people who prefer less movement. */
(()=>{const orb=document.querySelector('.orbit'),stop=orb&&orb.querySelector('.ostop');if(!stop||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
stop.hidden=false;stop.onclick=()=>{const on=orb.classList.toggle('still');stop.setAttribute('aria-pressed',String(on))};
/* no work while nobody is looking */
new IntersectionObserver(l=>orb.classList.toggle('away',!l.at(-1).isIntersecting)).observe(orb)})();
