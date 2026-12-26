document.documentElement.classList.add('js');
const menu=document.querySelector('.menu-btn');
menu?.addEventListener('click',()=>{const o=menu.closest('.top').classList.toggle('open');menu.setAttribute('aria-expanded',o)});
addEventListener('keydown',e=>{if(e.key==='Escape'&&menu?.getAttribute('aria-expanded')==='true'){menu.click();menu.focus()}});
const seen=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');seen.unobserve(e.target)}}),{rootMargin:'0px 0px 80px'});
document.querySelectorAll('.rv').forEach(e=>seen.observe(e));
/* one press, one send */
addEventListener('submit',e=>{const f=e.target;if(f.dataset.busy){e.preventDefault();return}f.dataset.busy=1;setTimeout(()=>delete f.dataset.busy,4000)});
/* the question page moves on by itself, but never while someone is typing */
const live=document.querySelector('[data-live]');
if(live)setInterval(async()=>{if(document.hidden||[...live.querySelectorAll('textarea')].some(t=>t.value))return;try{const r=await fetch(live.dataset.live);if(r.ok&&(await r.json()).status!==live.dataset.status)location.replace(location.pathname)}catch{}},12000);
/* a conversation says when there is something new, and leaves the page where the reader is */
const hint=document.querySelector('[data-hint]');
if(hint)setInterval(async()=>{if(document.hidden)return;try{const r=await fetch(hint.dataset.hint);if(r.ok&&+(await r.json()).status>+hint.dataset.status)hint.querySelector('.newer').hidden=false}catch{}},20000);
// On a narrow screen the side menu is a row that scrolls, so bring the current page into view.
{const s=document.querySelector('.side'),a=s?.querySelector('[aria-current]');if(a&&s.scrollWidth>s.clientWidth+2)s.scrollLeft+=a.getBoundingClientRect().left-s.getBoundingClientRect().left-(s.clientWidth-a.offsetWidth)/2}

/* chats open at the newest message */
document.querySelectorAll('.room .log').forEach(l=>{l.scrollTop=l.scrollHeight});

/* on a touch screen nothing hovers, so the focus area boxes turn as they pass the middle of the screen */
if(matchMedia('(hover:none) and (prefers-reduced-motion:no-preference)').matches){const o=new IntersectionObserver(l=>l.forEach(e=>e.target.classList.toggle('turn',e.isIntersecting)),{rootMargin:'-42% 0px -42% 0px'});document.querySelectorAll('.inds li').forEach(e=>o.observe(e))}
