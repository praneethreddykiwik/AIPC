(()=>{const f=document.querySelector('form.ask'),S=[...f.querySelectorAll('.step')],body=f.elements.body,hints=f.querySelector('.hints');
/* guides that may already help */
let last='',tm;const look=async()=>{const q=body.value.trim();if(q.length<8||q===last)return;last=q;try{const r=await fetch('/api/v1/guides?limit=3&q='+encodeURIComponent((q.match(/[\p{L}\p{M}]{4,}/gu)||[]).slice(-12).join(' ')));const g=await r.json();hints.replaceChildren();if(!g.length)return;const b=document.createElement('b');b.textContent=hints.dataset.title;hints.append(b,...g.map(x=>{const a=document.createElement('a');a.href='/help/'+x.slug;a.target='_blank';a.textContent=x.title;return a}))}catch{}};
body.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(look,450)});look();
if(f.dataset.errors){return}
/* one step at a time, like a conversation */
const say=s=>[...s.querySelectorAll('.fields input:not([type=checkbox]),.fields select,.fields textarea')].map(e=>e.tagName==='SELECT'?e.selectedOptions[0].text:e.value.trim()).filter(Boolean).join(s===S[0]?'\n':', ');
let at=0;const show=(i,focus)=>{at=i;S.forEach((s,k)=>{s.classList.toggle('now',k===i);s.classList.toggle('wait',k>i);s.classList.toggle('said',k<i);s.querySelector('.said-box')?.remove();if(k<i){const d=document.createElement('div');d.className='said-box';const m=document.createElement('div');m.className='m u';m.textContent=say(s);const b=document.createElement('button');b.type='button';b.textContent=f.dataset.change;b.setAttribute('aria-label',f.dataset.change+': '+s.querySelector('legend b').textContent);b.onclick=()=>show(k,true);d.append(m,b);s.append(d)}});
 if(focus){const n=S[i];n.querySelector('input,textarea,select').focus({preventScroll:true});n.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'center'})}};
const ok=s=>[...s.querySelectorAll('input,select,textarea')].every(e=>e.reportValidity());
S.forEach((s,i)=>{const b=s.querySelector('.next');if(b){b.hidden=false;b.addEventListener('click',()=>{if(ok(s))show(i+1,true)})}});
f.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.type!=='checkbox'&&at<S.length-1){e.preventDefault();S[at].querySelector('.next').click()}});
show(0);
})();
