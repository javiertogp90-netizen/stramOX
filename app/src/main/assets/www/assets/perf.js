/* streamOX · rendimiento: carga diferida de pósters e imágenes */
(()=>{
const io='IntersectionObserver' in window?new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const el=e.target;io.unobserve(el);const u=el.dataset.bg;if(u){const im=new Image();im.decoding='async';im.onload=()=>{el.style.backgroundImage=`url("${u}")`;el.classList.add('lz-on')};im.onerror=()=>el.classList.add('lz-err');im.src=u}}),{rootMargin:'400px 0px'}):null;
const scan=root=>{root.querySelectorAll?.('.lz[data-bg]:not([data-seen])').forEach(el=>{el.dataset.seen='1';if(io)io.observe(el);else el.style.backgroundImage=`url("${el.dataset.bg}")`});
  root.querySelectorAll?.('img:not([loading])').forEach(im=>{if(im.closest('#pl'))return;im.loading='lazy';im.decoding='async'})};
new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{if(n.nodeType===1){if(n.matches?.('.lz[data-bg]')||n.matches?.('img'))scan(n.parentNode||document);scan(n)}}))).observe(document.documentElement,{childList:true,subtree:true});
scan(document);
})();
