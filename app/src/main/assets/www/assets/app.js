/* ====== CONFIGURA AQUÍ ====== */
const SB_URL="https://kfyqubbrlsafmwwfntcv.supabase.co";
const SB_KEY="sb_publishable_zgQuhds_hLP8fwpGepYdFw_o9EnrEYH";   // usa SOLO la anon key, nunca la service_role
const TMDB_KEY="257c1b67b1e955f603c911c8f92bb9df";
/* ============================ */
const sb=supabase.createClient(SB_URL,SB_KEY);
const $=s=>document.querySelector(s),R=$("#root");
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const S={u:null,p:null,view:"home",tab:"dash"};
const toast=t=>{const e=$("#toast");e.textContent=t;e.style.display="block";setTimeout(()=>e.style.display="none",2600)};
const val=id=>$("#"+id)?.value.trim()||"";
const hasAccess=p=>p.role==="admin"||p.lifetime||(p.premium_until&&new Date(p.premium_until)>new Date());

/* ---------- Auth ---------- */
async function boot(){
  const{data:{session}}=await sb.auth.getSession();S.u=session?.user;
  if(!S.u){S.p={role:"guest"};return app()}
  let{data}=await sb.from("profiles").select("*").eq("id",S.u.id).maybeSingle();
  if(!data){await sb.rpc("ensure_profile");data=(await sb.from("profiles").select("*").eq("id",S.u.id).maybeSingle()).data}
  S.p=data;
  if(!S.p)return login("No se pudo cargar tu perfil");
  if(S.p.banned)return box(`<h3>Cuenta suspendida</h3><p class="mut">Contacta al administrador.</p><button class="btn g f" onclick="out()">Salir</button>`);
  hasAccess(S.p)?app():paywall();
}
function box(h){R.innerHTML=`<div class="box"><div class="form"><div class="logo" style="padding:0">stream<span style="color:#eaf2ff">OX</span></div>${h}</div></div>`}
function login(m=""){let reg=false;
  const draw=()=>{box(`<input id="em" type="email" placeholder="Correo" class="f"><input id="pw" type="password" placeholder="Contraseña (mín. 6)" class="f"><div class="err" id="er">${E(m)}</div><button class="btn f" id="ok">${reg?"Crear cuenta":"Iniciar sesión"}</button><button class="mut f" id="sw">${reg?"Ya tengo cuenta":"No tengo cuenta · Registrarme"}</button>`);
    $("#sw").onclick=()=>{reg=!reg;m="";draw()};
    $("#ok").onclick=async()=>{const e=val("em"),p=$("#pw").value;
      const r=reg?await sb.auth.signUp({email:e,password:p}):await sb.auth.signInWithPassword({email:e,password:p});
      if(r.error)return $("#er").textContent=r.error.message;
      if(reg&&!r.data.session){m="Revisa tu correo para confirmar la cuenta.";reg=false;return draw()}
      boot()}};draw()}
async function out(){try{Object.keys(localStorage).filter(k=>(k.startsWith("flexcat")||k.startsWith("stxcat"))).forEach(k=>localStorage.removeItem(k))}catch{}await sb.auth.signOut();location.reload()}
function paywall(){
  box(`<h3>Activa tu acceso</h3><p class="mut">Elige un plan o canjea un código de regalo.</p>
  <button class="btn f" onclick="openPlans()">💳 Pagar suscripción</button>
  <div class="mut" style="text-align:center">— o —</div>
  <input id="cd" class="f" placeholder="Código de regalo (XXXX-XXXX-XXXX)"><div class="err" id="er"></div>
  <button class="btn w f" id="rd">Canjear código</button><button class="mut f" onclick="out()">Cerrar sesión</button>`);
  $("#rd").onclick=async()=>{const{data,error}=await sb.rpc("redeem_code",{c:val("cd")});
    if(error||data!=="ok")return $("#er").textContent="Código inválido o ya usado";boot()}}

