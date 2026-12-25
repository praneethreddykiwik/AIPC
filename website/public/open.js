/* The logo in the middle of the screen when someone opens the site. It shows once per visit, on the home page, then fades out.
   A tap, a key or a scroll ends it early. Without this file, or with less movement, the page simply opens. */
(()=>{const H=document.documentElement,src=document.currentScript.dataset.logo;
if(matchMedia('(prefers-reduced-motion:reduce)').matches||location.hash)return;
try{if(sessionStorage.opened)return;sessionStorage.opened=1}catch{return}
H.classList.add('opening-on');
const E=['pointerdown','keydown','wheel','touchmove'];let over=false;
const end=()=>{if(over)return;over=true;H.classList.add('opening-off');E.forEach(k=>removeEventListener(k,end));setTimeout(()=>H.classList.remove('opening-on','opening-go','opening-off'),750)};
E.forEach(k=>addEventListener(k,end,{passive:true}));
/* wait for the logo, but never longer than two seconds */
let shown=false;const show=()=>{if(shown)return;shown=true;H.classList.add('opening-go');setTimeout(end,1600)};
const i=new Image();i.onload=show;i.onerror=end;i.src=src;setTimeout(show,2000)})();
