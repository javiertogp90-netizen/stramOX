/* streamOX · verificador de enlaces (películas, series, capítulos, canales) */
(()=>{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const FILE_RE=/\.(mp4|mkv|webm|mov|m4v|ogv|ogg|avi|ts)(\?|#|$)/i,HLS_RE=/\.m3u8(\?|#|$)/i,MKV_RE=/\.mkv(\?|#|$)/i;

/* ---------- comprobación de un enlace ---------- */
function probe(u,timeout){return new Promise(res=>{const v=document.createElement('video');v.preload='metadata';v.muted=true;let done=false;
  const end=r=>{if(done)return;done=true;clearTimeout(t);try{v.removeAttribute('src');v.load()}catch{}res(r)};
  const t=setTimeout(()=>end({ok:false,timeout:true}),timeout);
  v.onloadedmetadata=()=>end({ok:true});v.onerror=()=>end({ok:false,code:v.error?.code});v.src=u})}
async function check(u,timeout){
  u=String(u||'').trim();
  if(/^magnet:|\.torrent(\?|#|$)/i.test(u))return{s:'skip',m:'Torrent / magnet (no verificable)'};
  if(!/^https?:\/\//i.test(u))return{s:'skip',m:'No es un enlace http'};
  if(!FILE_RE.test(u)&&!HLS_RE.test(u))return{s:'skip',m:'Página / embed (no se puede verificar)'};
  if(location.protocol==='https:'&&/^http:\/\//i.test(u))return{s:'maybe',m:'Enlace http: el navegador lo bloquea desde una página https, puede fallar al reproducir'};
  /* 1) petición con Range: da el código HTTP real cuando el servidor permite CORS */
  const ctl=new AbortController();let status=null,netErr=false,timedOut=false;const tm=setTimeout(()=>{timedOut=true;ctl.abort()},timeout);
  try{const r=await fetch(u,{headers:{Range:'bytes=0-0'},signal:ctl.signal,cache:'no-store'});status=r.status;ctl.abort()}
  catch(e){if(timedOut&&status===null){}else if(status===null)netErr=true}
  clearTimeout(tm);
  if(status!==null){
    if(status===200||status===206||status===416)return{s:'ok',m:'Responde (HTTP '+status+')'};
    if(status===404||status===410)return{s:'bad',m:'No existe (HTTP '+status+')'};
    if(status===401||status===403)return{s:'bad',m:'Acceso denegado (HTTP '+status+')'};
    if(status===429)return{s:'maybe',m:'Demasiadas solicitudes (429): usa un lote más chico'};
    return{s:'bad',m:'Error HTTP '+status}}
  if(timedOut)return{s:'bad',m:'Sin respuesta (tiempo agotado)'};
  /* 2) el servidor no permite CORS o no responde: ¿se alcanza el servidor? */
  const c2=new AbortController(),t2=setTimeout(()=>c2.abort(),timeout);let reach=false;
  try{await fetch(u,{mode:'no-cors',signal:c2.signal,cache:'no-store'});reach=true;c2.abort()}catch{}
  clearTimeout(t2);
  if(!reach)return{s:'bad',m:'El servidor no responde (caído o dominio inexistente)'};
  if(HLS_RE.test(u))return{s:'maybe',m:'El servidor responde pero no permite confirmar el archivo'};
  /* 3) probar a abrir el video */
  const p=await probe(u,timeout);
  if(p.ok)return{s:'ok',m:'El video abre correctamente'};
  if(p.timeout)return{s:'bad',m:'Sin respuesta (tiempo agotado)'};
  if(MKV_RE.test(u))return{s:'maybe',m:'Responde, pero el navegador no pudo abrir este .mkv (puede estar bien, depende del códec)'};
  return{s:'bad',m:'No se pudo abrir (no existe, está bloqueado o el archivo no es reproducible)'}}

/* ---------- datos ---------- */
async function fetchAll(table,cols){const all=[];for(let from=0;;from+=1000){const{data,error}=await sb.from(table).select(cols).range(from,from+999);if(error)throw error;all.push(...(data||[]));if(!data||data.length<1000)break}return all}
const linksOf=x=>{const L=(Array.isArray(x?.links)?x.links:[]).filter(l=>l?.url).map(l=>({label:l.label||'',url:String(l.url).trim()}));
  if(x?.url&&!L.some(l=>l.url===String(x.url).trim()))L.unshift({label:'',url:String(x.url).trim()});return L};
async function loadTasks(scope){
  const T=[];
  if(scope==='movies'||scope==='all'){for(const m of await fetchAll('movies','id,title,year,url,links'))T.push({table:'movies',id:m.id,title:m.title+(m.year?` (${m.year})`:''),kind:'Película',links:linksOf(m),row:m})}
  if(scope==='series'||scope==='all'){for(const s of await fetchAll('series','id,title,year,links'))if(linksOf(s).length)T.push({table:'series',id:s.id,title:s.title,kind:'Serie',links:linksOf(s),row:s})}
  if(scope==='eps'||scope==='all'){const ss=await fetchAll('series','id,title');const nm=Object.fromEntries(ss.map(s=>[s.id,s.title]));
    for(const e of await fetchAll('episodes','*'))T.push({table:'episodes',id:e.id,title:`${nm[e.series_id]||'Serie'} · T${e.season} E${e.number}${e.title?' — '+e.title:''}`,kind:'Capítulo',seriesId:e.series_id,links:linksOf(e),row:e})}
  if(scope==='channels'||scope==='all'){for(const c of await fetchAll('channels','id,name,url'))T.push({table:'channels',id:c.id,title:c.name,kind:'Canal',links:linksOf(c),row:c})}
  return T.filter(t=>t.links.length)}

/* ---------- estado ---------- */
let ST=null;
const taskStatus=t=>{const R=t.links.map(l=>ST.res.get(l.url));if(R.some(r=>!r))return'pending';const C=R.filter(r=>r.s!=='skip');if(!C.length)return'skip';
  const ok=C.some(r=>r.s==='ok'),bad=C.some(r=>r.s==='bad'),mb=C.some(r=>r.s==='maybe');
  if(ok&&!bad&&!mb)return'ok';if(!ok&&bad&&!mb)return'bad';if(!ok&&!bad)return'maybe';return'partial'};
const LABEL={bad:['Roto','bad'],partial:['Enlaces rotos','warn'],maybe:['Dudoso','']};

const BATCHES=[[2,'Lote de 2 · 🐢 lento · 🟢 muy seguro'],[5,'Lote de 5 · ⚡ rápido · 🟢 seguro (recomendado)'],[10,'Lote de 10 · ⚡⚡ más rápido · 🟢 seguro'],[20,'Lote de 20 · ⚡⚡⚡ muy rápido · 🟡 carga alta'],[30,'Lote de 30 · ⚡⚡⚡⚡ pesado · 🟠 puede trabar el navegador'],[50,'Lote de 50 · 🔴 peligroso: puede colgar la página o bloquearte en el servidor']];

window.stxLinkBar=function(){
  const sc={peli:['movies','películas'],serie:['series','series y capítulos'],caps:['eps','capítulos'],canal:['channels','canales']}[S.tab];
  const ad=$('#ad');if(!sc||!ad||$('#lc-bar'))return;
  const bar=document.createElement('div');bar.id='lc-bar';bar.className='lc-bar';
  bar.innerHTML=`<button class="btn g f" id="lc-open">🔍 Verificar enlaces de ${sc[1]}</button><span class="mut">Busca los que ya no funcionan y te deja editarlos o eliminarlos.</span>`;
  ad.before(bar);$('#lc-open').onclick=()=>stxLinkCheck(S.tab==='serie'?'series_eps':sc[0]);
};

window.stxLinkCheck=function(scope){
  const ad=$('#ad');if(!ad)return;stopScan();
  const sel=(scope==='series_eps')?'eps':scope;
  ad.innerHTML=`<div class="panel lc"><div class="panel-heading"><div><span class="section-kicker">MANTENIMIENTO</span><h3>Verificar enlaces</h3>
    <p class="mut">Comprueba que cada enlace de video (.mp4, .mkv, .m3u8…) responda. Los torrents y páginas embed no se pueden verificar. Un <b>lote</b> es cuántos enlaces se revisan a la vez: más grande es más rápido, pero carga más tu navegador y los servidores.</p></div></div>
    <div class="lc-opts">
      <label>Qué revisar<select id="lc-scope"><option value="movies">Películas</option><option value="eps">Capítulos de series</option><option value="series">Enlace de la serie</option><option value="channels">Canales de TV</option><option value="all">Todo</option></select></label>
      <label>Tamaño del lote<select id="lc-batch">${BATCHES.map(([n,l])=>`<option value="${n}" ${n===5?'selected':''}>${l}</option>`).join('')}</select></label>
      <label>Pausa entre lotes<select id="lc-pause"><option value="0">Sin pausa</option><option value="500" selected>0,5 s</option><option value="1000">1 s</option><option value="2000">2 s</option></select></label>
      <label>Tiempo máximo por enlace<select id="lc-to"><option value="8000">8 s</option><option value="15000" selected>15 s</option><option value="30000">30 s</option></select></label>
    </div>
    <div class="pr"><button class="btn f" id="lc-go">Iniciar análisis</button><button class="btn g" id="lc-stop" hidden>Detener</button></div>
    <div id="lc-prog"></div><div id="lc-filters"></div><div id="lc-list"></div></div>`;
  $('#lc-scope').value=sel;
  $('#lc-batch').onchange=()=>{if(+$('#lc-batch').value>=30)toast('Lotes grandes pueden trabar el navegador o hacer que un servidor te bloquee')};
  $('#lc-go').onclick=start;$('#lc-stop').onclick=stopScan;
  $('#lc-list').onclick=onAction;
};
function stopScan(){if(ST)ST.stop=true}

async function start(){
  const scope=$('#lc-scope').value,batch=+$('#lc-batch').value,pause=+$('#lc-pause').value,to=+$('#lc-to').value;
  const prog=$('#lc-prog');$('#lc-go').disabled=true;prog.innerHTML='<p class="mut">Cargando catálogo…</p>';
  let tasks;try{tasks=await loadTasks(scope)}catch(e){$('#lc-go').disabled=false;return prog.innerHTML=`<p class="mut">No se pudo leer el catálogo: ${esc(e.message)}</p>`}
  ST={tasks,res:new Map(),stop:false,filter:'all',to,done:0,t0:Date.now()};
  const urls=[...new Set(tasks.flatMap(t=>t.links.map(l=>l.url)))];ST.total=urls.length;
  if(!urls.length){$('#lc-go').disabled=false;return prog.innerHTML='<p class="mut">No hay enlaces para revisar.</p>'}
  $('#lc-stop').hidden=false;
  for(let i=0;i<urls.length&&!ST.stop;i+=batch){
    await Promise.all(urls.slice(i,i+batch).map(async u=>{const r=await check(u,to);ST.res.set(u,r);ST.done++}));
    paint();if(pause&&i+batch<urls.length&&!ST.stop)await sleep(pause)}
  const stopped=ST.stop;ST.finished=true;$('#lc-stop').hidden=true;$('#lc-go').disabled=false;paint(stopped?'Análisis detenido':'Análisis terminado')}

function counts(){const c={ok:0,bad:0,maybe:0,skip:0};ST.res.forEach(r=>c[r.s]++);return c}
function paint(msg){
  if(!ST)return;const c=counts(),el=(Date.now()-ST.t0)/1000,rate=ST.done/Math.max(el,.1);
  $('#lc-prog').innerHTML=`<div class="imp-bar"><i style="width:${Math.round(ST.done/ST.total*100)}%"></i></div>
    <p class="mut">${msg?`<b>${msg}.</b> `:''}${ST.done}/${ST.total} enlaces · ${rate.toFixed(1)} por segundo · <span class="lc-ok">${c.ok} funcionan</span> · <span class="lc-bad">${c.bad} rotos</span> · ${c.maybe} dudosos · ${c.skip} omitidos</p>`;
  const groups={bad:[],partial:[],maybe:[]};ST.tasks.forEach(t=>{const s=taskStatus(t);if(groups[s])groups[s].push(t)});ST.groups=groups;
  const pill=(k,l,n)=>`<button class="filter-pill ${ST.filter===k?'active':''}" data-f="${k}">${l} (${n})</button>`;
  $('#lc-filters').innerHTML=(groups.bad.length+groups.partial.length+groups.maybe.length)?`<div class="rp-filters lc-filters">${pill('all','Todos',groups.bad.length+groups.partial.length+groups.maybe.length)}${pill('bad','Rotos',groups.bad.length)}${pill('partial','Con enlaces rotos',groups.partial.length)}${pill('maybe','Dudosos',groups.maybe.length)}
    ${groups.partial.length?'<button class="btn g s" data-a="bulk-links">Quitar enlaces rotos de los parciales</button>':''}${groups.bad.length?'<button class="btn r s" data-a="bulk-del">Eliminar todos los rotos</button>':''}</div>`:'';
  $('#lc-filters').querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{ST.filter=b.dataset.f;paint()});
  $('#lc-filters').querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>onAction({target:b}));
  let list=[...groups.bad.map(t=>[t,'bad']),...groups.partial.map(t=>[t,'partial']),...groups.maybe.map(t=>[t,'maybe'])];
  if(ST.filter!=='all')list=list.filter(x=>x[1]===ST.filter);
  const shown=list.slice(0,250);
  $('#lc-list').innerHTML=shown.length?`<div class="rp-list">${shown.map(([t,s])=>row(t,s)).join('')}</div>${list.length>shown.length?`<p class="mut">Mostrando ${shown.length} de ${list.length}. Arregla estos y vuelve a analizar.</p>`:''}`:(ST.finished?'<p class="mut lc-none">🎉 No se encontraron problemas en esta revisión.</p>':'');
}
const key=t=>t.table+':'+t.id;
function row(t,s){const [lb,cl]=LABEL[s];const many=t.links.length>1;
  return`<article class="rp-row lc-row" data-k="${key(t)}"><div class="rp-top"><b>${esc(t.title)}</b><span class="tag">${t.kind}</span><span class="tag ${cl}">${lb}</span></div>
  ${t.links.map((l,i)=>{const r=ST.res.get(l.url)||{s:'skip',m:'Sin revisar'};
    return`<div class="lc-link ${r.s}" data-i="${i}"><i class="lc-dot ${r.s}"></i><div class="lc-info"><code>${esc(l.url)}</code><small>${esc(l.label?l.label+' · ':'')}${esc(r.m)}</small>
    <div class="lc-edit" hidden><input type="text" value="${esc(l.url)}" spellcheck="false"><button class="btn f s" data-a="save-link">Guardar y probar</button><button class="btn g s" data-a="cancel-edit">Cancelar</button></div></div>
    <div class="lc-btns"><button class="btn g s" data-a="edit-link">Cambiar enlace</button><button class="btn g s" data-a="copy">Copiar</button><button class="btn g s" data-a="retest">Reprobar</button>${many&&r.s==='bad'?'<button class="btn g s" data-a="rm-link">Quitar</button>':''}</div></div>`}).join('')}
  <div class="pr">${t.table==='movies'||t.table==='series'?'<button class="btn g s" data-a="edit">Editar ficha</button>':''}${t.table==='episodes'&&t.seriesId?'<button class="btn g s" data-a="open-series">Abrir serie</button>':''}<button class="btn r s" data-a="del">Eliminar ${t.kind.toLowerCase()}</button></div></article>`}

/* ---------- acciones ---------- */
let rt;const softReload=()=>{clearTimeout(rt);rt=setTimeout(()=>{try{reload()}catch{}},2500)};
async function saveLinks(t,links){
  const first=links[0]?.url||null;let q;
  if(t.table==='channels')q=sb.from('channels').update({url:first});
  else if(t.table==='movies')q=sb.from('movies').update({links,url:first});
  else if(t.table==='series')q=sb.from('series').update({links});
  else{let r=await sb.from('episodes').update({links,url:first}).eq('id',t.id);if(r.error&&/links/i.test(r.error.message))r=await sb.from('episodes').update({url:first}).eq('id',t.id);
    if(r.error)throw r.error;t.links=links;t.row={...t.row,url:first,links};return}
  const{error}=await q.eq('id',t.id);if(error)throw error;t.links=links;t.row={...t.row,url:first,links}}
async function delTask(t){const{error}=await sb.from(t.table).delete().eq('id',t.id);if(error)throw error;ST.tasks=ST.tasks.filter(x=>x!==t)}
async function onAction(e){
  const b=e.target.closest?e.target.closest('[data-a]'):e.target;if(!b||!ST)return;const a=b.dataset.a;
  if(a==='bulk-links'){const L=ST.groups.partial;if(!confirm(`¿Quitar los enlaces rotos de ${L.length} título(s)? Se conservan los que funcionan.`))return;
    let n=0;for(const t of L){try{const keep=t.links.filter(l=>ST.res.get(l.url)?.s!=='bad');if(keep.length&&keep.length<t.links.length){await saveLinks(t,keep);n++}}catch(er){toast(er.message)}}toast(`${n} título(s) actualizados`);softReload();return paint()}
  if(a==='bulk-del'){const L=ST.groups.bad;if(!confirm(`¿Eliminar ${L.length} título(s) cuyos enlaces están todos rotos? Te recomiendo revisar la lista antes: algunos servidores sin CORS pueden marcar como roto un video que sí existe. Esta acción no se puede deshacer.`))return;
    let n=0;for(const t of L){try{await delTask(t);n++}catch(er){toast(er.message)}}toast(`${n} eliminados`);softReload();return paint()}
  const card=b.closest('.lc-row');if(!card)return;const t=ST.tasks.find(x=>key(x)===card.dataset.k);if(!t)return;
  const ln=b.closest('.lc-link'),i=ln?+ln.dataset.i:-1,l=t.links[i];
  try{
    if(a==='copy'){await navigator.clipboard?.writeText(l.url);toast('Enlace copiado')}
    else if(a==='edit-link'){ln.querySelector('.lc-edit').hidden=false;ln.querySelector('input').focus()}
    else if(a==='cancel-edit'){ln.querySelector('.lc-edit').hidden=true}
    else if(a==='save-link'){const nu=ln.querySelector('input').value.trim();if(!nu)return toast('Escribe el enlace');if(nu===l.url){ln.querySelector('.lc-edit').hidden=true;return}
      await saveLinks(t,t.links.map((x,k)=>k===i?{...x,url:nu}:x));toast('Enlace actualizado');ST.res.set(nu,await check(nu,ST.to));softReload();paint()}
    else if(a==='retest'){b.disabled=true;b.textContent='Probando…';ST.res.set(l.url,await check(l.url,ST.to));paint()}
    else if(a==='rm-link'){if(!confirm('¿Quitar este enlace? Se conservan los demás.'))return;await saveLinks(t,t.links.filter((_,k)=>k!==i));toast('Enlace quitado');softReload();paint()}
    else if(a==='edit'){S.tab=t.table==='movies'?'peli':'serie';admin();media(t.table,t.id)}
    else if(a==='open-series'){S.tab='serie';admin();media('series',t.seriesId)}
    else if(a==='del'){if(!confirm(`¿Eliminar "${t.title}"? Esta acción no se puede deshacer.`))return;await delTask(t);toast('Eliminado');softReload();paint()}
  }catch(er){toast(er.message||'Error')}
}
})();