/* ---------- App ---------- */
const C={};
async function app(){
  if(S.u){setInterval(()=>sb.rpc("heartbeat"),60000);sb.rpc("heartbeat")}
  /* Carga rápida: solo las columnas necesarias (sin las reseñas pesadas) y, si hay copia guardada, se muestra al instante mientras se actualiza en segundo plano. */
  const COLS="id,title,year,genre,poster,backdrop,overview,url,links,actors,director,trailer,tmdb_id,tmdb_cast,is_featured";
  const lite=async t=>{let r=await sb.from(t).select(t==="series"?COLS.replace("url,",""):COLS).order("id",{ascending:false});if(r.error)r=await sb.from(t).select("*").order("id",{ascending:false});return r};
  const pull=()=>Promise.all([lite("movies"),lite("series"),sb.from("channels").select("*").order("num",{nullsFirst:false}).order("name").limit(1000)]);
  const hash=str=>{let h=5381;for(let i=0;i<str.length;i++)h=(h*33^str.charCodeAt(i))>>>0;return h+":"+str.length};
  let m,s,c;
  if(!S.u)[m,s,c]=await window.guestData();
  else{
    const ck="stxcat3_"+S.u.id;let hit=null;try{hit=JSON.parse(localStorage.getItem(ck)||"null")}catch{}
    const keep=(a,b,d)=>{const sig=hash(JSON.stringify([a,b,d]));try{localStorage.setItem(ck,JSON.stringify({sig,m:a,s:b,c:d}))}catch{try{localStorage.removeItem(ck)}catch{}}return sig};
    if(hit&&Array.isArray(hit.m)){
      m={data:hit.m};s={data:hit.s};c={data:hit.c};
      pull().then(([a,b,d])=>{if(a.error||b.error)return;const na=a.data||[],nb=b.data||[],nd=d.data||[];const sig=keep(na,nb,nd);if(sig===hit.sig)return;
        C.m=na;C.s=nb;C.c=nd;window.normRows?.();
        if(["home","movies","series","tv"].includes(S.view)&&!document.activeElement?.matches?.("input,textarea,select")&&!document.getElementById("pl")?.classList.contains("show"))go(S.view)}).catch(()=>{});
    }else{
      [m,s,c]=await pull();if(!m.error&&!s.error)keep(m.data||[],s.data||[],c.data||[]);
    }
  }
  C.m=m.data||[];C.s=s.data||[];C.c=c.data||[];
  const adm=S.p?.role==="admin";
  R.innerHTML=`<div class="app"><nav><div class="logo">stream<span style="color:#eaf2ff">OX</span></div>
  ${[["home","⌂ Inicio"],["movies","▶ Películas"],["series","☰ Series"],["tv","◉ TV"]].map(([k,l])=>`<button class="f" data-v="${k}">${l}</button>`).join("")}
  ${adm?'<button class="f" data-v="admin">⚙ Admin</button>':""}<button class="f" onclick="out()">⎋ Salir</button></nav>
  <main><input id="q" class="f" placeholder="Buscar…" style="max-width:420px;margin-bottom:20px;border-radius:999px"><div id="view"></div></main></div>`;
  document.querySelectorAll("nav [data-v]").forEach(b=>b.onclick=()=>go(b.dataset.v));
  $("#q").oninput=e=>go("search",e.target.value);go("home")}
