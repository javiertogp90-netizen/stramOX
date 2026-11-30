/* streamOX · membresías: elegir plan, pagar con Mercado Pago, y administrar planes, suscriptores y pagos */
(()=>{
const money=(n,c)=>{try{return new Intl.NumberFormat('es-CL',{style:'currency',currency:c||'CLP',maximumFractionDigits:c==='USD'?2:0}).format(+n||0)}catch{return `${c||''} ${n}`}};
const dur=d=>d>=365&&d%365===0?(d/365===1?'1 año':`${d/365} años`):d>=30?(Math.round(d/30)===1?'1 mes':`${Math.round(d/30)} meses`):`${d} días`;
const m2d=m=>m%12===0?m/12*365:m*30,d2m=d=>d>=365&&d%365===0?d/365*12:Math.round(d/30);
const fd=d=>d?new Date(d).toLocaleDateString('es-CL'):'—';
const errMsg=async e=>{try{const b=await e.context.json();return b.error||e.message}catch{return e?.message||'Error inesperado'}};

/* ---------- Ventana de planes (perfil y pantalla de acceso) ---------- */
window.openPlans=async()=>{
  if(typeof S==='undefined'||!S.u){window.authGate&&authGate('register');return}
  document.getElementById('plans-modal')?.remove();
  const el=document.createElement('div');el.id='plans-modal';el.className='plans-modal';
  el.innerHTML=`<div class="plans-card" role="dialog" aria-modal="true" aria-label="Elegir membresía"><button class="plans-x" id="pl-x" aria-label="Cerrar">×</button>
  <h2>Elige tu membresía</h2><p class="mut">Pago seguro con Mercado Pago. Tu acceso se activa apenas se confirma el pago y se suma a los días que ya tengas.</p>
  <div class="plans-grid" id="pl-list"><p class="mut">Cargando planes…</p></div><div class="err" id="pl-err"></div></div>`;
  document.body.append(el);
  const close=()=>{el.remove();document.removeEventListener('keydown',esc)},esc=e=>{if(e.key==='Escape')close()};
  document.getElementById('pl-x').onclick=close;el.onclick=e=>{if(e.target===el)close()};document.addEventListener('keydown',esc);
  const{data,error}=await sb.from('membership_plans').select('*').eq('active',true).order('sort').order('days');
  const box=document.getElementById('pl-list');if(!box)return;
  if(error||!data?.length){box.innerHTML='<p class="mut">Por ahora no hay planes disponibles. Vuelve a intentarlo más tarde.</p>';return}
  const tot=p=>p.days+(p.bonus_days||0),perDay=p=>p.price/tot(p),base=[...data].sort((a,b)=>tot(a)-tot(b))[0];
  const save=data.map(p=>p.id===base.id?0:Math.max(0,Math.round(100*(1-perDay(p)/perDay(base))))),best=Math.max(...save);
  box.innerHTML=data.map((p,i)=>{const isBest=best>0&&save[i]===best,rib=p.badge||(isBest?'Mejor precio':'');
    return `<div class="plan ${isBest?'best':''}">${rib?`<span class="plan-ribbon">${E(rib)}</span>`:''}
    <b class="pn">${E(p.name)}</b><span class="pp">${money(p.price,p.currency)}</span>
    ${p.bonus_days>0?`<small>Pagas ${dur(p.days)} · llevas ${dur(tot(p))}</small><span class="gift">🎁 ${dur(p.bonus_days)} de regalo</span>`:`<small>${dur(p.days)} de acceso</small>`}
    ${save[i]>0?`<span class="save">Ahorras ${save[i]}%</span>`:''}
    ${p.description?`<small>${E(p.description)}</small>`:''}
    <button class="btn f" data-plan="${p.id}">Pagar con Mercado Pago</button></div>`}).join('');
  box.querySelectorAll('[data-plan]').forEach(b=>b.onclick=async()=>{
    const er=document.getElementById('pl-err');er.textContent='';const t=b.textContent;b.disabled=true;b.textContent='Abriendo Mercado Pago…';
    const{data:r,error:fe}=await sb.functions.invoke('mp-create-checkout',{body:{plan_id:b.dataset.plan}});
    if(fe||!r?.init_point){er.textContent=fe?await errMsg(fe):(r?.error||'No se pudo iniciar el pago');b.disabled=false;b.textContent=t;return}
    location.href=r.init_point});
};

/* ---------- Al volver de Mercado Pago (?pago=ok|pending|fail) ---------- */
const pago=new URLSearchParams(location.search).get('pago');
if(pago){history.replaceState(null,'','/');setTimeout(async()=>{
  if(pago==='fail'){toast('El pago no se completó. Puedes intentarlo de nuevo.');return}
  toast('Estamos confirmando tu pago…');
  for(let i=0;i<14;i++){
    await new Promise(r=>setTimeout(r,3000));
    try{const{data}=await sb.from('profiles').select('premium_until,lifetime').eq('id',S.u.id).single();
      if(data?.lifetime||(data?.premium_until&&new Date(data.premium_until)>new Date()&&data.premium_until!==S.p?.premium_until)){toast('¡Membresía activada!');setTimeout(()=>location.replace('/'),900);return}}catch{}
  }
  toast('Tu pago está en revisión. Se activará solo en unos minutos.');
},2500)}

/* ---------- Admin · Membresías (Planes · Suscriptores · Pagos) ---------- */
const CUR=['CLP','ARS','MXN','COP','PEN','UYU','BRL','USD'];
const row=p=>`<tr data-p="${p?.id||'new'}" oninput="planTotal(this)"><td><input name="name" value="${E(p?.name||'')}" placeholder="Ej: 3 meses" aria-label="Nombre"></td>
  <td><input name="months" type="number" min="1" value="${p?d2m(p.days):''}" placeholder="3" aria-label="Meses que paga"></td>
  <td><input name="bonus" type="number" min="0" value="${p?d2m(p.bonus_days||0):0}" aria-label="Meses de regalo"></td>
  <td class="pl-total">${p?dur(p.days+(p.bonus_days||0)):'—'}</td>
  <td><input name="price" type="number" min="1" step="any" value="${p?.price??''}" placeholder="9990" aria-label="Precio"></td>
  <td><select name="currency" aria-label="Moneda">${CUR.map(c=>`<option ${c===(p?.currency||'CLP')?'selected':''}>${c}</option>`).join('')}</select></td>
  <td><input name="badge" maxlength="20" value="${E(p?.badge||'')}" placeholder="Ej: Oferta" aria-label="Etiqueta"></td>
  <td><input name="sort" type="number" value="${p?.sort??0}" aria-label="Orden"></td>
  <td><input name="active" type="checkbox" ${p?.active===false?'':'checked'} aria-label="Visible"></td>
  <td class="pl-act"><button class="btn s f" onclick="planSave('${p?.id||'new'}')">${p?'Guardar':'Agregar'}</button>${p?`<button class="btn r s f" onclick="planDel('${p.id}')">Eliminar</button>`:''}</td></tr>`;
const get=(id,n)=>document.querySelector(`tr[data-p="${id}"] [name=${n}]`);
window.planTotal=tr=>{const m=parseInt(tr.querySelector('[name=months]').value,10)||0,b=parseInt(tr.querySelector('[name=bonus]').value,10)||0;
  tr.querySelector('.pl-total').textContent=m>0?dur(m2d(m)+(b>0?m2d(b):0)):'—'};
window.planSave=async id=>{
  const months=parseInt(get(id,'months').value,10),bonus=parseInt(get(id,'bonus').value,10)||0;
  const v={name:get(id,'name').value.trim(),days:m2d(months),bonus_days:bonus>0?m2d(bonus):0,price:parseFloat(get(id,'price').value),currency:get(id,'currency').value,badge:get(id,'badge').value.trim(),sort:parseInt(get(id,'sort').value,10)||0,active:get(id,'active').checked};
  if(!v.name||!(months>0)||!(v.price>0))return toast('Completa nombre, meses y un precio mayor a 0');
  const r=id==='new'?await sb.from('membership_plans').insert(v):await sb.from('membership_plans').update(v).eq('id',id);
  r.error?toast(r.error.message):(toast('Plan guardado'),window.stxPlans('plans'))};
window.planDel=async id=>{if(!confirm('¿Eliminar este plan? Los pagos ya hechos no se borran.'))return;
  const r=await sb.from('membership_plans').delete().eq('id',id);r.error?toast(r.error.message):(toast('Plan eliminado'),window.stxPlans('plans'))};

const ST={approved:['Aprobado','gr'],pending:['Pendiente',''],in_process:['En proceso',''],rejected:['Rechazado','bad'],cancelled:['Cancelado','bad'],refunded:['Reembolsado','bad'],charged_back:['Contracargo','bad'],mismatch:['Monto distinto','bad']};
const RANK={soon:0,expired:1,active:2,life:3,none:4,admin:5};
let VIEW={tab:'plans',f:'all',q:''},DATA=null;
const status=p=>{const now=Date.now();
  if(p.role==='admin')return{k:'admin',l:'Admin',c:''};
  if(p.lifetime)return{k:'life',l:'Ilimitada',c:'gr'};
  if(!p.premium_until)return{k:'none',l:'Sin membresía',c:''};
  const t=new Date(p.premium_until).getTime(),d=Math.ceil((t-now)/864e5);
  if(t>now)return d<=7?{k:'soon',l:`Por vencer · ${d} d`,c:'warn',d}:{k:'active',l:`Activa · ${d} d`,c:'gr',d};
  return{k:'expired',l:`Vencida · hace ${Math.max(1,Math.floor((now-t)/864e5))} d`,c:'bad',d:-1}};
const tabs=()=>`<div class="tabs sub-tabs">${[['plans','Planes'],['subs','Suscriptores'],['pays','Pagos']].map(([k,l])=>`<button class="f ${VIEW.tab===k?'act':''}" onclick="stxPlans('${k}')">${l}</button>`).join('')}</div>`;
const setup=e=>`<div class="panel"><h3>Falta activar las membresías</h3><p class="mut">Ejecuta en Supabase → SQL Editor los archivos <b>20261202_stremox_membership_plans.sql</b> y <b>20261203_stremox_membership_promos.sql</b>, y vuelve a abrir esta pestaña.</p><p class="err">${E(e.message)}</p></div>`;

window.stxPlans=async tab=>{
  if(tab)VIEW.tab=tab;const ad=document.getElementById('ad');ad.innerHTML=tabs()+'<div class="panel">Cargando…</div>';
  if(VIEW.tab==='plans'){
    const pl=await sb.from('membership_plans').select('*').order('sort').order('days');if(pl.error){ad.innerHTML=tabs()+setup(pl.error);return}
    const head='<tr><th>Nombre</th><th>Meses que paga</th><th>Meses de regalo</th><th>Se lleva</th><th>Precio</th><th>Moneda</th><th>Etiqueta</th><th>Orden</th><th>Visible</th><th></th></tr>';
    ad.innerHTML=tabs()+`<div class="panel"><h3>Planes de membresía</h3><p class="mut">Tú decides todo: nombre, meses, meses de regalo (0, 3, 12… los que quieras), precio y moneda. Lo que guardes aquí es lo que ven los usuarios al tocar «Pagar membresía». Ejemplo: paga 3 meses + 3 de regalo = se lleva 6. La <b>etiqueta</b> es un cartelito opcional (ej: «Oferta»); si la dejas vacía no se muestra. Usa la moneda de tu cuenta de Mercado Pago.</p>
    ${pl.data.length?`<div class="plans-admin"><table class="plans-tbl">${head}${pl.data.map(row).join('')}</table></div>`:'<p class="empty-state">Aún no tienes planes. Crea el primero aquí abajo y los usuarios lo verán de inmediato.</p>'}</div>
    <div class="panel" style="margin-top:16px"><h3>Crear plan nuevo</h3><div class="plans-admin"><table class="plans-tbl">${head}${row(null)}</table></div></div>`;
    return}
  const[pr,py]=await Promise.all([sb.from('profiles').select('id,email,name,role,premium_until,lifetime,created_at').limit(3000),sb.from('payments').select('*').order('created_at',{ascending:false}).limit(3000)]);
  if(py.error){ad.innerHTML=tabs()+setup(py.error);return}
  DATA={profiles:pr.data||[],pays:py.data||[]};
  VIEW.tab==='pays'?paintPays(ad):paintSubs(ad)};

function paintPays(ad){
  ad.innerHTML=tabs()+`<div class="panel"><h3>Pagos</h3>${DATA.pays.length?`<div class="plans-admin"><table><tr><th>Fecha</th><th>Correo</th><th>Plan</th><th>Monto</th><th>Días otorgados</th><th>Estado</th><th>ID Mercado Pago</th></tr>${DATA.pays.slice(0,150).map(x=>{const s=ST[x.status]||[x.status,''];return `<tr><td>${new Date(x.created_at).toLocaleString('es-CL')}</td><td>${E(x.payer_email||'')}</td><td>${E(x.plan_name||'')}</td><td>${money(x.amount,x.currency)}</td><td>${x.days}${x.bonus_days?` (+${x.bonus_days} regalo)`:''}</td><td><span class="tag ${s[1]}">${s[0]}</span></td><td>${E(x.mp_payment_id||'—')}</td></tr>`}).join('')}</table></div>`:'<p class="empty-state">Aún no hay pagos.</p>'}</div>`}

function subRows(){
  const paid={};for(const x of DATA.pays)if(x.status==='approved'){const o=paid[x.user_id]||(paid[x.user_id]={n:0,last:x,sum:{}});o.n++;o.sum[x.currency]=(o.sum[x.currency]||0)+Number(x.amount)}
  return DATA.profiles.map(p=>({p,s:status(p),pay:paid[p.id]})).sort((a,b)=>RANK[a.s.k]-RANK[b.s.k]||(a.s.k==='expired'?new Date(b.p.premium_until)-new Date(a.p.premium_until):new Date(a.p.premium_until||0)-new Date(b.p.premium_until||0)))}
function paintSubs(ad){
  const all=subRows(),now=Date.now(),mo=now-30*864e5,c=k=>all.filter(r=>r.s.k===k).length;
  const rev={};for(const x of DATA.pays)if(x.status==='approved'&&new Date(x.paid_at||x.created_at)>mo)rev[x.currency]=(rev[x.currency]||0)+Number(x.amount);
  const FIL=[['all','Todos'],['active','Activas'],['soon','Por vencer'],['expired','Vencidas'],['none','Sin membresía'],['paid','Han pagado']];
  const ok=r=>{const f=VIEW.f;return(f==='all'||(f==='active'&&['active','soon','life'].includes(r.s.k))||(f==='paid'&&r.pay)||f===r.s.k)&&(!VIEW.q||`${r.p.email||''} ${r.p.name||''}`.toLowerCase().includes(VIEW.q))};
  const list=all.filter(ok);
  ad.innerHTML=tabs()+`<div class="pl-stats"><div class="dcard"><small class="mut">Activas</small><b class="pf-big">${c('active')+c('soon')+c('life')}</b></div><div class="dcard"><small class="mut">Por vencer (7 días)</small><b class="pf-big">${c('soon')}</b></div><div class="dcard"><small class="mut">Vencidas</small><b class="pf-big">${c('expired')}</b></div><div class="dcard"><small class="mut">Ingresos últimos 30 días</small><b class="pf-big">${Object.entries(rev).map(([k,v])=>money(v,k)).join(' · ')||'—'}</b></div></div>
  <div class="panel"><div class="sub-bar"><div class="hf">${FIL.map(([k,l])=>`<button class="${VIEW.f===k?'on':''}" onclick="planFilter('${k}')">${l}</button>`).join('')}</div><input id="sub-q" placeholder="Buscar por correo o nombre" value="${E(VIEW.q)}" aria-label="Buscar"><button class="btn g s f" onclick="planCsv()">Descargar CSV</button></div>
  ${list.length?`<div class="plans-admin"><table><tr><th>Usuario</th><th>Estado</th><th>Vence</th><th>Último pago</th><th>Total pagado</th></tr>${list.slice(0,300).map(r=>`<tr><td><b>${E(r.p.name||'—')}</b><br><small class="mut">${E(r.p.email||'')}</small></td><td><span class="tag ${r.s.c}">${r.s.l}</span></td><td>${r.p.lifetime?'Nunca':fd(r.p.premium_until)}</td><td>${r.pay?`${E(r.pay.last.plan_name||'')} · ${money(r.pay.last.amount,r.pay.last.currency)}<br><small class="mut">${fd(r.pay.last.paid_at||r.pay.last.created_at)}</small>`:'<span class="mut">Nunca ha pagado</span>'}</td><td>${r.pay?Object.entries(r.pay.sum).map(([k,v])=>money(v,k)).join(' · ')+` <small class="mut">(${r.pay.n} pago${r.pay.n>1?'s':''})</small>`:'—'}</td></tr>`).join('')}</table></div>${list.length>300?`<p class="mut">Mostrando 300 de ${list.length}. Usa el buscador o los filtros.</p>`:''}`:'<p class="empty-state">No hay usuarios con ese filtro.</p>'}</div>`;
  const q=document.getElementById('sub-q');q.oninput=()=>{VIEW.q=q.value.trim().toLowerCase();clearTimeout(q._t);q._t=setTimeout(()=>{paintSubs(ad);const n=document.getElementById('sub-q');n.focus();n.setSelectionRange(n.value.length,n.value.length)},250)}}
window.planFilter=f=>{VIEW.f=f;paintSubs(document.getElementById('ad'))};
window.planCsv=()=>{const q=s=>`"${String(s??'').replace(/"/g,'""')}"`;
  const rows=[['Correo','Nombre','Estado','Vence','Ultimo plan','Ultimo pago','Pagos aprobados'],...subRows().map(r=>[r.p.email,r.p.name,r.s.l,r.p.lifetime?'Nunca':fd(r.p.premium_until),r.pay?.last.plan_name||'',r.pay?fd(r.pay.last.paid_at||r.pay.last.created_at):'',r.pay?.n||0])];
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv;charset=utf-8'}));a.download='suscriptores-streamOX.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
})();
