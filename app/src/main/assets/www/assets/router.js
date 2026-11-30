/* streamOX · enlaces por nombre (/toy-story-5), latido de "gente activa" y tráiler dentro de la página */
(()=>{
const RES=new Set(['assets','icons','supabase','herramientas','sw.js','index.html','manifest.webmanifest']);
const slugify=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' y ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'titulo';
let MAP=null,REV=null,KEY='',nav=false,booting=true;
const lists=()=>[['m',C.m],['s',C.s],['c',C.c]];
const build=()=>{
  const key=lists().map(([,a])=>a?.length||0).join('.');if(MAP&&key===KEY)return;
  KEY=key;MAP=new Map();REV=new Map();
  for(const[k,arr]of lists())for(const it of arr||[]){
    const name=it.title||it.name||'',base=slugify(name);let s=base;
    if(MAP.has(s)||RES.has(s))s=it.year?`${base}-${it.year}`:s;
    if(MAP.has(s)||RES.has(s))s=`${base}-${k}${it.id}`;
    MAP.set(s,{k,id:it.id,t:name});REV.set(k+':'+it.id,s);
  }
};
const resolve=p=>{build();return MAP.get(String(p||'').replace(/^\/+|\/+$/g,'').toLowerCase())||null};
const OPEN={m:'movieDetail',s:'ser',c:'channelDetail'};
const open=h=>{const f=window[OPEN[h.k]];if(typeof f==='function')return f(h.id)};
const setTitle=t=>{document.title=t?`${t} · streamOX`:'streamOX · Películas, series y TV en vivo'};
const push=(k,id)=>{build();const s=REV.get(k+':'+id);if(!s)return;const h=MAP.get(s);setTitle(h?.t);
  const to='/'+s;if(location.pathname!==to)history[booting?'replaceState':'pushState'](null,'',to)};
const wrap=(name,k)=>{const o=window[name];if(typeof o!=='function')return;
  window[name]=function(id){const r=o.apply(this,arguments);if(!nav)push(k,id);return r}};
wrap('movieDetail','m');wrap('ser','s');wrap('channelDetail','c');
const og=window.go;
if(typeof og==='function')window.go=function(){
  if(!nav&&!booting){if(location.pathname!=='/')history.pushState(null,'','/');setTitle('')}
  return og.apply(this,arguments)};
addEventListener('popstate',()=>{nav=true;try{const h=resolve(location.pathname);if(h)open(h);else{setTitle('');window.go('home')}}finally{nav=false}});

/* Abrir el enlace compartido cuando el catálogo ya cargó */
let initial=location.pathname;
if(initial.replace(/\//g,'')===''){try{const r=sessionStorage.getItem('stx_ret');if(r){sessionStorage.removeItem('stx_ret');initial=r}}catch{}}
const t0=Date.now();
const boot=setInterval(()=>{
  const ready=typeof C!=='undefined'&&(C.m?.length||C.s?.length||C.c?.length)&&document.querySelector('#view')?.children.length;
  if(!ready&&Date.now()-t0<20000)return;
  clearInterval(boot);
  setTimeout(()=>{
    const h=initial.replace(/\//g,'')?resolve(initial):null;
    if(h){nav=true;try{open(h);push(h.k,h.id)}finally{nav=false}}
    else if(location.pathname!=='/')history.replaceState(null,'','/');
    booting=false;
  },250);
},150);

/* Tráiler dentro de la misma página */
window.playTrailer=(el,id)=>{
  const f=document.createElement('iframe');f.className='dv-trailer-frame';f.title='Tráiler';
  f.src='https://www.youtube-nocookie.com/embed/'+encodeURIComponent(id)+'?autoplay=1&rel=0&modestbranding=1&playsinline=1';
  f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';
  el.replaceWith(f)};

/* "Gente activa": cada minuto se marca la última conexión del usuario con sesión */
let warned=false;
const beat=async()=>{
  if(document.hidden||typeof S==='undefined'||!S.u||typeof sb==='undefined')return;
  try{const{error}=await sb.rpc('touch_seen');if(error&&!warned){warned=true;console.warn('touch_seen:',error.message)}}catch{}
};
setInterval(beat,60000);document.addEventListener('visibilitychange',beat);setTimeout(beat,4000);
})();
