/* streamOX · modo invitado, puertas de registro, Google/teléfono y regalo de 3 meses */
(()=>{
const $=s=>document.querySelector(s),esc=s=>E(s??'');
const GATED=['movies','series','tv','list','account','admin'];
const guest=()=>!S.u;
const CC=[['+56','Chile'],['+54','Argentina'],['+51','Perú'],['+1','EE. UU.'],['+52','México'],['+57','Colombia'],['+55','Brasil'],['+34','España'],['+598','Uruguay'],['+595','Paraguay'],['+591','Bolivia'],['+593','Ecuador'],['+58','Venezuela']];
const GG='<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';
const fr=e=>{const m=String(e?.message||e||'');if(/unsupported|not enabled|disabled|not configured/i.test(m))return 'Este método todavía no está activado en Supabase. Revisa el README.';if(/invalid login/i.test(m))return 'Correo o contraseña incorrectos.';if(/already registered|already been registered/i.test(m))return 'Ese correo ya tiene cuenta. Inicia sesión.';if(/token|otp|expired/i.test(m))return 'Código inválido o vencido.';if(/rate limit|too many/i.test(m))return 'Demasiados intentos. Espera un momento.';return m};

/* ---------- Error al volver de Google (?error=...) ---------- */
let PENDING_ERR='';
(()=>{const q=new URLSearchParams(location.search+'&'+location.hash.replace(/^#/,'')),d=q.get('error_description')||q.get('error');if(!d)return;
  PENDING_ERR=/state parameter missing|bad_oauth/i.test(d+(q.get('error_code')||''))?'No se pudo completar el acceso con Google. Pulsa el botón e inténtalo de nuevo, sin recargar ni usar «atrás» durante el proceso.':d;
  history.replaceState(null,'',location.pathname)})();

/* ---------- Datos públicos para el inicio de invitados ---------- */
window.guestData=async()=>{const{data}=await sb.rpc('guest_catalog');return[{data:data?.movies||[]},{data:data?.series||[]},{data:[]}]};

/* ---------- Pantalla de acceso (Google · correo) ---------- */
window.authGate=function(mode='register',msg=''){
  let el=$('#gate');if(!el){el=document.createElement('div');el.id='gate';document.body.append(el)}
  const closable=!!document.querySelector('.app'),reg=mode==='register';
  const close=()=>el.remove(),err=t=>{const e=$('#g-err');if(e)e.textContent=t||''};
  el.innerHTML=`<div class="gate-card" role="dialog" aria-modal="true" aria-label="${reg?'Crear cuenta':'Iniciar sesión'}">${closable?'<button class="gate-x" id="g-x" aria-label="Cerrar">×</button>':''}
  <div class="gate-logo">stream<span>OX</span></div>
  <div class="gate-promo">${ic('star',16)} Regalo de bienvenida: <b>3 meses gratis</b> en cuentas nuevas</div>
  <h2>${reg?'Crea tu cuenta para continuar':'Inicia sesión'}</h2>
  <p class="mut">${reg?'Para ver películas, series y TV en vivo necesitas una cuenta. Es gratis y entras en segundos.':'Qué bueno verte de nuevo.'}</p>
  <button class="gate-google" id="g-google">${GG}<span>Continuar con Google</span></button>
  <div class="gate-or"><span>o con tu correo</span></div>
  <input id="g-em" type="email" class="f" placeholder="Correo" autocomplete="email"><input id="g-pw" type="password" class="f" placeholder="Contraseña (mín. 6)" autocomplete="${reg?'new-password':'current-password'}">
  <div class="err" id="g-err">${esc(msg||'')}</div>
  <button class="btn f" id="g-ok">${reg?'Crear cuenta gratis':'Iniciar sesión'}</button>
  <button class="mut f gate-sw" id="g-sw">${reg?'Ya tengo cuenta · Iniciar sesión':'No tengo cuenta · Registrarme'}</button></div>`;
  if(closable){$('#g-x').onclick=close;el.onclick=e=>{if(e.target===el)close()}}
  $('#g-google').onclick=async()=>{$('#g-google').disabled=true;try{sessionStorage.setItem('stx_ret',location.pathname)}catch{}const{error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/'}});if(error){$('#g-google').disabled=false;err(fr(error))}};
  $('#g-sw').onclick=()=>authGate(reg?'login':'register');
  $('#g-ok').onclick=async()=>{const email=$('#g-em').value.trim(),password=$('#g-pw').value;if(!email||password.length<6)return err('Escribe tu correo y una contraseña de al menos 6 caracteres.');const r=reg?await sb.auth.signUp({email,password}):await sb.auth.signInWithPassword({email,password});if(r.error)return err(fr(r.error));if(reg&&!r.data.session){err('');$('#g-ok').outerHTML='<p class="ok-msg">Revisa tu correo para confirmar la cuenta y luego inicia sesión.</p>';return}location.reload()};
  document.addEventListener('keydown',function k(e){if(!$('#gate'))return document.removeEventListener('keydown',k);if(e.key==='Escape'&&closable)close()});
};
window.login=m=>authGate('login',m);

/* ---------- Puertas: ver secciones, fichas o reproducir exige cuenta ---------- */
const pg=window.go;
window.go=function(v,q=''){if(guest()&&GATED.includes(v)){authGate('register');return}pg(v,q);
  if(guest()&&v==='home'){const view=$('#view');if(view&&!$('.guest-banner'))view.insertAdjacentHTML('afterbegin',`<div class="guest-banner"><span>${ic('star',18)} <b>Regístrate hoy y recibe 3 meses gratis</b> de películas, series y TV en vivo.</span><button class="btn s f" onclick="authGate('register')">Crear cuenta</button></div>`)}};
['movieDetail','ser','channelDetail','play'].forEach(n=>{const o=window[n];window[n]=function(...a){if(guest()){authGate('register');return}return o.apply(this,a)}});

/* ---------- Interfaz de invitado ---------- */
const pa=window.app;
window.app=async function(){await pa();if(!guest())return;
  const nav=$('nav');if(nav){nav.querySelectorAll('[data-v="account"],[data-v="list"],[onclick="out()"]').forEach(b=>b.remove());nav.insertAdjacentHTML('beforeend',`<button class="f nav-cta" onclick="authGate('register')">${ic('user')}<span>Crear cuenta gratis</span></button><button class="f" onclick="authGate('login')">${ic('out')}<span>Iniciar sesión</span></button>`)}
  const acts=$('.topbar-actions');if(acts)acts.innerHTML=`<button class="btn g s f" onclick="authGate('login')">Iniciar sesión</button><button class="btn s f" onclick="authGate('register')">Registrarme gratis</button>`;
  if(PENDING_ERR){const m=PENDING_ERR;PENDING_ERR='';authGate('login',m)}
};
})();
