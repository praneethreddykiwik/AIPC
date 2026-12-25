/* Home page: sliding rows and the example conversation. Everything also works without this file. */
(()=>{const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],RM=matchMedia('(prefers-reduced-motion:reduce)').matches,to=(el,x)=>el.scrollTo({left:x,behavior:RM?'auto':'smooth'});
const slide=$('.slide');if(slide){const A=$('.topics .arrows'),B=$$('button',A);const set=()=>{A.hidden=slide.scrollWidth<=slide.clientWidth+2;B[0].disabled=slide.scrollLeft<4;B[1].disabled=slide.scrollLeft>slide.scrollWidth-slide.clientWidth-4};
 B.forEach(b=>b.onclick=()=>to(slide,slide.scrollLeft+b.dataset.go*(slide.firstElementChild.offsetWidth+24)));slide.addEventListener('scroll',set,{passive:true});new ResizeObserver(set).observe(slide)}
if(RM)return;
/* the example conversation plays while it is on screen */
const log=$('#demo-chat'),all=$$('.m',log).map(m=>[m.classList[1],m.textContent]),wait=ms=>new Promise(r=>setTimeout(r,ms));let go=false;new IntersectionObserver(([e])=>go=e.isIntersecting).observe(log);
log.setAttribute('role','img');log.setAttribute('aria-label',all.map(a=>a[1]).join(' '));
const add=(k,t)=>{const d=document.createElement('div');d.className='m '+k;d.textContent=t;log.append(d);return d};
(async()=>{for(;;){log.replaceChildren();for(const[k,t]of all){while(!go)await wait(300);if(k==='a'){const d=add('a','');d.innerHTML='<span class="ty"><i></i><i></i><i></i></span>';await wait(1200);d.remove()}add(k,t);await wait(k==='n'?1100:1700)}await wait(6000)}})();
})();