const poster=(t,k,id)=>`<button class="card f" onclick="${k==="m"?`movieDetail(${id})`:`ser(${id})`}"><div class="poster${t.poster?" lz":""}" ${t.poster?`data-bg="${E(String(t.poster).replace("/t/p/w500/","/t/p/w342/"))}"`:""}>${t.poster?"":E(t.title)}</div><div class="meta">${E(t.title)} · ${t.year||""}</div></button>`;
const chRow=c=>`<button class="ch f" onclick="channelDetail(${c.id})">${c.icon?`<img src="${E(c.icon)}" alt="">`:`<i>${E(c.name[0])}</i>`}<span class="t">${E(c.name)}<small>${E(c.category||"")}</small></span></button>`;
const rowH=(h,a,k)=>a.length?`<h2>${h}</h2><div class="row">${a.map(t=>poster(t,k,t.id)).join("")}</div>`:"";
function go(v,q=""){
  S.view=v;document.querySelectorAll("nav [data-v]").forEach(b=>b.classList.toggle("act",b.dataset.v===v));
  const V=$("#view");
  if(v==="home")V.innerHTML=`<div class="hero"><div class="hero-copy"><span class="eyebrow"><i></i> TU PLATAFORMA DE ENTRETENIMIENTO</span><h1>Todo lo que te gusta.<br><span>En un solo lugar.</span></h1><p>Películas, series y televisión en vivo, siempre a tu alcance.</p><div class="hero-actions"><button class="btn f" onclick="go('movies')">Explorar películas <span>→</span></button><button class="btn g f" onclick="go('tv')">Ver TV en vivo</button></div></div><div class="hero-art" aria-hidden="true"><div class="orb orb-one"></div><div class="orb orb-two"></div><div class="screen-icon">▶</div><div class="hero-caption">streamOX <small>ENTRETENIMIENTO SIN LÍMITES</small></div></div></div><div class="section-heading"><div><span class="section-kicker">DESCUBRE</span><h2>Películas</h2></div><button class="see-all f" onclick="go('movies')">Ver todas <span>→</span></button></div>${C.m.length?`<div class="row">${C.m.slice(0,15).map(t=>poster(t,"m",t.id)).join("")}</div>`:'<p class="empty-state">Todavía no hay películas disponibles.</p>'}<div class="section-heading"><div><span class="section-kicker">PARA MARATONEAR</span><h2>Series</h2></div><button class="see-all f" onclick="go('series')">Ver todas <span>→</span></button></div>${C.s.length?`<div class="row">${C.s.slice(0,15).map(t=>poster(t,"s",t.id)).join("")}</div>`:'<p class="empty-state">Todavía no hay series disponibles.</p>'}<div class="section-heading"><div><span class="section-kicker">EN DIRECTO</span><h2>TV en vivo</h2></div><button class="see-all f" onclick="go('tv')">Ver canales <span>→</span></button></div>${C.c.slice(0,5).map(chRow).join("")||'<p class="empty-state">No hay canales disponibles.</p>'}`;
  if(v==="movies")V.innerHTML=`<h2>Películas</h2><div class="grid">${C.m.map(t=>poster(t,"m",t.id)).join("")}</div>`;
  if(v==="series")V.innerHTML=`<h2>Series</h2><div class="grid">${C.s.map(t=>poster(t,"s",t.id)).join("")}</div>`;
  if(v==="tv")V.innerHTML=`<h2>TV en vivo</h2>${C.c.map(chRow).join("")}`;
  if(v==="search"){q=q.toLowerCase();V.innerHTML=`<div class="grid">${C.m.filter(t=>t.title.toLowerCase().includes(q)).map(t=>poster(t,"m",t.id)).join("")}${C.s.filter(t=>t.title.toLowerCase().includes(q)).map(t=>poster(t,"s",t.id)).join("")}</div>${C.c.filter(c=>c.name.toLowerCase().includes(q)).map(chRow).join("")}`}
  if(v==="admin")admin()}
