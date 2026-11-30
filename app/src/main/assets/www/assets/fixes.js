/* streamOX · importador inteligente de películas/series + reportes de errores */
(()=>{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const nkey=s=>plain(s).replace(/&/g,' y ').replace(/[^a-z0-9]+/g,' ').trim();
const uniq=a=>[...new Set(a)];

/* =====================================================================
   REPORTES
   ===================================================================== */
const REASONS=[
  ['cover','Error en la portada / póster'],
  ['links','Error en los enlaces (no carga o no funciona)'],
  ['audio','Sin audio o audio desincronizado'],
  ['lang','Idioma o audio equivocado'],
  ['subs','Subtítulos incorrectos o no hay'],
  ['quality','Mala calidad, se corta o se traba'],
  ['wrong','No es la película / capítulo correcto'],
  ['missing','Faltan capítulos o temporadas'],
  ['info','Información incorrecta (sinopsis, año, reparto)'],
  ['other','Otro problema']
];
const REASON_LABEL=Object.fromEntries(REASONS);
const reasonsFor=k=>k==='c'?REASONS.filter(r=>['links','audio','quality','other'].includes(r[0])).map(r=>r[0]==='links'?['links','La señal no funciona o está caída']:r)
  :k==='s'?REASONS:REASONS.filter(r=>r[0]!=='missing');

window.stxReport=function(ctx){
  if(typeof S==='undefined'||!S.u)return toast('Inicia sesión para enviar un reporte');
  closeReport();
  const list=reasonsFor(ctx.kind);
  const ov=document.createElement('div');ov.className='rp-back';ov.id='rp-back';
  ov.innerHTML=`<section class="rp-card" role="dialog" aria-modal="true" aria-label="Reportar un problema">
    <header><div><small>REPORTAR UN PROBLEMA</small><h3>${esc(ctx.title||'Contenido')}</h3></div><button class="rp-x f" id="rp-x" aria-label="Cerrar">✕</button></header>
    <p class="mut">Marca todo lo que corresponda. Si quieres, cuéntanos más abajo.</p>
    <div class="rp-grid">${list.map(([k,l])=>`<label class="rp-opt f"><input type="checkbox" value="${k}" ><span>${esc(l)}</span></label>`).join('')}</div>
    <textarea id="rp-note" rows="3" maxlength="1000" placeholder="Detalles (opcional): ¿en qué minuto pasa?, ¿qué opción de reproducción usabas?…"></textarea>
    ${ctx.optionUrl?`<p class="mut rp-ctx">Se adjuntará la opción que estabas viendo: <b>${esc(ctx.optionLabel||'Opción')}</b></p>`:''}
    <div class="pr"><button class="btn f" id="rp-send" disabled>Enviar reporte</button><button class="btn g f" id="rp-cancel">Cancelar</button></div>
  </section>`;
  document.body.append(ov);
  const send=$('#rp-send'),boxes=[...ov.querySelectorAll('input[type=checkbox]')],note=$('#rp-note');
  const upd=()=>{send.disabled=!boxes.some(b=>b.checked)&&!note.value.trim()};
  boxes.forEach(b=>b.onchange=upd);note.oninput=upd;
  $('#rp-x').onclick=$('#rp-cancel').onclick=closeReport;
  ov.addEventListener('mousedown',e=>{if(e.target===ov)closeReport()});
  send.onclick=async()=>{
    send.disabled=true;send.textContent='Enviando…';
    const reasons=boxes.filter(b=>b.checked).map(b=>b.value);
    const row={user_id:S.u.id,user_name:S.p?.name||null,user_email:S.u.email||S.p?.email||null,kind:ctx.kind,item_id:ctx.id||null,episode_id:ctx.episodeId||null,title:ctx.title||null,reasons,comment:note.value.trim()||null,option_label:ctx.optionLabel||null,option_url:ctx.optionUrl||null};
    const{error}=await sb.from('reports').insert(row);
    if(error){send.disabled=false;send.textContent='Enviar reporte';return toast(/relation|does not exist|schema cache/i.test(error.message)?'Falta ejecutar la migración 20261127 en Supabase':'No se pudo enviar: '+error.message)}
    closeReport();toast('¡Gracias! Recibimos tu reporte y lo revisaremos.');
  };
  setTimeout(()=>ov.querySelector('input')?.focus(),50);
};
function closeReport(){$('#rp-back')?.remove()}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#rp-back')){e.stopPropagation();closeReport()}},true);

/* ---------- Admin > Reportes ---------- */
window.stxReports=async function(filter){
  filter=filter||window.__rpFilter||'open';window.__rpFilter=filter;
  const host=$('#ad');if(!host)return;
  host.innerHTML='<div class="panel"><p class="mut">Cargando reportes…</p></div>';
  let q=sb.from('reports').select('*').order('created_at',{ascending:false}).limit(300);
  if(filter!=='all')q=q.eq('status',filter);
  const{data,error}=await q;
  if(error)return host.innerHTML=`<div class="panel"><h3>Reportes</h3><p class="mut">${/relation|does not exist|schema cache/i.test(error.message)?'Falta ejecutar la migración <b>supabase/migrations/20261127_stremox_reports_import.sql</b> en Supabase.':esc(error.message)}</p></div>`;
  const rows=data||[];
  const pill=(k,l)=>`<button class="filter-pill ${filter===k?'active':''}" onclick="stxReports('${k}')">${l}</button>`;
  host.innerHTML=`<div class="panel"><div class="admin-toolbar"><div><h3>Reportes de usuarios</h3><p class="mut">Errores informados desde las fichas y el reproductor.</p></div><div class="rp-filters">${pill('open','Pendientes')}${pill('resolved','Resueltos')}${pill('all','Todos')}</div></div>
  <div class="rp-list">${rows.map(r=>`<article class="rp-row ${r.status==='resolved'?'done':''}">
    <div class="rp-top"><b>${esc(r.title||'Sin título')}</b><span class="tag ${r.status==='resolved'?'gr':'bad'}">${r.status==='resolved'?'Resuelto':'Pendiente'}</span><span class="tag">${r.kind==='m'?'Película':r.kind==='s'?'Serie':'Canal'}</span></div>
    <div class="rp-chips">${(r.reasons||[]).map(k=>`<span class="chip">${esc(REASON_LABEL[k]||k)}</span>`).join('')}</div>
    ${r.comment?`<p class="rp-comment">“${esc(r.comment)}”</p>`:''}
    <small class="mut">${esc(r.user_name||r.user_email||'Usuario')} · ${new Date(r.created_at).toLocaleString()}${r.option_label?` · ${esc(r.option_label)}`:''}</small>
    ${r.option_url?`<small class="mut rp-url">${esc(r.option_url)}</small>`:''}
    <div class="pr">${r.kind!=='c'&&r.item_id?`<button class="btn g s" onclick="stxReportEdit('${r.kind}',${r.item_id})">Editar ficha</button>`:''}${r.option_url?`<button class="btn g s" onclick="navigator.clipboard?.writeText(${esc(JSON.stringify(r.option_url))}).then(()=>toast('Enlace copiado'))">Copiar enlace</button>`:''}<button class="btn ${r.status==='resolved'?'g':'f'} s" onclick="stxReportToggle(${r.id},'${r.status==='resolved'?'open':'resolved'}')">${r.status==='resolved'?'Reabrir':'Marcar resuelto'}</button><button class="btn r s" onclick="stxReportDel(${r.id})">Eliminar</button></div>
  </article>`).join('')||'<p class="mut">No hay reportes en esta lista. 🎉</p>'}</div></div>`;
};
window.stxReportEdit=(k,id)=>{S.tab=k==='m'?'peli':'serie';admin();media(k==='m'?'movies':'series',id)};
window.stxReportToggle=async(id,status)=>{const{error}=await sb.from('reports').update({status,resolved_at:status==='resolved'?new Date().toISOString():null}).eq('id',id);if(error)return toast(error.message);stxReports()};
window.stxReportDel=async id=>{if(!confirm('¿Eliminar este reporte?'))return;const{error}=await sb.from('reports').delete().eq('id',id);if(error)return toast(error.message);stxReports()};

/* =====================================================================
   IMPORTADOR
   ===================================================================== */
const URL_RE=/(?:https?:\/\/|magnet:\?)[^\s"'<>]+/gi;
const cleanUrl=u=>String(u||'').trim().replace(/[),;]+$/,'');
const nameFromUrl=u=>{try{if(/^magnet:/i.test(u)){const m=u.match(/[?&]dn=([^&]+)/);return m?decodeURIComponent(m[1].replace(/\+/g,' ')):''}
  return decodeURIComponent(new URL(u).pathname.split('/').filter(Boolean).pop()||'')}catch{return ''}};
const cleanName=s=>String(s||'').replace(/\.(mp4|mkv|webm|avi|mov|m4v|m3u8|torrent)$/i,'').replace(/[._]+/g,' ').replace(/\s+/g,' ').trim();
function splitYear(t,fixed){let y=fixed?+fixed:null;
  t=String(t||'').replace(/[\(\[]\s*((?:19|20)\d{2})\s*[\)\]]/,(m,a)=>{if(!y)y=+a;return ' '});
  return{title:t.replace(/\s+/g,' ').replace(/[\s\-–:|]+$/,'').trim(),year:y||null}}
const SEP='[\\s._\\-–:|]*';
const EP_RES=[
  /^(.*?)[\s._\-–]*\b[Ss](?:eason|erie)?\s*(\d{1,2})[\s._\-]*[Ee](?:pisode|p)?\s*(\d{1,3})\b[\s._\-–:]*(.*)$/,
  /^(.*?)[\s._\-–]*\b[Tt](\d{1,2})[\s._\-]*[Ee](?:p)?\s*(\d{1,3})\b[\s._\-–:]*(.*)$/,
  /^(.*?)[\s._\-–]*\b(\d{1,2})\s?[xX]\s?(\d{1,3})\b[\s._\-–:]*(.*)$/,
  /^(.*?)[\s._\-–]*(?:temporada|temp\.?|season|t)\s*(\d{1,2})[\s,._\-–|:]*(?:cap[ií]tulo|cap\.?|episodio|epis\.?|ep\.?|episode|e)\s*(\d{1,3})\b[\s._\-–:]*(.*)$/i
];
/* sin temporada (temporada 1): "Serie - Capítulo 5", "Serie Cap 5", "Serie E5", "Serie Episodio 5" */
const EP_ONLY=/^(.*?)[\s._\-–|:]+(?:cap[ií]tulo|cap\.?|episodio|epis\.?|ep\.?|episode|e)\s*(\d{1,3})\b[\s._\-–:]*(.*)$/i;
const EP_TRAIL=/^(.*[^\d\s].*?)[\s._\-–|:]+(\d{1,3})$/;
function matchEp(name,loose){for(const re of EP_RES){const m=name.match(re);if(m&&m[1].trim())return{series:m[1].trim(),season:+m[2],number:+m[3],epTitle:(m[4]||'').trim()}}
  let m=name.match(EP_ONLY);if(m&&m[1].trim()){let sn=1,ser=m[1].trim();const t=ser.match(/^(.*?)[\s._\-–|:]*(?:temporada|temp\.?|season)\s*(\d{1,2})$/i);if(t&&t[1].trim()){ser=t[1].trim();sn=+t[2]}return{series:ser,season:sn,number:+m[2],epTitle:(m[3]||'').trim(),noSeason:!t}}
  if(loose){m=name.match(EP_TRAIL);if(m)return{series:m[1].trim(),season:1,number:+m[2],epTitle:'',noSeason:true}}
  return null}

/* ---- lectores de formato ---- */
function parseExtinf(line){
  const attrs={};line.replace(/([\w-]+)="([^"]*)"/g,(m,k,v)=>{attrs[k.toLowerCase()]=v;return m});
  let q=false,ci=-1;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"')q=!q;else if(c===','&&!q){ci=i;break}}
  const rest=ci>=0?line.slice(ci+1):'';
  const first=rest.search(URL_RE);
  const title=(first>=0?rest.slice(0,first):rest).replace(/\s*#\s*$/,'').trim();
  return{title,urls:rest.match(URL_RE)||[],group:attrs['group-title']||'',tvgid:attrs['tvg-id']||'',logo:attrs['tvg-logo']||''}}
function parseM3U(text){
  const out=[];let cur=null;const push=()=>{if(cur&&cur.urls.length)out.push(cur);cur=null};
  for(let line of text.replace(/^\uFEFF/,'').replace(/\s*(?=#EXTINF)/g,'\n').split(/\r?\n/)){line=line.trim();if(!line)continue;
    if(/^#EXTINF/i.test(line)){push();cur=parseExtinf(line);cur.inline=cur.urls.length>0;continue}
    if(/^#EXT/i.test(line))continue;
    const urls=line.match(URL_RE)||[];if(!urls.length)continue;
    const comment=line[0]==='#';
    if(cur&&(comment||(!cur.inline&&!cur.bare))){cur.urls.push(...urls);if(!comment)cur.bare=true}
    else{push();out.push({title:'',urls,group:'',logo:''})}}
  push();return out}
function parseCSV(text){
  const rows=[];let row=[],f='',q=false;const t=text.replace(/^\uFEFF/,'');
  const delim=(t.split(/\r?\n/)[0].match(/;/g)||[]).length>(t.split(/\r?\n/)[0].match(/,/g)||[]).length?';':',';
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;else if(c===delim){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x.trim()))rows.push(row);row=[]}else f+=c}
  row.push(f);if(row.some(x=>x.trim()))rows.push(row);
  if(rows.length<2)return[];const keys=rows[0].map(k=>plain(k).trim());
  return rows.slice(1).map(r=>Object.fromEntries(keys.map((k,i)=>[k,(r[i]||'').trim()])))}
const pick=(o,names)=>{for(const n of names){const v=o[n];if(v!==undefined&&v!==null&&v!=='')return v}return ''};
function objToRaw(o){
  o=Object.fromEntries(Object.entries(o).map(([k,v])=>[plain(k).trim(),v]));
  let urls=[];const u=pick(o,['links','enlaces','urls','url','link','enlace','video']);
  if(Array.isArray(u))urls=u.map(x=>typeof x==='string'?x:x?.url).filter(Boolean);
  else if(u)urls=String(u).match(URL_RE)||[];
  const sn=pick(o,['season','temporada','temp']),en=pick(o,['episode','episodio','capitulo','cap','number','numero']);
  return{title:String(pick(o,['title','titulo','name','nombre','serie','series'])||''),urls,group:String(pick(o,['type','tipo','group-title','group','grupo','categoria'])||''),
    logo:String(pick(o,['poster','logo','tvg-logo','image','imagen','icon','portada'])||''),year:pick(o,['year','ano','anio']),genre:String(pick(o,['genre','genero'])||''),
    overview:String(pick(o,['overview','sinopsis','descripcion'])||''),season:sn!==''?+sn:null,number:en!==''?+en:null,epTitle:String(pick(o,['episode title','titulo capitulo','capitulo titulo'])||'')}}
function parseAny(text){
  const t=text.trim();if(!t)return[];
  if(/^[\[{]/.test(t)){try{let j=JSON.parse(t);if(!Array.isArray(j))j=j.items||j.movies||j.peliculas||j.series||[j];return j.map(objToRaw).filter(r=>r.urls.length)}catch{}}
  const first=t.split(/\r?\n/)[0];
  if(!/#EXT/i.test(t)&&!/^https?:|^magnet:/i.test(first)&&/[,;\t]/.test(first)&&/(title|titulo|name|nombre|url|link|enlace)/i.test(plain(first))){
    const r=parseCSV(t).map(objToRaw).filter(r=>r.urls.length);if(r.length)return r}
  return parseM3U(t)}

/* ---- normalizar a elementos (película / capítulo / serie con enlaces) ---- */
const TYPE_S=/serie|series|show|novela|anime|temporada|dorama/,TYPE_M=/pelicula|movie|film|cine/;
function toItems(raw,mode){
  const movies=new Map(),series=new Map();
  const getSeries=(title,year,r)=>{const k=nkey(title);let s=series.get(k);
    if(!s){s={t:'s',title,year,poster:'',genre:'',overview:'',links:[],eps:new Map()};series.set(k,s)}
    if(!s.year&&year)s.year=year;if(!s.poster&&r.logo)s.poster=r.logo;if(!s.genre&&r.genre)s.genre=r.genre;if(!s.overview&&r.overview)s.overview=r.overview;return s};
  for(const r of raw){
    const links=uniq((r.urls||[]).map(cleanUrl).filter(Boolean));if(!links.length)continue;
    let name=String(r.title||'').trim()||cleanName(nameFromUrl(links[0]));if(!name)continue;
    const g=plain(r.group+' '+(r.tvgid||''));const gm=String(r.group||'').match(/(?:temporada|season|temp\.?)\s*(\d{1,2})/i),seasonHint=gm?+gm[1]:null;
    let type=mode==='m'?'m':mode==='s'?'s':TYPE_S.test(g)?'s':TYPE_M.test(g)?'m':'auto';
    let ep=null;
    if(r.season!=null&&r.number!=null&&!isNaN(r.season)&&!isNaN(r.number)&&type!=='m')ep={series:name,season:r.season,number:r.number,epTitle:r.epTitle||''};
    else if(type!=='m'){ep=matchEp(name,type==='s');if(!ep&&type==='s'){const fe=matchEp(cleanName(nameFromUrl(links[0])),false);if(fe){ep={...fe,series:name,epTitle:''}}}}
    if(ep&&ep.noSeason){const fe=matchEp(cleanName(nameFromUrl(links[0])));ep.season=seasonHint??(fe&&!fe.noSeason?fe.season:null)??1}
    if(ep)type='s';else if(type==='auto')type='m';
    const genre=r.genre||(g&&!TYPE_S.test(g)&&!TYPE_M.test(g)?String(r.group).trim():'');
    if(type==='m'){
      const{title,year}=splitYear(name,r.year);if(!title)continue;
      const k=nkey(title)+'|'+(year||'');let m=movies.get(k);
      if(!m){m={t:'m',title,year,poster:r.logo||'',genre,overview:r.overview||'',links:[]};movies.set(k,m)}
      m.links=uniq([...m.links,...links]);if(!m.poster&&r.logo)m.poster=r.logo;
    }else if(ep){
      const{title,year}=splitYear(ep.series,r.year);const s=getSeries(title,year,{...r,genre});
      const ek=ep.season+'x'+ep.number;let e=s.eps.get(ek);
      if(!e){e={season:ep.season,number:ep.number,title:ep.epTitle,links:[]};s.eps.set(ek,e)}
      if(!e.title&&ep.epTitle)e.title=ep.epTitle;e.links=uniq([...e.links,...links]);
    }else{
      const{title,year}=splitYear(name,r.year);const s=getSeries(title,year,{...r,genre});s.links=uniq([...s.links,...links]);
    }
  }
  return[...movies.values(),...series.values()]}

/* ---- base de datos ---- */
async function fetchAll(table,cols){const all=[];for(let from=0;;from+=1000){const{data,error}=await sb.from(table).select(cols).range(from,from+999);if(error)throw error;all.push(...(data||[]));if(!data||data.length<1000)break}return all}
const linksOfRow=x=>{const L=(Array.isArray(x?.links)?x.links:[]).filter(l=>l?.url).map(l=>({label:l.label||'',url:String(l.url).trim()}));
  if(x?.url&&!L.some(l=>l.url===String(x.url).trim()))L.unshift({label:'',url:String(x.url).trim()});return L};
const nextLabel=n=>`Opción ${n}`;
function appendLinks(existing,urls){const have=new Set(existing.map(l=>l.url));const add=urls.filter(u=>!have.has(u));
  const out=[...existing.map((l,i)=>({label:l.label||nextLabel(i+1),url:l.url}))];add.forEach(u=>out.push({label:nextLabel(out.length+1),url:u}));return{links:out,added:add}}
const findMatch=(rows,title,year)=>{const k=nkey(title);const c=rows.filter(r=>nkey(r.title)===k);if(!c.length)return null;
  return c.find(r=>year&&r.year&&+r.year===+year)||c.find(r=>!year||!r.year)||null};

/* ---- análisis (vista previa) ---- */
let PLAN=[];
async function analyze(){
  const text=$('#imp-text').value,mode=$('#imp-mode').value,out=$('#imp-out');
  if(!text.trim())return toast('Pega la lista o carga un archivo');
  out.innerHTML='<p class="mut">Analizando…</p>';
  let items;try{items=toItems(parseAny(text),mode)}catch(e){return out.innerHTML=`<p class="mut">No se pudo leer el contenido: ${esc(e.message)}</p>`}
  if(!items.length)return out.innerHTML='<p class="mut">No encontré enlaces de video. Revisa el formato.</p>';
  let mv,sr;try{[mv,sr]=await Promise.all([fetchAll('movies','id,title,year,url,links,poster'),fetchAll('series','id,title,year,links,poster')])}
  catch(e){return out.innerHTML=`<p class="mut">No se pudo consultar el catálogo: ${esc(e.message)}</p>`}
  PLAN=[];
  const exSeries=new Map();
  for(const it of items){
    if(it.t==='m'){
      const ex=findMatch(mv,it.title,it.year);
      if(!ex)PLAN.push({...it,ex:null,add:it.links,status:'new'});
      else{const have=new Set(linksOfRow(ex).map(l=>l.url));const add=it.links.filter(u=>!have.has(u));PLAN.push({...it,ex,add,status:add.length?'update':'same'})}
    }else{
      const ex=findMatch(sr,it.title,it.year);const eps=[...it.eps.values()].sort((a,b)=>a.season-b.season||a.number-b.number);
      let exEps=[];if(ex){const{data}=await sb.from('episodes').select('id,season,number,url,links').eq('series_id',ex.id);exEps=data||[]}
      let nNew=0,nUpd=0,nSame=0;
      const planEps=eps.map(e=>{const x=exEps.find(z=>+z.season===e.season&&+z.number===e.number);
        if(!x){nNew++;return{...e,ex:null,add:e.links}}
        const have=new Set(linksOfRow(x).map(l=>l.url));const add=e.links.filter(u=>!have.has(u));add.length?nUpd++:nSame++;return{...e,ex:x,add}});
      let sAdd=it.links;if(ex){const have=new Set(linksOfRow(ex).map(l=>l.url));sAdd=it.links.filter(u=>!have.has(u))}
      const changes=nNew+nUpd+sAdd.length;
      PLAN.push({...it,ex,planEps,sAdd,nNew,nUpd,nSame,status:!ex?'new':changes?'update':'same'});
    }
  }
  PLAN.forEach(p=>p.sel=p.status!=='same');
  draw();
}
const STAT={new:['Nuevo','gr'],update:['Ya existe · se agregan enlaces',''],same:['Ya existe · sin enlaces nuevos','mut']};
function descr(p){
  if(p.t==='m')return p.status==='new'?`${p.links.length} enlace${p.links.length===1?'':'s'}`:p.status==='update'?`+${p.add.length} enlace${p.add.length===1?'':'s'} nuevo${p.add.length===1?'':'s'} (se conservan los anteriores)`:'Todos los enlaces ya estaban';
  const parts=[];if(p.nNew)parts.push(`${p.nNew} capítulo${p.nNew===1?'':'s'} nuevo${p.nNew===1?'':'s'}`);if(p.nUpd)parts.push(`${p.nUpd} con enlaces nuevos`);if(p.nSame)parts.push(`${p.nSame} sin cambios`);if(p.sAdd?.length)parts.push(`+${p.sAdd.length} enlace${p.sAdd.length===1?'':'s'} de la serie`);
  if(!p.eps.size&&!p.links.length&&!p.nNew&&!p.nUpd)return 'Sin capítulos';if(!p.nNew&&!p.nUpd&&!p.nSame&&p.links.length)return `⚠ No detecté temporada/capítulo: solo se crea la serie con ${p.links.length} enlace${p.links.length===1?'':'s'}. Nombra los capítulos como “Serie S01E03”, “Serie 1x03” o “Serie Capítulo 3”`;return parts.join(' · ')||'Sin cambios'}
function draw(){
  const out=$('#imp-out');if(!out)return;
  const nSel=PLAN.filter(p=>p.sel).length;
  out.innerHTML=`<div class="imp-sum"><b>${PLAN.length} título${PLAN.length===1?'':'s'} detectado${PLAN.length===1?'':'s'}</b><span class="mut">${PLAN.filter(p=>p.status==='new').length} nuevos · ${PLAN.filter(p=>p.status==='update').length} con enlaces nuevos · ${PLAN.filter(p=>p.status==='same').length} sin cambios</span>
    <span class="imp-sp"></span><button class="btn g s" id="imp-all">Marcar todo</button><button class="btn g s" id="imp-none">Quitar todo</button></div>
  <div class="imp-table">${PLAN.map((p,i)=>`<label class="imp-row ${p.status==='same'?'dim':''}"><input type="checkbox" data-i="${i}" ${p.sel?'checked':''}>
    <span class="imp-thumb">${p.poster?`<img src="${esc(p.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:(p.t==='m'?'🎬':'📺')}</span>
    <span class="imp-main"><b>${esc(p.title)}${p.year?` <em>(${p.year})</em>`:''}</b><small>${p.t==='m'?'Película':'Serie'} · ${esc(descr(p))}</small></span>
    <span class="tag ${STAT[p.status][1]}">${STAT[p.status][0]}</span></label>`).join('')}</div>
  <div class="pr"><button class="btn f" id="imp-run" ${nSel?'':'disabled'}>Importar ${nSel} seleccionado${nSel===1?'':'s'}</button></div><div id="imp-prog"></div>`;
  out.querySelectorAll('.imp-row input').forEach(c=>c.onchange=()=>{PLAN[+c.dataset.i].sel=c.checked;const n=PLAN.filter(p=>p.sel).length;const b=$('#imp-run');b.disabled=!n;b.textContent=`Importar ${n} seleccionado${n===1?'':'s'}`});
  $('#imp-all').onclick=()=>{PLAN.forEach(p=>p.sel=true);draw()};$('#imp-none').onclick=()=>{PLAN.forEach(p=>p.sel=false);draw()};
  $('#imp-run').onclick=run}

/* ---- TMDB (solo para títulos nuevos) ---- */
async function enrich(it){
  try{const kind=it.t==='m'?'movie':'tv';
    const d=await tm(`search/${kind}?query=${encodeURIComponent(it.title)}${it.year?(kind==='movie'?'&year=':'&first_air_date_year=')+it.year:''}&include_adult=false`);
    const r=(d.results||[])[0];if(!r)return{};
    const[det,cr]=await Promise.all([tm(`${kind}/${r.id}?append_to_response=videos`),tm(`${kind}/${r.id}/credits`)]);
    const cast=(cr.cast||[]).slice(0,20),tr=(det.videos?.results||[]).find(x=>x.site==='YouTube'&&x.type==='Trailer');
    return{tmdb_id:r.id,overview:det.overview||'',genre:(det.genres||[]).map(g=>g.name).join(', '),year:+((det.release_date||det.first_air_date||'').slice(0,4))||null,
      poster:det.poster_path?'https://image.tmdb.org/t/p/w500'+det.poster_path:'',backdrop:det.backdrop_path?'https://image.tmdb.org/t/p/w1280'+det.backdrop_path:null,
      director:[...(cr.crew||[]).filter(x=>x.job==='Director').map(x=>x.name),...(det.created_by||[]).map(x=>x.name)].filter((x,i,a)=>a.indexOf(x)===i).slice(0,4).join(', ')||null,
      trailer:tr?`https://www.youtube.com/watch?v=${tr.key}`:null,actors:cast.map(x=>x.name),tmdb_cast:cast.map(x=>({name:x.name,character:x.character,profile_path:x.profile_path}))}
  }catch{return{}}}
async function pool(arr,n,fn){let i=0;await Promise.all(Array.from({length:Math.min(n,arr.length)},async()=>{while(i<arr.length){const k=i++;await fn(arr[k],k)}}))}

/* ---- importar ---- */
async function run(){
  const sel=PLAN.filter(p=>p.sel);if(!sel.length)return;
  const useTmdb=$('#imp-tmdb').checked,prog=$('#imp-prog'),btn=$('#imp-run');btn.disabled=true;
  const R={nuevas:0,actualizadas:0,eps:0,epsUpd:0,errores:[]};let done=0;
  const tick=t=>{prog.innerHTML=`<div class="imp-bar"><i style="width:${Math.round(done/sel.length*100)}%"></i></div><p class="mut">${esc(t)} (${done}/${sel.length})</p>`};
  tick('Preparando');
  /* fichas de TMDB para lo nuevo */
  if(useTmdb){const nuevos=sel.filter(p=>p.status==='new');let k=0;await pool(nuevos,4,async p=>{tick(`Buscando fichas en TMDB: ${++k}/${nuevos.length} · ${p.title}`);p.meta=await enrich(p)})}
  const fail=(p,e)=>R.errores.push(`${p.title}: ${e?.message||e}`);
  for(const p of sel){
    try{
      if(p.t==='m'){
        if(p.status==='new'){
          const m=p.meta||{};
          const links=p.links.map((u,i)=>({label:nextLabel(i+1),url:u}));
          const o={title:p.title,year:p.year||m.year||null,genre:p.genre||m.genre||'',poster:p.poster||m.poster||'',backdrop:m.backdrop||null,overview:p.overview||m.overview||'',url:links[0].url,links,actors:m.actors||[],director:m.director||null,trailer:m.trailer||null,tmdb_id:m.tmdb_id||null,tmdb_cast:m.tmdb_cast||[]};
          const{error}=await sb.from('movies').insert(o);if(error)throw error;R.nuevas++;
        }else{
          const{links,added}=appendLinks(linksOfRow(p.ex),p.add);
          const upd={links};if(!p.ex.url)upd.url=links[0].url;if(!p.ex.poster&&p.poster)upd.poster=p.poster;
          const{error}=await sb.from('movies').update(upd).eq('id',p.ex.id);if(error)throw error;R.actualizadas++}
      }else{
        let sid=p.ex?.id;
        if(!p.ex){
          const m=p.meta||{};
          const sl=p.links.map((u,i)=>({label:nextLabel(i+1),url:u}));
          const o={title:p.title,year:p.year||m.year||null,genre:p.genre||m.genre||'',poster:p.poster||m.poster||'',backdrop:m.backdrop||null,overview:p.overview||m.overview||'',links:sl,actors:m.actors||[],director:m.director||null,trailer:m.trailer||null,tmdb_id:m.tmdb_id||null,tmdb_cast:m.tmdb_cast||[]};
          const{data,error}=await sb.from('series').insert(o).select('id').single();if(error)throw error;sid=data.id;R.nuevas++;
        }else if(p.sAdd?.length){
          const{links}=appendLinks(linksOfRow(p.ex),p.sAdd);const{error}=await sb.from('series').update({links}).eq('id',p.ex.id);if(error)throw error;R.actualizadas++}
        /* capítulos nuevos (en lote) */
        const nuevos=p.planEps.filter(e=>!e.ex).map(e=>({series_id:sid,season:e.season,number:e.number,title:e.title||`Capítulo ${e.number}`,url:e.links[0],links:e.links.map((u,i)=>({label:nextLabel(i+1),url:u}))}));
        for(let i=0;i<nuevos.length;i+=100){
          const chunk=nuevos.slice(i,i+100);let{error}=await sb.from('episodes').insert(chunk);
          if(error&&/links/i.test(error.message)){R.sinLinks=true;({error}=await sb.from('episodes').insert(chunk.map(({links,...r})=>r)))}
          if(error)throw error;R.eps+=chunk.length}
        /* capítulos existentes: se agregan enlaces sin borrar los anteriores */
        for(const e of p.planEps.filter(e=>e.ex&&e.add.length)){
          if(R.sinLinks){R.errores.push(`${p.title} T${e.season}E${e.number}: falta ejecutar la migración para guardar varios enlaces por capítulo`);continue}
          const{links}=appendLinks(linksOfRow(e.ex),e.add);const upd={links};if(!e.ex.url)upd.url=links[0].url;
          const{error}=await sb.from('episodes').update(upd).eq('id',e.ex.id);
          if(error){R.errores.push(`${p.title} T${e.season}E${e.number}: ${/links/i.test(error.message)?'falta ejecutar la migración 20261127':error.message}`);R.sinLinks=true;continue}
          R.epsUpd++}
      }
    }catch(e){fail(p,e)}
    done++;tick(`Importando · ${p.title}`);
  }
  try{await reload()}catch{}
  prog.innerHTML=`<div class="imp-done"><h4>✔ Importación terminada</h4><p>${R.nuevas} nuevo${R.nuevas===1?'':'s'} · ${R.actualizadas} actualizado${R.actualizadas===1?'':'s'} con enlaces nuevos${R.eps||R.epsUpd?` · ${R.eps} capítulos nuevos · ${R.epsUpd} capítulos con enlaces nuevos`:''}</p>
    ${R.sinLinks?'<p class="mut">Para guardar varios enlaces por capítulo ejecuta <b>20261127_stremox_reports_import.sql</b> en Supabase.</p>':''}
    ${R.errores.length?`<details open><summary>${R.errores.length} con error</summary><ul>${R.errores.slice(0,40).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}</div>`;
  toast(R.errores.length?`Importado con ${R.errores.length} error(es)`:'Importación completada');
  PLAN.forEach(p=>p.sel=false);
}

window.stxImport=function(){
  const host=$('#ad');if(!host)return;
  host.innerHTML=`<div class="panel imp"><div class="panel-heading"><div><span class="section-kicker">IMPORTACIÓN MASIVA</span><h3>Importar películas y series</h3>
    <p class="mut">Pega tu lista o arrastra archivos <b>.m3u · .m3u8 · .txt · .csv · .json</b>. Entiende el formato <code>#EXTINF…,Título (2021) https://enlace.mp4 #https://enlace-extra.mp4</code> (enlace en la misma línea o en la siguiente, y alternativas con #), o una lista de enlaces sueltos. Si un título ya existe <b>no se duplica</b>: solo se suman los enlaces nuevos y se conservan los anteriores. Para series usa nombres como <i>Serie S01E03</i> o <i>Serie 1x03</i>.</p></div></div>
    <textarea id="imp-text" rows="9" spellcheck="false" placeholder='#EXTINF:-1 tvg-logo="https://…/poster.jpg" group-title="Película",Cruella (2021) https://servidor/Cruella.mp4 #https://otro/Cruella.mkv'></textarea>
    <div class="imp-drop" id="imp-drop"><span>Arrastra archivos aquí</span><label class="btn g s f">Elegir archivos<input type="file" id="imp-file" multiple hidden accept=".m3u,.m3u8,.txt,.csv,.json,text/plain,application/json"></label><span class="mut" id="imp-fileinfo"></span></div>
    <div class="imp-opts"><label>Tipo de contenido<select id="imp-mode"><option value="auto">Detectar automáticamente</option><option value="m">Todo son películas</option><option value="s">Todo son series</option></select></label>
      <label class="chk"><input type="checkbox" id="imp-tmdb" checked><span>Completar fichas nuevas con TMDB (sinopsis, reparto, género, tráiler)</span></label></div>
    <div class="pr"><button class="btn f" id="imp-go">Analizar lista</button><button class="btn g" id="imp-clear">Limpiar</button></div>
    <div id="imp-out"></div></div>`;
  const ta=$('#imp-text');
  $('#imp-go').onclick=analyze;
  $('#imp-clear').onclick=()=>{ta.value='';$('#imp-out').innerHTML='';$('#imp-fileinfo').textContent='';PLAN=[]};
  const load=async files=>{const names=[];for(const f of files){try{const t=await f.text();ta.value=(ta.value.trim()?ta.value.trim()+'\n':'')+t;names.push(f.name)}catch{toast('No se pudo leer '+f.name)}}
    if(names.length){$('#imp-fileinfo').textContent=`Cargado: ${names.join(', ')}`;analyze()}};
  $('#imp-file').onchange=e=>{load([...e.target.files]);e.target.value=''};
  const dz=$('#imp-drop');
  ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('over')}));
  ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('over')}));
  dz.addEventListener('drop',e=>load([...(e.dataTransfer?.files||[])]));
  ta.addEventListener('paste',()=>{setTimeout(()=>{if(ta.value.trim().length>20)analyze()},50)});
};
})();
