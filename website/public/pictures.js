/* pictures that draw themselves once, when they come into view */
(()=>{const o=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');o.unobserve(e.target)}}),{threshold:.3});document.querySelectorAll('.draw').forEach(e=>o.observe(e))})();
/* the 3D map loads only when it is about to be seen */
(()=>{const m=document.querySelector('.m3');if(!m||!window.WebGL2RenderingContext)return;const o=new IntersectionObserver(l=>{if(!l.some(e=>e.isIntersecting))return;o.disconnect();const s=document.createElement('script');s.src=m.dataset.src;document.head.append(s)},{rootMargin:'1400px'});o.observe(m)})();