function movieDetail(id){
 const m=C.m.find(x=>x.id==id);if(!m)return;
 $("#view").innerHTML=`<div class="detail-view"><button class="btn g s f" onclick="go('movies')">← Volver a películas</button><div class="detail-layout">
 <div class="detail-poster">${m.poster?`<img src="${E(m.poster)}" alt="Póster de ${E(m.title)}">`:`<div class="poster-fallback">${E(m.title)}</div>`}</div>
 <div class="detail-copy"><span class="section-kicker">PELÍCULA</span><h1>${E(m.title)}</h1><div class="detail-meta">${m.year||"Año no informado"}${m.genre?` · ${E(m.genre)}`:""}</div><p>${E(m.overview||"No hay una sinopsis disponible.")}</p><button class="btn f" onclick="play('m',${m.id})">▶ Ver película</button></div></div></div>`;
 window.scrollTo({top:0,behavior:"smooth"});
}
function channelDetail(id){
 const c=C.c.find(x=>x.id==id);if(!c)return;
 $("#view").innerHTML=`<div class="detail-view"><button class="btn g s f" onclick="go('tv')">← Volver a TV</button><div class="channel-detail-card">
 <div class="channel-mark">${c.icon?`<img src="${E(c.icon)}" alt="">`:`<span>${E((c.name||"T").slice(0,1))}</span>`}</div>
 <div class="detail-copy"><span class="section-kicker">TELEVISIÓN EN VIVO</span><h1>${E(c.name)}</h1><div class="detail-meta">${E(c.category||"Canal")}${c.num?` · Canal ${E(c.num)}`:""}</div><p>Ficha del canal. Pulsa para comenzar la transmisión en vivo.</p><button class="btn f" onclick="play('c',${c.id})">▶ Ver canal en vivo</button></div></div></div>`;
 window.scrollTo({top:0,behavior:"smooth"});
}
function play(k,id){const x=(k==="m"?C.m:k==="c"?C.c:C.e).find(i=>i.id==id);if(!x?.url)return toast("Sin enlace de video");
  const P=$("#pl");P.innerHTML=`<div class="player-head"><span>${E(x.title||x.name||"Reproduciendo")}</span><button class="btn g s f" onclick="stop()">✕ Cerrar</button></div><video controls autoplay playsinline></video>`;P.classList.add("show");
  const v=P.querySelector("video");
  if(/\.m3u8/i.test(x.url)&&window.Hls&&Hls.isSupported()){const h=new Hls();h.loadSource(x.url);h.attachMedia(v);v._h=h}else v.src=x.url}
function stop(){const v=$("#pl video");v?._h?.destroy();v?.pause();$("#pl").classList.remove("show");$("#pl").innerHTML=""}
async function ser(id){const s=C.s.find(x=>x.id==id);const{data}=await sb.from("episodes").select("*").eq("series_id",id).order("season").order("number");C.e=data||[];
  $("#view").innerHTML=`<button class="btn g s f" onclick="go('series')">← Volver</button><h2>${E(s.title)}</h2><p class="mut" style="margin-bottom:16px">${E(s.overview)}</p>${C.e.map(e=>`<button class="ch f" onclick="play('e',${e.id})"><span class="t">T${e.season} · E${e.number} — ${E(e.title)}</span></button>`).join("")||'<p class="mut">Sin capítulos aún.</p>'}`}

/* ---------- Admin ---------- */
const TABS=[["dash","Dashboard"],["canal","Canales"],["peli","Películas"],["serie","Series"],["caps","Capítulos"],["codes","Códigos"],["perf","Perfiles"]];
function admin(){
  $("#view").innerHTML=`<div class="tabs">${TABS.map(([k,l])=>`<button class="f ${k===S.tab?"act":""}" onclick="S.tab='${k}';admin()">${l}</button>`).join("")}</div><div id="ad"></div>`;
  ({dash,canal,peli:()=>media("movies"),serie:()=>media("series"),caps,codes,perf})[S.tab]()}
const cnt=async(t,f)=>{let q=sb.from(t).select("*",{count:"exact",head:true});if(f)q=f(q);return(await q).count??0};
async function dash(){const now=new Date().toISOString(),on=new Date(Date.now()-120000).toISOString();
  const[a,b,c,d,e,u,x]=await Promise.all([cnt("profiles",q=>q.gt("last_seen",on)),cnt("movies"),cnt("channels"),cnt("profiles",q=>q.eq("role","user").or(`lifetime.eq.true,premium_until.gt.${now}`)),cnt("gift_codes"),cnt("profiles"),cnt("series")]);
  $("#ad").innerHTML=`<div class="stats">${[["Conectados ahora",a],["Películas",b],["Series",x],["Canales",c],["Usuarios de pago",d],["Usuarios totales",u],["Códigos generados",e]].map(([l,n])=>`<div class="stat"><b>${n}</b>${l}</div>`).join("")}</div>`}
