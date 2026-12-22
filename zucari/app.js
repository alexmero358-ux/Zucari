(() => {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const MAX = {name: 40, desc: 140, price: 12, text: 200};

const DEFAULTS = [
  {id: 'choco', n: 'Choco Chips', d: 'Clásica galleta con trozos de chocolate.', p: '$', img: 'img/choco.jpg'},
  {id: 'redvelvet', n: 'Red Velvet', d: 'Suave y aterciopelada con chips de chocolate blanco.', p: '$', img: 'img/redvelvet.jpg'},
  {id: 'oreo', n: 'Cookie Oreo', d: 'Galleta cargada de trocitos de Oreo.', p: '$', img: 'img/oreo.jpg'}
];

/* ---------- almacenamiento seguro ---------- */
function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
function write(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch { toast('No se pudo guardar (almacenamiento lleno o bloqueado).'); return false; }
}
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const safeImg = s => typeof s === 'string' && (/^img\/[\w.-]+\.(jpg|png|webp)$/.test(s) || /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)) ? s : 'img/logo.jpg';

function loadCookies() {
  const raw = read('zuCookies', null);
  if (!Array.isArray(raw)) return structuredClone(DEFAULTS);
  return raw.filter(c => c && typeof c === 'object').slice(0, 30).map((c, i) => ({
    id: clean(c.id, 30) || 'c' + i + Date.now(),
    n: clean(c.n, MAX.name) || 'Galleta',
    d: clean(c.d, MAX.desc),
    p: clean(c.p, MAX.price) || '$',
    img: safeImg(c.img)
  }));
}
let cookies = loadCookies();
const texts = (() => {
  const t = read('zuTexts', {}); const o = {};
  if (t && typeof t === 'object') for (const k of ['heroTitle', 'heroText', 'insta']) if (typeof t[k] === 'string') o[k] = clean(t[k], MAX.text);
  return o;
})();
let waNumber = String(read('zuWa', '')).replace(/\D/g, '').slice(0, 15);
let editing = false;

/* ---------- utilidades UI ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  kids.filter(Boolean).forEach(k => e.append(k));
  return e;
}

/* ---------- textos editables ---------- */
function applyTexts() {
  $$('[data-k]').forEach(e => { if (texts[e.dataset.k]) e.textContent = texts[e.dataset.k]; });
  const f = $('[data-footer-insta]'); if (f) f.textContent = texts.insta || '@zucari.ec';
}

/* ---------- render ---------- */
function render() {
  const grid = $('#cookies'); grid.replaceChildren();
  $('#empty').hidden = cookies.length > 0;
  cookies.forEach(c => {
    const card = el('article', {class: 'card glass'},
      editing ? el('button', {class: 'del', type: 'button', 'aria-label': 'Eliminar ' + c.n, text: '🗑', onclick: () => removeCookie(c.id)}) : '',
      el('img', {src: c.img, alt: 'Galleta ' + c.n, width: 720, height: 510, loading: 'lazy', decoding: 'async'}),
      el('div', {class: 'info'},
        field('h3', c, 'n'),
        field('p', c, 'd'),
        field('div', c, 'p', 'price'),
        el('button', {class: 'btn primary small', type: 'button', text: 'Pedir', 'aria-label': 'Pedir ' + c.n, onclick: () => quick(c.id)})
      ));
    grid.append(card);
  });
  $$('.cookieSelect').forEach(s => {
    s.replaceChildren(...cookies.map(c => el('option', {value: c.n, text: c.n})));
  });
  renderOrderItems();
  $$('[data-k]').forEach(e => { e.contentEditable = editing ? 'true' : 'false'; if (!editing) e.removeAttribute('contenteditable'); });
}
function field(tag, c, key, cls) {
  const e = el(tag, {text: c[key]});
  if (cls) e.className = cls;
  if (editing) { e.contentEditable = 'true'; e.dataset.id = c.id; e.dataset.f = key; e.setAttribute('role', 'textbox'); e.setAttribute('aria-label', 'Editar ' + ({n: 'nombre', d: 'descripción', p: 'precio'})[key]); }
  return e;
}
function renderOrderItems() {
  const prev = Object.fromEntries($$('[data-q]').map(i => [i.dataset.q, i.value]));
  const box = $('#orderItems'); box.replaceChildren();
  cookies.forEach(c => {
    const input = el('input', {type: 'number', min: 0, max: 50, value: prev[c.id] || 0, 'data-q': c.id, id: 'q-' + c.id, 'aria-label': 'Cantidad de ' + c.n});
    const step = d => () => { input.value = Math.min(50, Math.max(0, (+input.value || 0) + d)); updateTotal(); };
    box.append(el('div', {class: 'item'},
      el('span', {class: 'item-name'}, c.n + ' ', el('span', {class: 'price', text: c.p})),
      el('div', {class: 'qty'},
        el('button', {type: 'button', 'aria-label': 'Quitar una ' + c.n, text: '−', onclick: step(-1)}),
        input,
        el('button', {type: 'button', 'aria-label': 'Agregar una ' + c.n, text: '+', onclick: step(1)}))));
    input.addEventListener('input', updateTotal);
  });
  if (!cookies.length) box.append(el('p', {text: 'No hay galletas disponibles por ahora.'}));
  updateTotal();
}
function parsePrice(p) {
  const m = String(p ?? '').replace(',', '.').match(/\d+(?:\.\d{1,2})?/);
  return m ? parseFloat(m[0]) : null;
}
function updateTotal() {
  let n = 0, sum = 0, allPriced = true;
  $$('[data-q]').forEach(i => {
    const q = Math.max(0, Math.min(50, parseInt(i.value, 10) || 0));
    if (!q) return;
    n += q;
    const c = cookies.find(x => x.id === i.dataset.q);
    const p = c ? parsePrice(c.p) : null;
    if (p === null) allPriced = false; else sum += p * q;
  });
  const sub = n > 0 && allPriced ? ` · $${sum.toFixed(2)}` : '';
  $('#total').textContent = `Total: ${n} ${n === 1 ? 'galleta' : 'galletas'}${sub}`;
  if (n) $('#items-e').textContent = '';
}
function quick(id) {
  location.hash = '#pedidos';
  const i = $(`[data-q="${CSS.escape(id)}"]`); if (i) { i.value = Math.min(50, (+i.value || 0) + 1); updateTotal(); toast('Agregada al pedido'); }
}

/* ---------- navegación por hash ---------- */
function route() {
  const id = ['inicio', 'reservas', 'pedidos'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'inicio';
  $$('.view').forEach(v => { v.hidden = v.id !== id; });
  $$('[data-nav]').forEach(a => a.dataset.nav === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.title = ({inicio: 'Zucari · Galletas artesanales', reservas: 'Reservas · Zucari', pedidos: 'Pedidos · Zucari'})[id];
  window.scrollTo(0, 0);
  $('#main').focus({preventScroll: true});
}
window.addEventListener('hashchange', route);

/* ---------- formularios ---------- */
function setErr(input, msg) {
  const e = $('#' + input.getAttribute('aria-describedby'));
  if (e) e.textContent = msg || '';
  input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  if (!msg) input.removeAttribute('aria-invalid');
  return !msg;
}
function validateCommon(form, prefix) {
  let first = null; const bad = i => { first = first || i; };
  const nombre = form.elements.nombre, tel = form.elements.tel;
  if (!setErr(nombre, clean(nombre.value, 60).length < 2 ? 'Escribe tu nombre (mínimo 2 letras).' : '')) bad(nombre);
  const digits = tel.value.replace(/\D/g, '');
  if (!setErr(tel, digits.length < 7 || digits.length > 15 || /[^\d\s+()-]/.test(tel.value) ? 'Escribe un teléfono válido (7 a 15 dígitos).' : '')) bad(tel);
  return first;
}
function showResult(box, title, text) {
  box.replaceChildren();
  box.append(el('strong', {text: title}), el('pre', {text}));
  const actions = el('div', {class: 'actions'});
  if (waNumber && navigator.onLine) {
    actions.append(el('a', {class: 'btn primary small', href: `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener noreferrer', text: 'Enviar por WhatsApp'}));
  } else if (!waNumber) {
    box.append(el('p', {text: 'Aún no hay un WhatsApp configurado para recibir mensajes. Copia el resumen y envíalo por Instagram o WhatsApp.'}));
  } else {
    box.append(el('p', {text: 'Sin conexión: copia el resumen y envíalo cuando tengas internet.'}));
  }
  actions.append(el('button', {class: 'btn ghost small', type: 'button', text: 'Copiar resumen', onclick: async () => {
    try { await navigator.clipboard.writeText(text); toast('Resumen copiado'); } catch { toast('No se pudo copiar. Selecciónalo manualmente.'); }
  }}));
  box.append(actions); box.hidden = false; box.focus();
}
async function submitting(form, fn) {
  const b = $('button[type=submit]', form); const label = b.textContent;
  b.disabled = true; b.textContent = 'Preparando…';
  await new Promise(r => setTimeout(r, 350));
  try { fn(); } finally { b.disabled = false; b.textContent = label; }
}

$('#fReserva').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  let first = validateCommon(f);
  const cant = f.elements.cant, fecha = f.elements.fecha, hora = f.elements.hora;
  const n = parseInt(cant.value, 10);
  if (!setErr(cant, !(n >= 1 && n <= 100) ? 'Indica una cantidad entre 1 y 100.' : '')) first = first || cant;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const d = fecha.value ? new Date(fecha.value + 'T00:00:00') : null;
  if (!setErr(fecha, !d || isNaN(d) ? 'Elige una fecha.' : d < hoy ? 'La fecha no puede ser pasada.' : '')) first = first || fecha;
  if (!setErr(hora, !hora.value ? 'Elige una hora.' : '')) first = first || hora;
  if (first) { first.focus(); return; }
  submitting(f, () => {
    const txt = `Reserva Zucari\nNombre: ${clean(f.elements.nombre.value, 60)}\nTeléfono: ${clean(f.elements.tel.value, 20)}\nFecha: ${fecha.value} ${hora.value}\nCantidad: ${n}\nGalleta: ${clean(f.elements.sabor.value, MAX.name)}\nNotas: ${clean(f.elements.notas.value, 300) || '—'}`;
    showResult($('#rReserva'), 'Reserva lista. Envíala para confirmarla:', txt);
  });
});

$('#fPedido').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  let first = validateCommon(f);
  const lines = $$('[data-q]').map(i => ({n: cookies.find(c => c.id === i.dataset.q)?.n, q: parseInt(i.value, 10) || 0})).filter(x => x.n && x.q > 0 && x.q <= 50);
  if (!lines.length) { $('#items-e').textContent = 'Elige al menos una galleta.'; first = first || $('[data-q]'); } else $('#items-e').textContent = '';
  const dom = f.elements.entrega.value === 'Domicilio', dir = f.elements.dir;
  if (!setErr(dir, dom && clean(dir.value, 150).length < 5 ? 'Escribe la dirección de entrega.' : '')) first = first || dir;
  if (first) { first.focus(); return; }
  submitting(f, () => {
    const prices = lines.map(l => parsePrice(cookies.find(c => c.n === l.n)?.p));
    const totalLine = prices.every(p => p !== null) ? `\nTotal estimado: $${lines.reduce((a, l, i) => a + l.q * prices[i], 0).toFixed(2)}` : '';
    const txt = `Pedido Zucari\nNombre: ${clean(f.elements.nombre.value, 60)}\nTeléfono: ${clean(f.elements.tel.value, 20)}\n${lines.map(l => `${l.q} x ${l.n}`).join('\n')}${totalLine}\nEntrega: ${f.elements.entrega.value}${dom ? ' · ' + clean(dir.value, 150) : ''}\nNotas: ${clean(f.elements.notas.value, 300) || '—'}`;
    showResult($('#rPedido'), 'Pedido listo. Envíalo para confirmarlo:', txt);
  });
});
$('#p-entrega').addEventListener('change', e => { $('#dirField').hidden = e.target.value !== 'Domicilio'; });
$$('input,select,textarea').forEach(i => i.addEventListener('input', () => { if (i.getAttribute('aria-invalid')) setErr(i, ''); }));
const rFecha = $('#r-fecha');
if (rFecha) rFecha.min = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

/* ---------- modo editor (local a este navegador) ---------- */
function collect() {
  $$('[data-id]').forEach(e => {
    const c = cookies.find(x => x.id === e.dataset.id); if (!c) return;
    const v = clean(e.textContent, {n: MAX.name, d: MAX.desc, p: MAX.price}[e.dataset.f]);
    c[e.dataset.f] = v || (e.dataset.f === 'p' ? '$' : c[e.dataset.f]);
  });
  $$('[data-k]').forEach(e => { const v = clean(e.textContent, MAX.text); if (v) texts[e.dataset.k] = v; });
}
function setEditing(on) {
  if (!on) {
    collect();
    const wa = $('#waInput'); if (wa) waNumber = wa.value.replace(/\D/g, '').slice(0, 15);
    if (write('zuCookies', cookies) && write('zuTexts', texts) && write('zuWa', waNumber)) toast('Cambios guardados en este navegador');
  }
  editing = on; document.body.classList.toggle('editing', on);
  $('#toggleEdit').setAttribute('aria-pressed', String(on));
  $('#toggleEdit').textContent = on ? 'Guardar y salir' : 'Modo editor';
  $('#addbox').hidden = !on;
  const old = $('#editbar'); if (old) old.remove();
  if (on) {
    document.body.append(el('div', {class: 'editbar glass', id: 'editbar', role: 'region', 'aria-label': 'Opciones del editor'},
      el('label', {for: 'waInput'}, 'WhatsApp (con código de país)'),
      el('input', {id: 'waInput', inputmode: 'numeric', placeholder: 'Ej. 5939XXXXXXXX', value: waNumber, maxlength: 15}),
      el('button', {class: 'btn ghost small', type: 'button', text: 'Restaurar', onclick: resetDefaults}),
      el('button', {class: 'btn primary small', type: 'button', text: 'Guardar y salir', onclick: () => setEditing(false)})));
    toast('Edita los textos con un clic. Los cambios se guardan solo en este navegador.');
  }
  applyTexts(); render();
}
function resetDefaults() {
  if (!confirm('¿Restaurar las galletas y textos originales?')) return;
  cookies = structuredClone(DEFAULTS);
  for (const k of Object.keys(texts)) delete texts[k];
  try { localStorage.removeItem('zuCookies'); localStorage.removeItem('zuTexts'); } catch {}
  $('[data-k="heroTitle"]').textContent = 'Galletas hechas con amor';
  $('[data-k="heroText"]').textContent = 'Galletas grandes, suaves y llenas de sabor. Elige tu favorita y pídela hoy.';
  $('[data-k="insta"]').textContent = '@zucari.ec';
  applyTexts(); render(); toast('Valores originales restaurados');
}
$('#toggleEdit').addEventListener('click', () => setEditing(!editing));
function removeCookie(id) {
  const c = cookies.find(x => x.id === id);
  if (c && confirm(`¿Eliminar "${c.n}" del menú?`)) { collect(); cookies = cookies.filter(x => x.id !== id); render(); }
}
$('#addCookie').addEventListener('click', () => {
  collect();
  if (cookies.length >= 30) return toast('Máximo 30 galletas.');
  const f = el('input', {type: 'file', accept: 'image/jpeg,image/png,image/webp'});
  f.addEventListener('change', () => {
    const file = f.files[0]; if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 8e6) return toast('Elige una imagen JPG, PNG o WEBP de hasta 8 MB.');
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const w = 720, h = Math.round(w * 510 / 720), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      const s = Math.max(w / img.width, h / img.height);
      ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
      URL.revokeObjectURL(url);
      cookies.push({id: 'c' + Date.now(), n: 'Nueva galleta', d: 'Descripción', p: '$', img: cv.toDataURL('image/jpeg', .82)});
      render();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('No se pudo leer la imagen.'); };
    img.src = url;
  });
  f.click();
});
/* pegar solo texto plano en campos editables */
document.addEventListener('paste', e => {
  if (e.target.isContentEditable) { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.isContentEditable) e.preventDefault(); });

/* ---------- conexión ---------- */
const net = () => { $('#offline').hidden = navigator.onLine; };
window.addEventListener('online', net); window.addEventListener('offline', net); net();

applyTexts(); render(); route();
})();
