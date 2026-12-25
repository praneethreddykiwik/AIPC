/* The support chat in the corner. Steps: what it is about, which problem, then a conversation (when automatic replies are on) or the form to our team.
   Your choices and words stay in this browser tab, so they are still here on the next page. Without this file the button opens the /support page. */
(()=>{const A=document.querySelector('.helpb');if(!A)return;let P,D,busy=false,turn=0;
const KEY='aipc-help',blank=()=>({step:'kind',kind:'',topic:'',talk:[],body:'',ref:''});let S=blank();
try{const o=JSON.parse(sessionStorage.getItem(KEY));if(o&&Array.isArray(o.talk))S={...blank(),...o}}catch{}
const save=()=>{try{sessionStorage.setItem(KEY,JSON.stringify(S))}catch{}};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const btn=(cls,text,go)=>{const b=el('button',cls,text);b.type='button';b.onclick=go;return b};
const svg=d=>`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const icons={website:'M3 5h18v14H3zM3 9h18M6 7h.01',signin:'M14 4h5v16h-5M4 12h10M10 8l4 4-4 4',payment:'M3 6h18v12H3zM3 10h18M7 15h4',member:'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4.500 3.500-7 8-7s8 2.500 8 7',question:'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12.500h5',idea:'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.500c.8.8 1 1.500 1 2.500h6c0-1 .2-1.700 1-2.500A6 6 0 0012 3z',back:'M15 5l-7 7 7 7',close:'M6 6l12 12M18 6L6 18',send:'M4 12l16-8-6 16-3-7zM11 13l9-9',ok:'M5 12.500l4.500 4.500L19 7.500',go:'M9 6l6 6-6 6'};
const pic=(b,k)=>{b.insertAdjacentHTML('afterbegin',svg(icons[k]));return b};
const $=q=>P.querySelector(q),kind=()=>D.kinds.find(k=>k.id===S.kind),topic=()=>kind()?.topics.find(t=>t.id===S.topic);
const go=(step,more={})=>{turn++;busy=false;Object.assign(S,more,{step});save();draw(true)};
const reset=()=>go('kind',blank());
const before=()=>({topic:'kind',chat:'topic',form:S.talk.length?'chat':'topic'})[S.step];
const bubble=(who,text,fresh)=>el('div',`m ${who}${fresh?' new':''}`,text);
const links=l=>{const g=el('div','hlinks');for(const x of l)if(/^\/[a-z]/.test(x.url)){const a=el('a','',x.name);a.href=x.url;g.append(a)}return g};
/* What you chose, always in sight. Tap a choice to change it. */
const chosen=()=>{const c=$('.hpick');c.replaceChildren();c.hidden=!S.kind||S.step==='done'||S.step==='kind';if(c.hidden)return;c.append(el('span','',D.say.about));
 const one=(x,step)=>{const b=btn('',x.name,()=>go(step));b.setAttribute('aria-label',`${x.name}. ${D.say.change}`);c.append(b)};one(kind(),'kind');if(topic()&&S.step!=='topic')one(topic(),'topic')};
const list=(l,now,then,grid)=>{const g=el('div',grid?'hopts grid':'hopts');for(const x of l){const b=btn('',x.name,()=>then(x));if(grid&&icons[x.id])pic(b,x.id);else b.insertAdjacentHTML('beforeend',svg(icons.go));if(x.id===now)b.setAttribute('aria-pressed','true');g.append(b)}return g};
const talk=(l,fresh)=>{l.append(bubble('a',D.say.hello));if(S.kind)l.append(bubble('u',kind().name));if(S.kind&&S.step!=='kind')l.append(bubble('a',D.say.which,fresh));if(topic()&&S.step!=='topic')l.append(bubble('u',topic().name))};
const add=x=>{const l=$('.log');l.append(bubble(x.me?'u':'a',x.text,true));if(x.links?.length)l.append(links(x.links))};
const down=()=>{const l=$('.log');l.scrollTop=l.scrollHeight};
const after=()=>{$('.hnext')?.remove();const g=el('div','hnext');if(S.talk.length&&!S.talk.at(-1).me&&!S.talk.at(-1).end)g.append(btn('',D.say.solved,()=>{const x={me:false,text:D.say.glad,end:true};S.talk.push(x);save();add(x);after();down();$('.hsay textarea').focus()}));g.append(btn('',D.say.person,()=>go('form',{body:S.body||S.talk.filter(x=>x.me).map(x=>x.text).join('\n\n').slice(0,3000)})));$('.log').append(g)};
const send=async()=>{const i=$('.hsay textarea'),text=i.value.trim();if(!text||busy)return;const mine=++turn;busy=true;const err=$('.hsay .red');err.textContent='';$('.hnext')?.remove();const x={me:true,text};S.talk.push(x);S.talk=S.talk.slice(-40);const kept=S.body;if(S.body)S.body=(S.body+'\n\n'+text).slice(0,3000);save();add(x);i.value='';size(i);
 const w=el('div','m a hwait');w.append(el('span','vh',D.say.wait),el('i'),el('i'),el('i'));$('.log').append(w);down();let r,o={};
 try{r=await fetch('/api/help',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:S.kind,topic:S.topic,turns:S.talk.slice(-10).map(({me,text})=>({me,text}))})});o=await r.json().catch(()=>({}))}catch{}
 if(mine!==turn)return;busy=false;w.remove();
 if(r?.status===400){S.talk.pop();S.body=kept;save();[...$('.log').querySelectorAll('.m.u')].at(-1).remove();i.value=text;size(i);err.textContent=o.error||D.say.bad}
 else{const a=r?.ok&&o.text?{me:false,text:o.text,links:o.links}:{me:false,text:r?.status===429?D.say.busy:D.say.down,end:true};S.talk.push(a);save();add(a)}
 after();const l=$('.log'),b=[...l.querySelectorAll('.m')].at(-1);l.scrollTop+=b.getBoundingClientRect().top-l.getBoundingClientRect().top-14;i.focus({preventScroll:true})};
const size=i=>{i.style.height='auto';i.style.height=Math.min(i.scrollHeight+2,130)+'px'};
const composer=()=>{const f=el('form','hsay'),i=el('textarea'),err=el('p','red');err.setAttribute('role','alert');i.rows=1;i.maxLength=1000;i.placeholder=D.say.write;i.setAttribute('aria-label',D.say.write);i.oninput=()=>size(i);i.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();send()}};
 const b=pic(el('button'),'send');b.setAttribute('aria-label',D.say.send);const n=el('p','fine',D.say.note+' '),a=el('a','',D.say.privacy);a.href='/privacy';n.append(a);f.append(err,i,b,n);f.onsubmit=e=>{e.preventDefault();e.stopPropagation();send()};return f};
const field=(f,name,label,type,must,more={})=>{const l=el('label','',label),i=el(type==='area'?'textarea':'input');i.name=name;if(type!=='area')i.type=type;i.required=must;Object.assign(i,more);l.append(i);f.append(l);return i};
const form=()=>{const s=D.say,f=el('form','hform');f.append(el('h2','',s.formhead));
 const t=field(f,'body',s.body,'area',true,{rows:4,minLength:10,maxLength:3000,value:S.body});t.oninput=()=>{S.body=t.value;save()};f.append(el('p','fine',s.hint));
 if(!D.me){field(f,'name',s.name,'text',true,{maxLength:100,autocomplete:'name'});field(f,'email',s.email,'email',true,{maxLength:200,autocomplete:'email'});field(f,'phone',s.phone,'tel',false,{maxLength:16,autocomplete:'tel'})}
 const err=el('p','red');err.setAttribute('role','alert');const b=el('button','btn',s.send);f.append(err,b);
 f.onsubmit=async e=>{e.preventDefault();e.stopPropagation();if(busy)return;const mine=++turn;busy=true;b.disabled=true;err.textContent='';let x={};
  try{const r=await fetch('/support',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...Object.fromEntries(new FormData(f)),kind:S.kind,topic:S.topic,chat:'1'})});x=await r.json().catch(()=>({}))}catch{}
  if(x.ref){S={...blank(),kind:S.kind,topic:S.topic,ref:x.ref,step:'done'};save();if(mine===turn){busy=false;draw(true)}return}
  if(mine!==turn)return;busy=false;b.disabled=false;err.textContent=x.error||s.bad;err.scrollIntoView({block:'nearest'})};return f};
const done=()=>{const s=D.say,g=el('div','hdone'),k=el('span','tick2');k.innerHTML=svg(icons.ok);const n=el('p','num');n.append(el('small','',s.ticket),el('b','',S.ref));g.append(k,el('h2','',s.done),n);if(kind())g.append(el('p','fine',[kind().name,topic()?.name].filter(Boolean).join(', ')));g.append(el('p','',s.mail),btn('btn line',s.again,reset));return g};
const draw=focus=>{if(!kind()){S.kind='';if(S.step!=='kind'&&S.step!=='done')S=blank()}else if(!topic()&&['chat','form'].includes(S.step))S.step='topic';if(S.step==='chat'&&!D.ai)S.step='form';
 const l=el('div','log'),old=$('.log'),st=S.step;P.dataset.step=st;$('.hsay')?.remove();old.replaceWith(l);const bk=$('.hback');bk.hidden=!before();chosen();$('.hfoot2').hidden=st==='chat'||st==='form'||st==='done';
 if(st==='kind'){l.append(bubble('a',D.say.hello,true),list(D.kinds,S.kind,k=>go('topic',{kind:k.id,topic:k.id===S.kind?S.topic:''}),true));if(S.talk.length||S.body)l.append(btn('hagain',D.say.again,reset))}
 if(st==='topic'){talk(l,true);l.append(list(kind().topics,S.topic,t=>go(D.ai?'chat':'form',{topic:t.id})))}
 if(st==='chat'){l.setAttribute('role','log');talk(l);l.append(bubble('a',D.say.what,!S.talk.length));for(const x of S.talk){l.append(bubble(x.me?'u':'a',x.text));if(x.links?.length)l.append(links(x.links))}P.append(composer());after();down()}
 if(st==='form')l.append(form());
 if(st==='done'){l.setAttribute('role','status');l.append(done())}
 if(focus)aim()};
const aim=()=>{const e=S.step==='chat'?$('.hsay textarea'):S.step==='form'?$('.hform textarea'):$('.log [aria-pressed]')||$('.log button');(matchMedia('(pointer:coarse)').matches&&e?.tagName==='TEXTAREA'?$('.hclose'):e)?.focus({preventScroll:true})};
const build=()=>{const s=D.say;P=el('section','hpanel');P.id='hpanel';P.setAttribute('role','dialog');P.setAttribute('aria-label',s.title);
 const top=el('div','htop'),bk=pic(btn('hback','',()=>go(before())),'back'),x=pic(btn('hclose','',()=>open(false)),'close'),t=el('div');bk.setAttribute('aria-label',s.back);bk.title=s.back;x.setAttribute('aria-label',s.close);t.append(el('b','',s.title),el('small','',D.ai?s.auto:s.team));top.append(bk,t,x);
 const q=el('a','hfoot2',s.advice);q.href='/ask';P.append(top,el('div','hpick'),el('div','log'),q);A.after(P);draw()};
const open=on=>{P.hidden=!on;A.setAttribute('aria-expanded',on);document.documentElement.classList.toggle('helping',on);if(on){aim();if(S.step==='chat')down()}else A.focus()};
A.setAttribute('role','button');A.setAttribute('aria-expanded','false');
A.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();A.click()}});
let loading=false;A.addEventListener('click',async e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();if(P)return open(P.hidden);if(loading)return;loading=true;try{D=await(await fetch('/support/steps')).json();build();A.setAttribute('aria-controls','hpanel');open(true)}catch{location.href=A.href}loading=false});
addEventListener('keydown',e=>{if(e.key==='Escape'&&P&&!P.hidden)open(false)});
})();