const fld=(id,l,t="text")=>`<label>${l}<input id="${id}" type="${t}"></label>`;
function canal(){$("#ad").innerHTML=`<div class="panel"><h3>Agregar canal</h3><div class="fg">${fld("cn","Nombre")}${fld("cu","Link (m3u8/mp4)")}${fld("ci","Icono (URL)")}${fld("cc","Categoría")}${fld("cx","Número","number")}</div><button class="btn f" id="sv">Guardar canal</button></div>
  <div class="panel"><h3>Canales registrados</h3><div class="tw" id="channel-list">Cargando canales…</div></div><div class="panel"><h3>Carga masiva</h3><p class="mut" style="margin-bottom:10px">Archivo .m3u / .m3u8, .csv (name,url,icon,category) o .json (lista de objetos).</p><input type="file" id="fl" accept=".m3u,.m3u8,.csv,.json" class="f"><p class="mut" id="bi" style="margin:10px 0"></p></div>`;
  let editingChannel=null;const saveButton=$("#sv");
  const refreshChannelList=async()=>{const {data,error}=await sb.from("channels").select("*").order("num",{nullsFirst:false}).order("name");
   $("#channel-list").innerHTML=error?`<p>${E(error.message)}</p>`:`<table><tr><th>Canal</th><th>Categoría</th><th>Número</th><th>Acciones</th></tr>${(data||[]).map(c=>`<tr><td>${E(c.name)}</td><td>${E(c.category||"—")}</td><td>${E(c.num||"—")}</td><td><button class="btn g s f" onclick="editChannel(${c.id})">Editar</button> <button class="btn r s f" onclick="deleteChannel(${c.id})">Borrar</button></td></tr>`).join("")}</table>`};
  window.editChannel=async id=>{const {data,error}=await sb.from("channels").select("*").eq("id",id).single();if(error)return toast(error.message);editingChannel=id;$("#cn").value=data.name||"";$("#cu").value=data.url||"";$("#ci").value=data.icon||"";$("#cc").value=data.category||"";$("#cx").value=data.num||"";saveButton.textContent="Guardar cambios";};
  window.deleteChannel=async id=>{if(!confirm("¿Eliminar este canal?"))return;const {error}=await sb.from("channels").delete().eq("id",id);if(error)return toast(error.message);toast("Canal eliminado");await reload();refreshChannelList()};
  saveButton.onclick=async()=>{const payload={name:val("cn"),url:val("cu"),icon:val("ci")||null,category:val("cc")||null,num:+val("cx")||null};if(!payload.name||!payload.url)return toast("Completa nombre y enlace");
   const r=editingChannel?await sb.from("channels").update(payload).eq("id",editingChannel):await sb.from("channels").insert(payload);if(r.error)return toast(r.error.message);toast(editingChannel?"Canal actualizado":"Canal agregado");editingChannel=null;canal()};
  refreshChannelList();
  $("#fl").onchange=async e=>{const f=e.target.files[0];if(!f)return;const t=await f.text();let a=[];
    try{if(f.name.endsWith(".json"))a=JSON.parse(t);else if(f.name.endsWith(".csv")){const[h,...ls]=t.trim().split(/\r?\n/),k=h.split(",").map(s=>s.trim());a=ls.map(l=>{const v=l.split(",");return Object.fromEntries(k.map((x,i)=>[x,v[i]?.trim()]))})}else a=m3u(t)}catch{return toast("Archivo inválido")}
    a=a.filter(x=>x.name&&x.url).map(x=>({name:x.name,url:x.url,icon:x.icon||null,category:x.category||null}));
    $("#bi").textContent=`Subiendo ${a.length} canales…`;
    for(let i=0;i<a.length;i+=500){const r=await sb.from("channels").insert(a.slice(i,i+500));if(r.error)return $("#bi").textContent=r.error.message}
    $("#bi").textContent=`✔ ${a.length} canales importados`}}
