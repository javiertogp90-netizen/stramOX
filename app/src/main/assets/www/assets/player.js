/* streamOX · reproductor con opciones (MP4/MKV/WebM/HLS/torrent/embed) + editor de opciones del admin */
(()=>{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isMagnet=u=>/^magnet:\?/i.test(u),isTorrent=u=>/\.torrent(\?|#|$)/i.test(u);
const isHls=u=>/\.m3u8(\?|#|$)/i.test(u),isMkv=u=>/\.mkv(\?|#|$)/i.test(u);
const isFile=u=>/\.(mp4|mkv|webm|mov|m4v|ogv|ogg)(\?|#|$)/i.test(u);
/* Tipo de enlace: video directo / hls / torrent → sin anuncios · cualquier otra página → embed (puede tener anuncios) */
const kindOf=u=>{u=String(u||'').trim();return isMagnet(u)||isTorrent(u)?'torrent':isHls(u)?'hls':isFile(u)?'video':'embed'};
const ADS_FREE=k=>k!=='embed';
/* Si quieres bloquear ventanas emergentes de los embeds, pon true (algunos embeds dejan de funcionar con sandbox). */
const SANDBOX_EMBEDS=false;

window.stxOptName=(l,i)=>{const n=String(l?.label||'').trim();return !n||/^link\s*\d+/i.test(n)?`Opción ${i+1}`:n};
const linksOf=x=>{const L=Array.isArray(x?.links)?x.links.filter(l=>l?.url):[];return L.length?L:(x?.url?[{label:'Opción 1',url:x.url}]:[])};

/* hls.js se descarga solo cuando hace falta */
let hlsP;const loadHls=()=>window.Hls?Promise.resolve():(hlsP||(hlsP=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/hls.js@1.5.8/dist/hls.min.js';s.onload=ok;s.onerror=()=>{hlsP=null;no()};document.head.append(s)})));
/* Webtor (torrents) también bajo demanda */
let sdk;const loadSdk=()=>sdk||(sdk=new Promise((ok,no)=>{window.webtor=window.webtor||[];const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@webtor/embed-sdk-js/dist/index.min.js';s.charset='utf-8';s.async=true;s.onload=ok;s.onerror=()=>{sdk=null;no(new Error('sdk'))};document.head.append(s)}));

const svg=(p,s=22,extra='')=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${p}</svg>`;
const I={
  play:'<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  pause:'<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
  prev:'<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M6 6h2v12H6zM9.5 12 18 18V6z"/></svg>',
  next:'<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>',
  flag:svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',18),
  back:svg('<path d="M15 18l-6-6 6-6"/>'),
  r10:svg('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><text x="8" y="16" font-size="7" fill="currentColor" stroke="none" font-weight="700">10</text>'),
  f10:svg('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/><text x="8" y="16" font-size="7" fill="currentColor" stroke="none" font-weight="700">10</text>'),
  vol:svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
  mute:svg('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>'),
  fs:svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  pip:svg('<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor"/>'),
  opts:svg('<path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/>',18)
};
const fmt=t=>{if(!isFinite(t))return'0:00';t=Math.max(0,Math.floor(t));const h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0')};

let ST=null; /* estado del reproductor abierto */

function openPlayer({title,options,start=0,kind='m',episodes=null,epId=null,item=null}){
  stop();
  const P=$('#pl');
  ST={title,options,idx:0,kind,live:kind==='c',timers:[],cleanup:[],mediaCleanup:[],resume:0,v:null,eps:episodes&&episodes.length?episodes:null,epId,item};
  P.innerHTML=`<div class="pv">
    <header class="pv-top"><button class="pv-x f" id="pv-close" aria-label="Cerrar">${I.back}<span>Volver</span></button><div class="pv-title"><small id="pv-kick">${ST.live?'● EN VIVO':'REPRODUCIENDO'}</small><b id="pv-ttl">${esc(title||'')}</b></div>
      <div class="pv-head-actions"><button class="pv-hb f" id="pv-eprev" aria-label="Capítulo anterior" hidden>${I.prev}<span>Anterior</span></button><button class="pv-hb f" id="pv-enext" aria-label="Capítulo siguiente" hidden><span>Siguiente</span>${I.next}</button><button class="pv-hb f" id="pv-rep" aria-label="Reportar un problema">${I.flag}<span>Reportar</span></button></div></header>
    <div class="pv-stage" id="pv-stage">
      <div id="pv-media" class="pv-media"></div>
      <div class="pv-loading" id="pv-loading"><div class="pv-spin"></div><p id="pv-ltxt">Cargando…</p></div>
      <div class="pv-msg" id="pv-msg" hidden></div>
      <button class="pv-bigplay" id="pv-big" aria-label="Reproducir" hidden>${I.play}</button>
      <div class="pv-ctrl" id="pv-ctrl" hidden>
        <div class="pv-seek"><span class="pv-buf" id="pv-buf"></span><input type="range" id="pv-seek" min="0" max="1000" value="0" step="1" aria-label="Progreso"></div>
        <div class="pv-row">
          <button class="pv-b f" id="pv-prev" aria-label="Capítulo anterior" hidden>${I.prev}</button>
          <button class="pv-b f" id="pv-pp" aria-label="Reproducir o pausar">${I.play}</button>
          <button class="pv-b f" id="pv-next" aria-label="Capítulo siguiente" hidden>${I.next}</button>
          <button class="pv-b f" id="pv-r10" aria-label="Retroceder 10 segundos">${I.r10}</button>
          <button class="pv-b f" id="pv-f10" aria-label="Adelantar 10 segundos">${I.f10}</button>
          <button class="pv-b f" id="pv-mute" aria-label="Silenciar">${I.vol}</button>
          <input type="range" id="pv-vol" min="0" max="1" step="0.05" value="1" aria-label="Volumen">
          <span class="pv-time" id="pv-time">0:00 / 0:00</span>
          <span class="pv-sp"></span>
          <button class="pv-b pv-txt f" id="pv-speed" aria-label="Velocidad">1×</button>
          <button class="pv-b pv-txt f" id="pv-optbtn" aria-label="Cambiar de opción">${I.opts}<span>Opciones</span></button>
          <button class="pv-b f" id="pv-pip" aria-label="Imagen en imagen">${I.pip}</button>
          <button class="pv-b f" id="pv-fs" aria-label="Pantalla completa">${I.fs}</button>
        </div>
      </div>
      <div class="pv-pop" id="pv-pop" hidden></div>
      <div class="pv-end" id="pv-end" hidden></div>
    </div>
    <section class="pv-opts" id="pv-opts"></section>
  </div>`;
  P.classList.add('show');document.body.classList.add('pv-open');
  $('#pv-close').onclick=()=>stop();
  $('#pv-eprev').onclick=$('#pv-prev').onclick=()=>goEp(-1);
  $('#pv-enext').onclick=$('#pv-next').onclick=()=>goEp(1);
  $('#pv-rep').onclick=reportCurrent;
  paintHead();
  const onKey=e=>{if(!ST)return;const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=='range')return;const v=ST.v;
    if(e.key==='Escape'){if($('#pv-stage')?.classList.contains('fake-fs'))setFake(false);else if(!inFs())stop();return}
    if(!v)return;
    if(e.key===' '||e.key==='k'){e.preventDefault();togglePlay()}
    else if(e.key==='ArrowRight'){e.preventDefault();seekBy(10)}
    else if(e.key==='ArrowLeft'){e.preventDefault();seekBy(-10)}
    else if(e.key==='f'){toggleFs()}
    else if(e.key==='m'){v.muted=!v.muted}
    else if(e.key==='n'||e.key==='N'){goEp(1)}
    else if(e.key==='p'||e.key==='P'){goEp(-1)}};
  document.addEventListener('keydown',onKey);ST.cleanup.push(()=>document.removeEventListener('keydown',onKey));
  const fsch=()=>{const on=inFs();$('#pv-fs')?.classList.toggle('on',on);$('#pv-stage')?.classList.toggle('is-fs',on);if(!on&&!$('#pv-stage')?.classList.contains('fake-fs'))unlockOri()};
  ['fullscreenchange','webkitfullscreenchange'].forEach(ev=>{document.addEventListener(ev,fsch);ST.cleanup.push(()=>document.removeEventListener(ev,fsch))});
  select(Math.min(Math.max(0,start|0),options.length-1),false);
}

function drawOpts(){
  const o=ST.options,box=$('#pv-opts');if(!box)return;
  const k=kindOf(o[ST.idx].url);
  const tag=ST.live?'':(k==='torrent'?'<span class="pv-tag ok">Sin anuncios · se conecta a otros usuarios y puede tardar unos segundos. ¡Ten paciencia!</span>':ADS_FREE(k)?'<span class="pv-tag ok">Opción sin anuncios · puede tardar un poco más en cargar. ¡Ten paciencia!</span>':'<span class="pv-tag ads">Carga más rápido, pero puede mostrar anuncios.</span>');
  box.innerHTML=(o.length>1||tag)?`<div class="pv-opts-head"><b>${I.opts} ${o.length>1?'Cambiar de opción':'Reproducción'}</b>${tag}</div>${o.length>1?`<div class="pv-chips">${o.map((l,i)=>{const kk=kindOf(l.url);return`<button class="pv-chip f ${i===ST.idx?'on':''}" data-i="${i}"><span>${esc(stxOptName(l,i))}</span>${ST.live?'':`<em class="${ADS_FREE(kk)?'ok':'ads'}">${ADS_FREE(kk)?'SIN ADS':'ADS'}</em>`}</button>`}).join('')}</div>`:''}`:'';
  box.querySelectorAll('.pv-chip').forEach(b=>b.onclick=()=>{const i=+b.dataset.i;if(i!==ST.idx)select(i,true)});
  const pop=$('#pv-pop');
  if(pop){pop.innerHTML=`<div class="pv-pop-h">Cambiar de opción</div>${o.map((l,i)=>`<button class="pv-pop-i f ${i===ST.idx?'on':''}" data-i="${i}">${esc(stxOptName(l,i))}<small>${ST.live?'':ADS_FREE(kindOf(l.url))?'Sin anuncios':'Puede tener anuncios'}</small></button>`).join('')}`;
    pop.querySelectorAll('.pv-pop-i').forEach(b=>b.onclick=()=>{pop.hidden=true;const i=+b.dataset.i;if(i!==ST.idx)select(i,true)})}
}

function teardownMedia(){
  if(!ST)return;
  ST.timers.forEach(clearTimeout);ST.timers=[];
  const v=ST.v;if(v){try{v._h?.destroy()}catch{}try{v.pause();v.removeAttribute('src');v.load()}catch{}}
  ST.v=null;ST.mediaCleanup.forEach(f=>{try{f()}catch{}});ST.mediaCleanup=[];
  const m=$('#pv-media');if(m)m.innerHTML='';
}

function select(i,keepTime){
  if(!ST)return;
  let resume=0;if(keepTime&&ST.v&&!ST.live&&ST.v.currentTime>10)resume=ST.v.currentTime;
  teardownMedia();ST.idx=i;ST.resume=resume;
  drawOpts();
  const url=String(ST.options[i].url).trim(),k=kindOf(url);
  $('#pv-msg').hidden=true;$('#pv-end').hidden=true;$('#pv-big').hidden=true;$('#pv-ctrl').hidden=true;$('#pv-pop').hidden=true;
  $('#pv-stage').dataset.kind=k;
  const note=ST.live?'Cargando señal…':k==='embed'?'Cargando reproductor…':k==='torrent'?'Conectando con otros usuarios… puede tardar unos segundos.':'Esta opción no tiene anuncios y puede demorar un poco más en cargar. ¡Ten paciencia!';
  loading(true,note);
  if(k==='torrent')return startTorrent(url);
  if(k==='embed')return startEmbed(url);
  startVideo(url,k);
}
const loading=(on,t)=>{const l=$('#pv-loading');if(!l)return;l.hidden=!on;if(t)$('#pv-ltxt').textContent=t};

function msg(html,{retry,url,copy=true,vlc=true}={}){
  const b=$('#pv-msg');if(!b||!ST)return;loading(false);
  const o=ST.options,next=o.length>1?(ST.idx+1)%o.length:-1;
  b.hidden=false;
  b.innerHTML=`<button class="pv-msg-x f" id="pm-x" aria-label="Cerrar aviso">✕</button><p>${html}</p><div class="pm-actions">${next>=0?`<button class="btn s f" id="pm-next">Probar “${esc(stxOptName(o[next],next))}”</button>`:''}${retry?'<button class="btn g s f" id="pm-retry">Reintentar</button>':''}</div>`;
  $('#pm-next')?.addEventListener('click',()=>select(next,false));
  $('#pm-retry')?.addEventListener('click',retry);
  $('#pm-x')?.addEventListener('click',()=>{b.hidden=true});
}

/* ---------- Embed (páginas que no son mp4/mkv) ---------- */
function startEmbed(url){
  const f=document.createElement('iframe');
  f.src=url;f.allow='autoplay; fullscreen; picture-in-picture; encrypted-media';f.allowFullscreen=true;f.referrerPolicy='no-referrer';f.className='pv-frame';
  if(SANDBOX_EMBEDS)f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
  f.onload=()=>loading(false);
  $('#pv-media').append(f);
  ST.timers.push(setTimeout(()=>{const l=$('#pv-loading');if(l&&!l.hidden)loading(true,'Sigue cargando… si no aparece, prueba otra opción.')},12000));
  ST.timers.push(setTimeout(()=>loading(false),25000));
}

/* ---------- Torrent ---------- */
function startTorrent(url){
  $('#pv-media').innerHTML='<div id="webtor-player" class="webtor"></div>';
  loadSdk().then(()=>{if(!ST||String(ST.options[ST.idx].url).trim()!==url)return;const h=$('#pv-stage').clientHeight||480;window.webtor.push({id:'webtor-player',width:'100%',height:h+'px',[isMagnet(url)?'magnet':'torrentUrl']:url});ST.timers.push(setTimeout(()=>loading(false),6000))})
   .catch(()=>msg('No se pudo cargar el reproductor de torrents (Webtor). Revisa tu conexión o desactiva el bloqueador de anuncios para este sitio.',{url,copy:false,vlc:false}));
}

/* ---------- Video directo / HLS ---------- */
function startVideo(url,k){
  const stage=$('#pv-stage');
  const v=document.createElement('video');
  v.playsInline=true;v.autoplay=true;v.preload='auto';v.setAttribute('controlslist','nodownload');v.className='pv-video';
  v.oncontextmenu=e=>e.preventDefault();
  $('#pv-media').append(v);ST.v=v;
  $('#pv-ctrl').hidden=false;
  const el={pp:$('#pv-pp'),seek:$('#pv-seek'),buf:$('#pv-buf'),time:$('#pv-time'),mute:$('#pv-mute'),vol:$('#pv-vol'),big:$('#pv-big'),pop:$('#pv-pop')};
  const paint=()=>{if(ST?.v!==v)return;const d=v.duration,t=v.currentTime;
    if(isFinite(d)&&d>0){el.seek.disabled=false;el.seek.value=Math.round(t/d*1000);el.time.textContent=fmt(t)+' / '+fmt(d);try{const b=v.buffered;el.buf.style.width=(b.length?Math.min(100,b.end(b.length-1)/d*100):0)+'%'}catch{}}
    else{el.seek.disabled=true;el.seek.value=1000;el.time.textContent='EN VIVO';el.buf.style.width='0'}
    el.seek.style.setProperty('--p',(el.seek.value/10)+'%')};
  const paintPP=()=>{el.pp.innerHTML=v.paused?I.play:I.pause;el.big.hidden=!v.paused||!!v.error||v.readyState<2;stage.classList.toggle('paused',v.paused)};
  const paintVol=()=>{el.mute.innerHTML=v.muted||v.volume===0?I.mute:I.vol;el.vol.value=v.muted?0:v.volume};
  v.addEventListener('timeupdate',paint);v.addEventListener('progress',paint);v.addEventListener('durationchange',paint);
  v.addEventListener('play',paintPP);v.addEventListener('pause',paintPP);v.addEventListener('volumechange',paintVol);
  v.addEventListener('waiting',()=>{if(!v.paused)loading(true,'Cargando…')});
  v.addEventListener('canplay',()=>{loading(false);paintPP()});
  v.addEventListener('playing',()=>{loading(false);$('#pv-msg').hidden=true;paintPP()});
  v.addEventListener('loadedmetadata',()=>{if(ST.resume>0&&isFinite(v.duration)&&ST.resume<v.duration-5)v.currentTime=ST.resume;ST.resume=0;paint()});
  el.seek.oninput=()=>{if(isFinite(v.duration))v.currentTime=el.seek.value/1000*v.duration};
  el.pp.onclick=el.big.onclick=togglePlay;
  $('#pv-r10').onclick=()=>seekBy(-10);$('#pv-f10').onclick=()=>seekBy(10);
  el.mute.onclick=()=>{v.muted=!v.muted;if(!v.muted&&v.volume===0)v.volume=.7};
  el.vol.oninput=()=>{v.muted=false;v.volume=+el.vol.value};
  const sp=[1,1.25,1.5,2,.75];let si=0;$('#pv-speed').onclick=e=>{si=(si+1)%sp.length;v.playbackRate=sp[si];e.currentTarget.textContent=sp[si]+'×'};
  const pip=$('#pv-pip');if(!document.pictureInPictureEnabled)pip.hidden=true;else pip.onclick=()=>{document.pictureInPictureElement?document.exitPictureInPicture():v.requestPictureInPicture?.().catch(()=>{})};
  $('#pv-fs').onclick=toggleFs;
  const ob=$('#pv-optbtn');ob.hidden=ST.options.length<2;
  let hideT;const showCtrl=()=>{stage.classList.add('show-ctrl');clearTimeout(hideT);hideT=setTimeout(()=>{if(!v.paused&&el.pop.hidden)stage.classList.remove('show-ctrl')},3000)};
  ob.onclick=e=>{e.stopPropagation();el.pop.hidden=!el.pop.hidden;showCtrl()};
  v.addEventListener('click',()=>{if(!el.pop.hidden){el.pop.hidden=true;return}togglePlay()});
  v.addEventListener('dblclick',toggleFs);
  v.addEventListener('ended',()=>{const n=epInfo();if(!n?.next)return;const e=n.next,b=$('#pv-end');if(!b)return;
    b.hidden=false;b.innerHTML=`<small>Siguiente capítulo</small><b>T${e.season} · E${e.number} — ${esc(e.title||'')}</b><div><button class="btn f" id="pe-go">${I.next} Reproducir ahora</button><button class="btn g f" id="pe-no">Cerrar</button></div>`;
    $('#pe-go').onclick=()=>goEp(1);$('#pe-no').onclick=()=>{b.hidden=true}});
  ['mousemove','touchstart','keydown'].forEach(ev=>stage.addEventListener(ev,showCtrl,{passive:true}));
  stage.addEventListener('mouseleave',()=>{if(!v.paused&&el.pop.hidden)stage.classList.remove('show-ctrl')});
  ST.mediaCleanup.push(()=>{clearTimeout(hideT);['mousemove','touchstart','keydown'].forEach(ev=>stage.removeEventListener(ev,showCtrl))});showCtrl();
  /* errores */
  v.onerror=()=>{if(!v.getAttribute('src')&&!v._h)return;
    if(location.protocol==='https:'&&/^http:\/\//i.test(url))return msg('El enlace es <b>http://</b> y el sitio es <b>https://</b>, así que el navegador lo bloquea. Usa un enlace https.',{url});
    msg(isMkv(url)?'Tu navegador no pudo reproducir este MKV: el códec de video o audio no es compatible, o el enlace no responde. Funciona mejor en Chrome o Edge con H.264/AAC.':'No se pudo reproducir este video. Revisa que el enlace siga activo.',{url,retry:()=>select(ST.idx,false)})};
  /* sin audio (AC3 / E-AC3 / DTS) */
  v.addEventListener('playing',()=>{ST.timers.push(setTimeout(()=>{if(ST?.v!==v)return;
    const noAudio=!v.paused&&!v.muted&&v.currentTime>2&&((v.webkitAudioDecodedByteCount===0)||(v.mozHasAudio===false)||(v.audioTracks&&v.audioTracks.length===0));
    if(noAudio)msg('Se ve el video pero no hay audio: el audio del archivo (AC3, E-AC3 o DTS) no es compatible con navegadores. Prueba otra opción o ábrelo en VLC.',{url})},4000))},{once:true});
  ST.timers.push(setTimeout(()=>{if(ST?.v===v&&v.readyState===0&&!v.error)loading(true,'Está tardando en responder… el servidor del enlace puede estar lento. Puedes esperar o probar otra opción.')},15000));
  ST.timers.push(setTimeout(()=>{if(ST?.v===v&&v.readyState===0&&!v.error)msg('Está tardando demasiado en responder. El servidor del enlace puede estar lento o caído.',{url,retry:()=>select(ST.idx,false)})},40000));
  /* arranque */
  const go=()=>{v.src=url;v.load();v.play?.().catch(()=>{paintPP()})};
  if(k==='hls'){
    if(v.canPlayType('application/vnd.apple.mpegurl')){go()}
    else loadHls().then(()=>{if(ST?.v!==v)return;if(!window.Hls||!Hls.isSupported())return msg('Tu navegador no puede reproducir esta señal en vivo.',{url});
      const h=new Hls({maxBufferLength:20,enableWorker:true});h.loadSource(url);h.attachMedia(v);v._h=h;
      h.on(Hls.Events.ERROR,(_,d)=>{if(!d.fatal)return;if(d.type===Hls.ErrorTypes.NETWORK_ERROR){h.startLoad()}else if(d.type===Hls.ErrorTypes.MEDIA_ERROR){h.recoverMediaError()}else msg('No se pudo cargar la señal en vivo. El canal puede estar caído.',{url,retry:()=>select(ST.idx,false)})});
      v.play?.().catch(()=>{})}).catch(()=>msg('No se pudo cargar el módulo de video en vivo. Revisa tu conexión.',{url}))
  }else go();
  paint();paintPP();paintVol();
}
function togglePlay(){const v=ST?.v;if(!v)return;v.paused?v.play().catch(()=>{}):v.pause()}
function seekBy(s){const v=ST?.v;if(!v||!isFinite(v.duration))return;v.currentTime=Math.min(v.duration,Math.max(0,v.currentTime+s))}
const inFs=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
const lockOri=()=>{try{screen.orientation?.lock?.('landscape')?.catch(()=>{})}catch{}};
const unlockOri=()=>{try{screen.orientation?.unlock?.()}catch{}};
/* Pantalla completa "simulada": para iPhone/iPad, donde el navegador no deja poner un div en pantalla completa. Así se conservan los controles propios. */
function setFake(on){const st=$('#pv-stage');if(!st)return;
  st.classList.toggle('fake-fs',on);document.body.classList.toggle('pv-fake',on);$('#pv-fs')?.classList.toggle('on',on);
  if(on){const P=$('#pl');if(P)P.scrollTop=0;lockOri()}else if(!inFs())unlockOri()}
function toggleFs(){const st=$('#pv-stage');if(!st)return;
  if(inFs()){(document.exitFullscreen||document.webkitExitFullscreen).call(document);return}
  if(st.classList.contains('fake-fs')){setFake(false);return}
  const req=st.requestFullscreen||st.webkitRequestFullscreen;
  if(!req)return setFake(true);
  try{Promise.resolve(req.call(st)).then(lockOri).catch(()=>setFake(true))}catch{setFake(true)}}

/* ---------- Series: anterior / siguiente ---------- */
const epOpts=e=>{const seen=new Set(),L=[];const add=(u,l)=>{u=String(u||'').trim();if(!u||seen.has(u))return;seen.add(u);L.push({label:/^opci[oó]n\s*\d+$/i.test(l||'')?'':(l||''),url:u})};
  add(e.url);(Array.isArray(e.links)?e.links:[]).forEach(l=>add(l?.url,l?.label));return L};
function epInfo(){if(!ST?.eps)return null;const i=ST.eps.findIndex(e=>e.id==ST.epId);if(i<0)return null;return{i,prev:ST.eps[i-1],next:ST.eps[i+1]}}
function paintHead(){if(!ST)return;const n=epInfo(),ep=n&&ST.eps[n.i];
  const k=$('#pv-kick'),t=$('#pv-ttl');
  if(k)k.textContent=ST.live?'● EN VIVO':ep?`REPRODUCIENDO · T${ep.season} · E${ep.number}`:'REPRODUCIENDO';
  if(t)t.textContent=ST.title||'';
  [['#pv-eprev',n?.prev,'Anterior'],['#pv-enext',n?.next,'Siguiente'],['#pv-prev',n?.prev,'Anterior'],['#pv-next',n?.next,'Siguiente']].forEach(([sel,e,lb])=>{const b=$(sel);if(!b)return;
    b.hidden=!n;b.disabled=!e;b.title=e?`${lb}: E${e.number} — ${e.title||''}`:(lb==='Anterior'?'Es el primer capítulo':'Es el último capítulo')})}
function goEp(d){const n=epInfo();const e=d<0?n?.prev:n?.next;if(!e)return;
  const opts=epOpts(e);if(!opts.length)return toast('Ese capítulo no tiene enlace de video');
  ST.epId=e.id;ST.title=e.title||`Capítulo ${e.number}`;ST.options=opts;ST.item={...(ST.item||{}),id:e.id};
  paintHead();try{window.stxLogWatch?.('e',e.id)}catch{}
  select(0,false)}

/* ---------- Reportar ---------- */
function reportCurrent(){if(!ST)return;const it=ST.item||{},o=ST.options[ST.idx]||{};
  if(inFs())(document.exitFullscreen||document.webkitExitFullscreen).call(document);setFake(false);
  const n=epInfo(),ep=n&&ST.eps[n.i];
  const sTitle=(typeof S!=='undefined'&&S.curSeries?.title)||'Serie';
  const title=ep?`${sTitle} · T${ep.season}E${ep.number} — ${ep.title||''}`:ST.title;
  if(!window.stxReport)return toast('Reportes no disponibles');
  window.stxReport({kind:it.k==='e'?'s':(it.k||'m'),id:it.k==='e'?(it.series||(typeof S!=='undefined'?S.curSeries?.id:null)):it.id,episodeId:ep?.id||null,title,optionLabel:window.stxOptName?stxOptName(o,ST.idx):'',optionUrl:o.url||'',fromPlayer:true})}

/* ---------- API pública ---------- */
window.openStxPlayer=openPlayer;
window.play=function(k,id,start=0){
  const x=(k==='m'?C.m:k==='c'?C.c:C.e).find(i=>i.id==id);
  if(!x)return toast('Sin enlace de video');
  const options=k==='m'?linksOf(x):k==='e'?epOpts(x):(x?.url?[{label:'Opción 1',url:String(x.url).trim()}]:[]);
  if(!options.length)return toast('Sin enlace de video');
  openPlayer({title:x.title||x.name||'Reproduciendo',options,start,kind:k,episodes:k==='e'?(C.e||[]):null,epId:k==='e'?x.id:null,item:{k,id:x.id,series:k==='e'?(typeof S!=='undefined'?S.curSeries?.id:null):null}});
};
window.playStxMovieOption=(id,i=0)=>window.play('m',id,i);
/* Al cerrar se corta la transferencia, para que no siga descargando en segundo plano. */
function stop(){
  const P=$('#pl');if(!P)return;
  if(ST){teardownMedia();ST.cleanup.forEach(f=>f());if(inFs())try{(document.exitFullscreen||document.webkitExitFullscreen).call(document)}catch{}}
  unlockOri();ST=null;P.classList.remove('show');P.innerHTML='';document.body.classList.remove('pv-open','pv-fake');
}
window.stop=stop;

/* ---------- Editor de opciones (Admin > Películas) ---------- */
const kindHint=u=>{if(!String(u||'').trim())return'';const k=kindOf(u);return k==='embed'?'Página / embed · puede mostrar anuncios':k==='torrent'?'Torrent · sin anuncios':k==='hls'?'Video en vivo (m3u8) · sin anuncios':'Video directo · sin anuncios'};
function addRow(r={}){
  const host=$('#opt-rows');if(!host)return;
  const i=host.children.length+1,div=document.createElement('div');div.className='opt-row';
  const auto=!r.name||/^Opción \d+$/.test(r.name);
  div.innerHTML=`<span class="opt-n">${i}</span><input class="opt-name" data-auto="${auto?1:0}" placeholder="Nombre (ej. Español)" value="${esc(r.name||'Opción '+i)}" maxlength="40"><input class="opt-url" placeholder="Enlace (mp4, mkv, m3u8, magnet o página para incrustar)" value="${esc(r.url||'')}"><button type="button" class="btn r s opt-del" title="Quitar esta opción">✕</button><small class="opt-kind">${esc(kindHint(r.url))}</small>`;
  const nm=div.querySelector('.opt-name'),ur=div.querySelector('.opt-url');
  nm.addEventListener('input',()=>{nm.dataset.auto='0'});
  ur.addEventListener('input',()=>{div.querySelector('.opt-kind').textContent=kindHint(ur.value)});
  div.querySelector('.opt-del').onclick=()=>{div.remove();renumber()};
  host.append(div);
}
function renumber(){[...document.querySelectorAll('#opt-rows .opt-row')].forEach((r,i)=>{r.querySelector('.opt-n').textContent=i+1;const n=r.querySelector('.opt-name');if(n.dataset.auto==='1')n.value='Opción '+(i+1)})}
window.stxOptInit=links=>{
  const host=$('#opt-rows');if(!host)return;host.innerHTML='';
  (links||[]).forEach((l,i)=>addRow({name:stxOptName(l,i),url:l.url||''}));
  while(host.children.length<4)addRow({});
  $('#opt-add').onclick=()=>{addRow({});host.lastElementChild.querySelector('.opt-url').focus()};
};
window.stxOptCollect=()=>[...document.querySelectorAll('#opt-rows .opt-row')].map(r=>({auto:r.querySelector('.opt-name').dataset.auto==='1',label:r.querySelector('.opt-name').value.trim(),url:r.querySelector('.opt-url').value.trim()})).filter(x=>x.url).map((x,i)=>({label:x.auto||!x.label?`Opción ${i+1}`:x.label,url:x.url}));
})();
