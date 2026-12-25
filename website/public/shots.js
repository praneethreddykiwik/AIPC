/* The moving rows of photos in the gallery. They move by themselves, wait while someone looks at a photo, and stop with the button.
   Without this file, or with less movement, each row is one to swipe. */
(()=>{const R=[...document.querySelectorAll('.reel')],B=document.querySelector('.reelstop');if(!R.length||!B||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
for(const r of R){const u=r.firstElementChild,copy=u.cloneNode(true);copy.setAttribute('aria-hidden','true');copy.querySelectorAll('a').forEach(a=>a.tabIndex=-1);copy.querySelectorAll('img').forEach(i=>i.alt='');r.append(copy);r.style.setProperty('--time',u.children.length*7+'s');r.classList.add('go');r.removeAttribute('tabindex');
 r.addEventListener('focusin',()=>r.scrollLeft=0);new IntersectionObserver(l=>r.classList.toggle('away',!l.at(-1).isIntersecting)).observe(r)}
B.hidden=false;B.onclick=()=>{const on=B.getAttribute('aria-pressed')!=='true';B.setAttribute('aria-pressed',String(on));R.forEach(r=>r.classList.toggle('still',on))}})();