function m3u(t){const o=[];let c=null;for(const l of t.split(/\r?\n/)){if(l.startsWith("#EXTINF"))c={name:l.split(",").slice(1).join(",").trim(),icon:(l.match(/tvg-logo="([^"]*)"/)||[])[1],category:(l.match(/group-title="([^"]*)"/)||[])[1]};else if(c&&l.trim()&&!l.startsWith("#")){c.url=l.trim();o.push(c);c=null}}return o}
async function tm(path){return(await fetch(`https://api.themoviedb.org/3/${path}${path.includes("?")?"&":"?"}api_key=${TMDB_KEY}&language=es-ES`)).json()}
async function media(t){const mv=t==="movies",tp=mv?"movie":"tv";
  $("#ad").innerHTML=`<div class="panel"><h3>Agregar ${mv?"película":"serie"}</h3>
  <div class="pr" style="margin-bottom:12px"><input id="ts" placeholder="Escribe el título y busca en TMDB…" style="flex:1;min-width:200px"><button class="btn s f" id="tb">Buscar TMDB</button></div><div id="tr" class="pr" style="margin-bottom:12px"></div>
  <div class="fg">${fld("mt","Título")}${fld("my","Año","number")}${fld("mg","Género")}${fld("mp","Póster (URL)")}${mv?fld("mu","Link de video (mp4, mkv, m3u8 o magnet)"):""}</div>
  <label class="mut">Sinopsis<textarea id="mo" rows="3"></textarea></label><br><button class="btn f" id="sv">Guardar</button></div><div class="panel tw" id="lst"></div>`;
  $("#tb").onclick=async()=>{if(TMDB_KEY.startsWith("TU_"))return toast("Configura TMDB_KEY");const d=await tm(`search/${tp}?query=${encodeURIComponent(val("ts"))}`);
    $("#tr").innerHTML=(d.results||[]).slice(0,6).map(r=>`<button class="btn g s f" data-i="${r.id}">${E(r.title||r.name)} (${(r.release_date||r.first_air_date||"").slice(0,4)})</button>`).join("")||'<span class="mut">Sin resultados</span>';
    $("#tr").querySelectorAll("[data-i]").forEach(b=>b.onclick=async()=>{const r=await tm(`${tp}/${b.dataset.i}`);
      $("#mt").value=r.title||r.name;$("#my").value=(r.release_date||r.first_air_date||"").slice(0,4);$("#mg").value=(r.genres||[]).map(g=>g.name).join(", ");
      $("#mp").value=r.poster_path?"https://image.tmdb.org/t/p/w500"+r.poster_path:"";$("#mo").value=r.overview||""})};
  $("#sv").onclick=async()=>{const o={title:val("mt"),year:+val("my")||null,genre:val("mg"),poster:val("mp"),overview:$("#mo").value};if(mv)o.url=val("mu");if(!o.title)return toast("Falta el título");
    const r=await sb.from(t).insert(o);r.error?toast(r.error.message):(toast("Guardado"),reload().then(()=>media(t)))};
  const{data}=await sb.from(t).select("id,title,year").order("id",{ascending:false}).limit(100);
  $("#lst").innerHTML=`<table><tr><th>Título</th><th>Año</th><th></th></tr>${(data||[]).map(x=>`<tr><td>${E(x.title)}</td><td>${x.year||""}</td><td><button class="btn r s f" onclick="del('${t}',${x.id},'${t}')">Borrar</button></td></tr>`).join("")}</table>`}
