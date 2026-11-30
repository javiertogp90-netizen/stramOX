/* streamOX · listas largas dentro de un recuadro con scroll y buscador */
(()=>{
const $=s=>document.querySelector(s);
const KNOWN='#media-list,#channel-admin-list,#profile-list,#nt-list,#feat-results,#feat-current,#hist-list,#gl,#pt,#lst,#ad .panel.tw';
const ROWSEL='.media-admin-row,.profile-row,.hrow,.comment-movie-card,.comment';
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const rowsOf=el=>{const t=el.querySelector(':scope>table');return t?[...t.querySelectorAll('tr')].filter(r=>!r.querySelector('th')):[...el.children].filter(c=>!c.classList.contains('list-tools')&&c.tagName!=='P'&&c.tagName!=='H3')};
const ownSearch=el=>el.closest('.panel,.dcard')?.querySelector('#channel-search,#pf,#feat-q,input[placeholder*="Buscar"]:not(.list-search)');
function filter(el,tools){const q=plain(tools.querySelector('input').value),rows=rowsOf(el);let n=0;
  rows.forEach(r=>{const ok=!q||plain(r.textContent).includes(q);if(r.hidden===ok)r.hidden=!ok;if(ok)n++});
  const c=tools.querySelector('.list-count'),t=q?`${n} de ${rows.length}`:`${rows.length} en total`;if(c.textContent!==t)c.textContent=t}
function box(el){
  if(!el.classList.contains('scroll-box'))el.classList.add('scroll-box');
  let tools=el.previousElementSibling?.classList.contains('list-tools')?el.previousElementSibling:null;
  if(!tools&&rowsOf(el).length>=6&&!ownSearch(el)){
    tools=document.createElement('div');tools.className='list-tools';
    tools.innerHTML='<input class="list-search" type="search" placeholder="Buscar en la lista…" aria-label="Buscar en la lista"><span class="list-count"></span>';
    el.before(tools);tools.querySelector('input').addEventListener('input',()=>filter(el,tools))}
  if(tools)filter(el,tools)}
function scan(){
  document.querySelectorAll(KNOWN).forEach(box);
  const seen=new Set();
  document.querySelectorAll(ROWSEL.split(',').map(s=>'#view '+s).join(',')).forEach(r=>{const p=r.parentElement;
    if(!p||seen.has(p)||p.classList.contains('scroll-box'))return;seen.add(p);
    if([...p.children].filter(c=>c.matches(ROWSEL)).length>=6)box(p)})}
const pa=window.app;
window.app=async function(){await pa();const v=$('#view');if(!v)return;let t;
  new MutationObserver(()=>{clearTimeout(t);t=setTimeout(scan,60)}).observe(v,{childList:true,subtree:true});scan()};
})();
