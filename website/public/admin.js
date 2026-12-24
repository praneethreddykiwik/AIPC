/* the control room refreshes itself every 20 seconds while you are looking at it */
const box=document.querySelector('[data-fresh]');
if(box)setInterval(async()=>{if(document.hidden||box.contains(document.activeElement))return;try{const r=await fetch(location.href);if(!r.ok||r.redirected)return;const n=new DOMParser().parseFromString(await r.text(),'text/html').querySelector('[data-fresh]');if(n)box.replaceChildren(...n.childNodes)}catch{}},20000);