async function del(t,id,back){if(!confirm("¿Eliminar?"))return;await sb.from(t).delete().eq("id",id);await reload();({movies:()=>media("movies"),series:()=>media("series")})[back]?.()}
async function reload(){const[m,s,c]=await Promise.all([sb.from("movies").select("*").order("id",{ascending:false}),sb.from("series").select("*").order("id",{ascending:false}),sb.from("channels").select("*").limit(1000)]);C.m=m.data||[];C.s=s.data||[];C.c=c.data||[]}
async function caps(){const{data:ss}=await sb.from("series").select("id,title").order("title");
  $("#ad").innerHTML=`<div class="panel"><h3>Capítulos</h3><div class="pr"><input id="sf" placeholder="Buscar serie…" style="max-width:240px"><select id="ss" style="max-width:320px">${(ss||[]).map(s=>`<option value="${s.id}">${E(s.title)}</option>`).join("")}</select></div></div><div id="ep"></div>`;
  $("#sf").oninput=e=>{const q=e.target.value.toLowerCase();[...$("#ss").options].forEach(o=>o.hidden=!o.text.toLowerCase().includes(q));const v=[...$("#ss").options].find(o=>!o.hidden);if(v){$("#ss").value=v.value;eps()}};
  $("#ss").onchange=eps;eps()}
async function eps(){const id=val("ss");if(!id)return;const{data}=await sb.from("episodes").select("*").eq("series_id",id).order("season").order("number");
  $("#ep").innerHTML=`<div class="panel"><h3>Agregar capítulo</h3><div class="fg">${fld("es","Temporada","number")}${fld("en","Capítulo","number")}${fld("et","Título")}${fld("eu","Link de video (mp4, mkv, m3u8 o magnet)")}</div><button class="btn f" id="ea">Agregar</button></div>
  <div class="panel tw"><table><tr><th>T</th><th>Ep</th><th>Título</th><th>Link</th><th></th></tr>${(data||[]).map(e=>`<tr data-id="${e.id}"><td><input value="${e.season}" style="width:60px" data-k="season"></td><td><input value="${e.number}" style="width:60px" data-k="number"></td><td><input value="${E(e.title)}" data-k="title"></td><td><input value="${E(e.url)}" data-k="url"></td><td><button class="btn s f" onclick="saveEp(this)">Guardar</button> <button class="btn r s f" onclick="delEp(${e.id})">✕</button></td></tr>`).join("")}</table></div>`;
  $("#ea").onclick=async()=>{const r=await sb.from("episodes").insert({series_id:+id,season:+val("es")||1,number:+val("en")||1,title:val("et"),url:val("eu")});r.error?toast(r.error.message):eps()}}
async function saveEp(b){const tr=b.closest("tr"),o={};tr.querySelectorAll("[data-k]").forEach(i=>o[i.dataset.k]=i.value);o.season=+o.season;o.number=+o.number;const r=await sb.from("episodes").update(o).eq("id",tr.dataset.id);toast(r.error?r.error.message:"Guardado")}
async function delEp(id){if(confirm("¿Eliminar capítulo?")){await sb.from("episodes").delete().eq("id",id);eps()}}
const gen=()=>{const a=new Uint8Array(12);crypto.getRandomValues(a);const c="ABCDEFGHJKMNPQRSTUVWXYZ23456789";return[...a].map(x=>c[x%c.length]).join("").match(/.{4}/g).join("-")};
async function codes(){
  $("#ad").innerHTML=`<div class="panel"><h3>Generar códigos de regalo</h3><div class="fg">${fld("gn","Nombre del usuario")}<label>Duración<select id="gd"><option value="1">1 día</option><option value="3">3 días</option><option value="14">14 días</option><option value="30">1 mes</option><option value="90">3 meses</option><option value="180">6 meses</option><option value="365">12 meses</option><option value="0">Ilimitado</option></select></label>${fld("gq","Cantidad","number")}</div><button class="btn f" id="gg">Generar</button></div><div class="panel tw" id="gl"></div>`;
  $("#gq").value=1;
  $("#gg").onclick=async()=>{const d=+val("gd"),n=Math.min(+val("gq")||1,100),rows=Array.from({length:n},()=>({code:gen(),label:val("gn")||null,days:d||null,lifetime:!d}));
    const r=await sb.from("gift_codes").insert(rows);r.error?toast(r.error.message):(toast(n+" código(s) creados"),codes())};
  const{data}=await sb.from("gift_codes").select("*").order("created_at",{ascending:false}).limit(200);
  $("#gl").innerHTML=`<table><tr><th>Código</th><th>Usuario</th><th>Duración</th><th>Estado</th><th></th></tr>${(data||[]).map(g=>`<tr><td><b>${g.code}</b></td><td>${E(g.label)}</td><td>${g.lifetime?"Ilimitado":g.days+" días"}</td><td><span class="tag ${g.used_by?"bad":"gr"}">${g.used_by?"Usado":"Libre"}</span></td><td><button class="btn g s f" onclick="navigator.clipboard.writeText('${g.code}');toast('Copiado')">Copiar</button> <button class="btn r s f" onclick="delCode('${g.code}')">✕</button></td></tr>`).join("")}</table>`}
async function delCode(c){await sb.from("gift_codes").delete().eq("code",c);codes()}
async function perf(){
  $("#ad").innerHTML=`<div class="panel"><input id="pf" placeholder="Buscar por correo o nombre…" style="max-width:340px;margin-bottom:12px"><div class="tw" id="pt"></div></div>`;
  const draw=async()=>{const q=val("pf");let r=sb.from("profiles").select("*").order("created_at",{ascending:false}).limit(100);if(q)r=r.or(`email.ilike.%${q}%,name.ilike.%${q}%`);const{data}=await r;
    $("#pt").innerHTML=`<table><tr><th>Correo</th><th>Rol</th><th>Estado</th><th>Vence</th><th>Visto</th><th>Acciones</th></tr>${(data||[]).map(p=>`<tr><td>${E(p.email)}</td><td>${p.role}</td><td>${p.banned?'<span class="tag bad">Baneado</span>':hasAccess(p)?'<span class="tag gr">Activo</span>':'<span class="tag">Sin plan</span>'}</td><td>${p.lifetime?"∞":p.premium_until?new Date(p.premium_until).toLocaleDateString():"—"}</td><td>${new Date(p.last_seen).toLocaleString()}</td>
    <td><button class="btn s f" onclick="pu('${p.id}',1)">+1d</button> <button class="btn s f" onclick="pu('${p.id}',30)">+30d</button> <button class="btn s f" onclick="pu('${p.id}',-1)">∞</button> <button class="btn g s f" onclick="pu('${p.id}',0)">Quitar</button> <button class="btn ${p.banned?"g":"r"} s f" onclick="pb('${p.id}',${!p.banned})">${p.banned?"Desbanear":"Banear"}</button> <button class="btn g s f" onclick="pr('${p.id}','${p.role==="admin"?"user":"admin"}')">${p.role==="admin"?"Quitar admin":"Hacer admin"}</button></td></tr>`).join("")}</table>`};
  $("#pf").oninput=draw;window._draw=draw;draw()}
async function pu(id,d){const{data:p}=await sb.from("profiles").select("premium_until").eq("id",id).single();let o;
  if(d===-1)o={lifetime:true};else if(d===0)o={lifetime:false,premium_until:null};
  else{const b=Math.max(Date.now(),p.premium_until?new Date(p.premium_until).getTime():0);o={premium_until:new Date(b+d*864e5).toISOString()}}
  await sb.from("profiles").update(o).eq("id",id);_draw()}
async function pb(id,v){await sb.from("profiles").update({banned:v}).eq("id",id);_draw()}
async function pr(id,r){await sb.from("profiles").update({role:r}).eq("id",id);_draw()}
document.addEventListener("keydown",e=>{if(e.key==="Escape")stop()});
document.readyState==="complete"?boot():document.addEventListener("DOMContentLoaded",boot);
