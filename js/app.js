import * as db from './db.js';
import { leerArchivo } from './importar.js';
import { CATEGORIAS, CLASES, norma, categoriaDe, claseDe, claseReal, resumen, mesesEntre, crecer, separarNuevos, limiteDe } from './calculo.js';

const $ = s => document.querySelector(s);
const app = $('#app'), nav = $('#nav'), hoja = $('#hoja'), archivo = $('#archivo');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const eur = (n, dec = 2) => n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' }) + ' €';
const signo = (n, dec = 2) => (n > 0 ? '+' : n < 0 ? '−' : '') + eur(Math.abs(n), dec);
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fecha = (f, o) => new Date(f + 'T12:00').toLocaleDateString('es-ES', o);
const nombreMes = (m, largo = 'long') => fecha(m + '-01', { month: largo }).replace('.', '');
const DEFECTO = { paga: 200, limites: [{ desde: '2000-01', valor: 200 }], categorias: {}, titular: '' };

const S = { movs: [], viajes: [], aj: { ...DEFECTO }, mes: hoy().slice(0, 7), ano: hoy().slice(0, 4), abierta: null, saltadas: new Set() };

const ICO = {
  izq: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', der: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  ajustes: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>',
  cerrar: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
};

let relojAviso;
function avisar(t) {
  const a = $('#aviso');
  a.textContent = t; a.classList.add('si');
  clearTimeout(relojAviso); relojAviso = setTimeout(() => a.classList.remove('si'), 3600);
}
async function intentar(f) {
  try { return await f(); } catch (e) {
    console.error(e);
    avisar(/fetch|network|load failed/i.test(e.message) ? 'Sin conexión. No se ha guardado.' : e.message);
  }
}
async function recargar() {
  const d = await db.cargar();
  S.movs = d.movs; S.viajes = d.viajes; S.aj = { ...DEFECTO, ...d.ajustes };
  pintar();
}
const guardarAj = async c => { S.aj = { ...S.aj, ...c }; await db.guardarAjustes(S.aj); };

/* Piezas */
const primerMes = () => S.movs.reduce((a, m) => (m.fecha < a ? m.fecha : a), hoy()).slice(0, 7);
const cabMes = () => {
  const ult = hoy().slice(0, 7), otro = S.mes.slice(0, 4) !== ult.slice(0, 4);
  return `<header><div class="mes"><button class="ico" data-a="mes" data-v="-1" aria-label="Mes anterior" ${S.mes <= primerMes() ? 'disabled' : ''}>${ICO.izq}</button>
    <h1>${nombreMes(S.mes)}${otro ? ' ' + S.mes.slice(2, 4) : ''}</h1><button class="ico" data-a="mes" data-v="1" aria-label="Mes siguiente" ${S.mes >= ult ? 'disabled' : ''}>${ICO.der}</button></div>${acciones()}</header>`;
};
const acciones = () => `<a class="ico" href="#ajustes" aria-label="Ajustes">${ICO.ajustes}</a>`;

const monedas = (llenas, n) => `<div class="monedas" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < llenas ? 'si' : ''}"></i>`).join('')}</div>`;

// Lo gastado sobre el límite. Al pasarse, el límite queda marcado y el resto va en rojo.
function barraLimite(r) {
  const tope = Math.max(r.limite, r.gastado), g = Math.max(0, r.gastado);
  return `<div class="limite"><span class="tira"><i style="width:${Math.min(g, r.limite) / tope * 100}%"></i>${g > r.limite ? `<i class="pasada" style="width:${(g - r.limite) / tope * 100}%"></i>` : ''}</span><p><span>${eur(r.gastado)} gastados</span><span>de ${eur(r.limite, 0)}</span></p></div>`;
}

// Calendario: cuanto más grande el círculo, más se gastó ese día.
function calendario(r) {
  const [y, m] = r.mes.split('-').map(Number), total = new Date(y, m, 0).getDate(), hueco = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const dias = {};
  for (const x of r.movs) if (x.real === 'dia') dias[x.fecha] = (dias[x.fecha] || 0) - x.importe;
  const max = Math.max(r.limite / 5, ...Object.values(dias));
  return `<div class="cal"><b>L</b><b>M</b><b>X</b><b>J</b><b>V</b><b>S</b><b>D</b>${'<span></span>'.repeat(hueco)}${Array.from({ length: total }, (_, i) => {
    const f = `${r.mes}-${String(i + 1).padStart(2, '0')}`, g = Math.max(0, dias[f] || 0);
    const hay = r.movs.some(x => x.fecha === f), cl = f > hoy() ? 'futuro' : f === hoy() ? 'hoy' : '';
    return `<button class="${cl}" data-a="dia" data-v="${f}" ${hay ? '' : 'disabled'} aria-label="${i + 1}, ${eur(g)}">${g > 0.005 ? `<i style="--t:${Math.round(45 + 55 * Math.sqrt(g / max))}%"></i>` : ''}<span>${i + 1}</span></button>`;
  }).join('')}</div>`;
}
const partes = n => { const [e, d] = eur(Math.abs(n)).split(','); return `${e}<small>,${d}</small>`; };

const NEUTRAS = { fuera: 'excepcional', paga: 'paga', regalo: 'regalo', prestamo: 'préstamo', traspaso: 'traspaso', interes: '', inversion: 'inversión', duda: 'por aclarar' };
const fila = m => `<li><button class="fila ${m.real === 'dia' ? '' : 'fueras'}" data-a="mov" data-v="${m.id}"><span>${esc(bonito(m.concepto))}${NEUTRAS[m.real] ? `<em>${NEUTRAS[m.real]}</em>` : ''}</span><span class="${m.real === 'dia' && m.importe > 0 ? 'mas' : ''}">${m.importe > 0 ? '+' : ''}${eur(m.importe).replace('-', '')}</span></button></li>`;
const bonito = s => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.*(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s);

function lista(movs) {
  let dia = '';
  return `<ul>${movs.map(m => {
    const cab = m.fecha !== dia ? `<li class="dia" id="d-${m.fecha}">${fecha(m.fecha, { weekday: 'long', day: 'numeric' })}</li>` : '';
    dia = m.fecha;
    return cab + fila(m);
  }).join('')}</ul>`;
}

/* Vistas */
function vMes() {
  const r = resumen(S.movs, S.viajes, S.aj, S.mes), esHoy = S.mes === hoy().slice(0, 7);
  const [y, m] = S.mes.split('-').map(Number), total = new Date(y, m, 0).getDate(), dia = +hoy().slice(8), faltan = total - dia + 1;
  let datos = '';
  if (esHoy) {
    const semana = faltan > 7, porTramo = r.queda / (semana ? faltan / 7 : faltan);
    const final = r.limite - r.gastado / dia * total;
    datos = r.queda > 0 ? `<dt>${eur(porTramo, 0)}</dt><dd>por ${semana ? 'semana' : 'día'}</dd>` : '';
    if (dia >= 5 && faltan > 1) datos += `<dt class="${final < 0 ? 'menos' : 'mas'}">${signo(final, 0)}</dt><dd>a este ritmo</dd>`;
  } else datos = `<dt>${eur(r.gastado, 0)}</dt><dd>gastado</dd>`;
  const texto = r.queda < 0 ? 'de más' : esHoy ? 'te quedan' : 'ahorrado';
  const dudas = S.movs.filter(x => x.clase === 'duda').length;
  return `${cabMes()}<div class="par"><section>
    <div class="cifra"><div><span class="mut">${texto}</span><b class="${r.queda < 0 ? 'menos' : ''}">${partes(r.queda)}</b></div><dl>${datos}</dl></div>
    ${barraLimite(r)}${calendario(r)}
    ${dudas ? `<button class="dudas" data-a="dudas"><span>${dudas} por aclarar</span>${ICO.der}</button>` : ''}
    </section><section>${r.movs.length ? lista(r.movs) : '<p class="mut">Sin movimientos</p>'}</section></div>`;
}

function vMeses() {
  const ult = hoy().slice(0, 7), prim = primerMes();
  const anos = [...new Set(mesesEntre(prim, ult).map(m => m.slice(0, 4)))];
  const ms = mesesEntre(prim, ult).filter(m => m.startsWith(S.ano)).map(m => resumen(S.movs, S.viajes, S.aj, m)).filter(r => r.movs.length).reverse();
  const acum = ms.reduce((s, r) => s + r.queda, 0), suma = k => ms.reduce((s, r) => s + r[k], 0);
  const barra = r => {
    const tope = r.limite * 2, w = Math.min(1, Math.abs(r.queda) / tope) * 50;
    return `<span class="eje"><i class="${r.queda < 0 ? 'p' : 'm'} ${Math.abs(r.queda) > tope ? 'corta' : ''}" style="width:${w}%"></i></span>`;
  };
  const viajes = S.viajes.map(v => {
    const t = -S.movs.filter(m => m.fecha >= v.desde && m.fecha <= v.hasta && claseReal(m, S.viajes) === 'fuera').reduce((s, m) => s + m.importe, 0);
    return `<li><button class="fila" data-a="viaje" data-v="${v.id}"><span>${esc(v.nombre)}<em>${fecha(v.desde, { day: 'numeric', month: 'short' })} – ${fecha(v.hasta, { day: 'numeric', month: 'short' })}</em></span><span>${eur(t || 0)}</span></button></li>`;
  }).join('');
  const i = anos.indexOf(S.ano);
  return `<header><div class="mes"><button class="ico" data-a="ano" data-v="${anos[i - 1] || ''}" aria-label="Año anterior" ${i > 0 ? '' : 'disabled'}>${ICO.izq}</button><h1>${S.ano}</h1>
    <button class="ico" data-a="ano" data-v="${anos[i + 1] || ''}" aria-label="Año siguiente" ${i < anos.length - 1 ? '' : 'disabled'}>${ICO.der}</button></div>${acciones()}</header>
    <div class="par"><section><p class="total ${acum < 0 ? 'menos' : 'mas'}">${signo(acum)}<small>en el año</small></p>
    <ul class="meses">${ms.map(r => `<li><button data-a="ir" data-v="${r.mes}" class="${r.mes === ult ? 'hoy' : ''}"><span>${nombreMes(r.mes, 'short')}</span>${barra(r)}<span class="${r.queda < 0 ? 'menos' : 'mas'}">${signo(r.queda, 0)}</span></button></li>`).join('')}</ul></section>
    <section><h2>Aparte</h2><ul><li class="fila"><span>Excepcional</span><span>${eur(suma('fuera'))}</span></li><li class="fila"><span>Regalos</span><span>${signo(suma('regalos'))}</span></li><li class="fila"><span>Intereses</span><span>${signo(suma('intereses'))}</span></li></ul>
    <h2>Viajes<button class="ico" data-a="viaje-nuevo" aria-label="Añadir viaje">${ICO.mas}</button></h2><ul>${viajes}</ul></section></div>`;
}

function vGastos() {
  const r = resumen(S.movs, S.viajes, S.aj, S.mes);
  const antes = mesesEntre(primerMes(), S.mes).filter(m => m < S.mes).slice(-6).map(m => resumen(S.movs, S.viajes, S.aj, m)).filter(x => x.movs.length);
  const media = id => (antes.length ? antes.reduce((s, x) => s + (x.categorias.find(c => c.id === id)?.total || 0), 0) / antes.length : 0);
  const cs = r.categorias.filter(c => c.id !== 'amigos' || c.total > 0).map(c => ({ ...c, media: media(c.id) }));
  const vuelto = r.categorias.find(c => c.id === 'amigos' && c.total < 0);
  const max = Math.max(1, ...cs.flatMap(c => [c.total, c.media]));
  const abre = (id, movs) => (S.abierta === id ? `<ul class="dentro">${movs.map(fila).join('')}</ul>` : '');
  return `${cabMes()}<div class="par"><section><p class="total">${eur(r.gastado)}<small>gastado</small></p>
    <button class="hormiga" data-a="abrir" data-v="hormiga" aria-expanded="${S.abierta === 'hormiga'}"><span>${r.hormiga.length} gastos hormiga</span><b>${eur(r.totalHormiga)}</b></button>${abre('hormiga', r.hormiga)}
    ${vuelto ? `<button class="fila" data-a="abrir" data-v="amigos"><span>Te han devuelto</span><span class="mas">${eur(-vuelto.total)}</span></button>${abre('amigos', vuelto.movs)}` : ''}</section>
    <section>${antes.length && cs.length ? '<p class="clave">tu media</p>' : ''}${cs.map(c => `<button class="cat" data-a="abrir" data-v="${c.id}" aria-expanded="${S.abierta === c.id}"><div><span>${CATEGORIAS[c.id] || c.id}</span><span>${eur(c.total)}</span></div>
      <span class="barra"><i class="${c.media && c.total > c.media * 1.25 ? 'alta' : ''}" style="width:${Math.max(0, c.total) / max * 100}%"></i>${c.media > 0 ? `<u style="left:calc(${c.media / max * 100}% - 3px)"></u>` : ''}</span></button>${abre(c.id, c.movs)}`).join('') || '<p class="mut">Sin gastos</p>'}</section></div>`;
}

const cfgCrece = () => ({ capital: Math.max(0, Math.round(S.movs.reduce((s, m) => s + m.importe, 0))), mensual: 50, interes: 2.75, anos: 10, neto: true, ...S.aj.crece });
function vCrece() {
  const c = cfgCrece();
  const regla = (id, t, u, min, max, paso) => `<div class="regla"><label for="n-${id}">${t}</label><div data-u="${u}"><input id="n-${id}" data-c="${id}" type="number" inputmode="decimal" min="0" step="any" value="${c[id]}"></div><input type="range" aria-label="${t}" data-c="${id}" min="${min}" max="${max}" step="${paso}" value="${c[id]}"></div>`;
  return `<header><h1>Crece</h1>${acciones()}</header><div class="par"><section id="futuro">${futuro(c)}</section><section>
    ${regla('capital', 'Tengo', '€', 0, 20000, 50)}${regla('mensual', 'Añado al mes', '€', 0, 500, 5)}${regla('interes', 'Interés', '%', 0, 8, .05)}${regla('anos', 'Años', '', 1, 40, 1)}
    <label class="marca"><input id="neto" type="checkbox" ${c.neto ? 'checked' : ''}>Descontar 19 % de impuestos</label></section></div>`;
}
function futuro(c) {
  const p = crecer(c), f = p.at(-1), max = Math.max(1, f.total);
  return `<p class="total">${eur(f.total, 0)}</p><div class="reparto"><div><span style="--c:var(--ink)">pones tú</span><b>${eur(f.puesto, 0)}</b></div><div><span style="--c:var(--oro)">interés</span><b>${signo(f.total - f.puesto, 0)}</b></div></div>
    <div class="torre" aria-hidden="true">${p.map(x => `<i><u style="height:${(x.total - x.puesto) / max * 100}%"></u><s style="height:${x.puesto / max * 100}%"></s></i>`).join('')}</div>`;
}

function vEntrada() {
  return `<div class="entrada">${monedas(15, 20)}<h1>Finanzas</h1><form id="entrar"><label class="campo">Correo<input id="correo" type="email" autocomplete="username" required></label>
    <label class="campo">Contraseña<input id="clave" type="password" autocomplete="current-password" minlength="8" required></label>
    <button class="boton">Entrar</button></form></div>`;
}
const vVacio = () => `<header><h1>Finanzas</h1></header><div class="vacio">${monedas(20, 20)}<p>Sube tu extracto de Trade Republic</p><button class="boton" data-a="subir">Elegir PDF o CSV</button></div>`;

function vAjustes() {
  const ult = S.movs[0]?.fecha;
  return `<header><h1>Ajustes</h1><button class="ico" data-a="cerrar-ajustes" aria-label="Cerrar">${ICO.cerrar}</button></header><div class="ajustes">
    <button class="boton ancho" data-a="subir">Subir extracto</button><p class="mut centro">último movimiento, ${fecha(ult, { day: 'numeric', month: 'long' })}</p>
    <label class="linea"><span>Límite al mes</span><span><input id="a-limite" type="number" inputmode="decimal" min="1" step="any" value="${limiteDe(S.aj, hoy().slice(0, 7))}"> €</span></label>
    <label class="linea"><span>Paga</span><span><input id="a-paga" type="number" inputmode="decimal" min="0" step="any" value="${S.aj.paga}"> €</span></label>
    <button class="linea" data-a="salir">Cerrar sesión</button></div>`;
}

const VISTAS = { ajustes: vAjustes, mes: vMes, meses: vMeses, gastos: vGastos, crece: vCrece };
let vistaPrevia;
function pintar() {
  const v = VISTAS[location.hash.slice(1)] ? location.hash.slice(1) : 'mes';
  nav.hidden = !S.movs.length;
  app.innerHTML = S.movs.length ? VISTAS[v]() : vVacio();
  nav.querySelectorAll('a').forEach(a => (a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (v !== vistaPrevia) { scrollTo(0, 0); if (v !== 'ajustes') S.volver = v; }
  vistaPrevia = v;
}

/* Hojas */
function abrirHoja(h) {
  hoja.innerHTML = `<div class="asa"><button class="ico" data-a="cerrar" aria-label="Cerrar">${ICO.cerrar}</button></div>${h}`;
  hoja.style.transform = '';
  if (!hoja.open) hoja.showModal();
  hoja.focus(); hoja.scrollTop = 0;
}
// Arrastrar hacia abajo para cerrar.
let y0 = null;
hoja.addEventListener('touchstart', e => { y0 = hoja.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
hoja.addEventListener('touchmove', e => { if (y0 !== null) hoja.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - y0)}px)`; }, { passive: true });
hoja.addEventListener('touchend', e => {
  if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) hoja.close();
  hoja.style.transform = ''; y0 = null;
});
const chips = (a, ops, sel) => `<div class="chips">${ops.map(([k, t]) => `<button data-a="${a}" data-v="${k}" aria-pressed="${k === sel}">${t}</button>`).join('')}</div>`;
const ficha = m => `<div class="ficha"><span>${esc(bonito(m.concepto))}</span><b class="${m.importe > 0 ? 'mas' : ''}">${signo(m.importe)}</b></div><p>${fecha(m.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>`;

function hojaMov(id) {
  const m = S.movs.find(x => x.id === id);
  if (!m) return;
  hoja.dataset.mov = id;
  const real = claseReal(m, S.viajes);
  const clases = m.tipo === 'tarjeta' ? ['dia', 'fuera'] : m.importe > 0 ? ['dia', 'fuera', 'paga', 'regalo', 'prestamo', 'traspaso'] : ['dia', 'fuera', 'prestamo', 'traspaso'];
  abrirHoja(ficha(m) + (m.tipo === 'interes' || m.tipo === 'inversion' ? '' : chips('clase', clases.map(k => [k, CLASES[k]]), real)) +
    (m.tipo === 'tarjeta' ? chips('cat', Object.entries(CATEGORIAS).filter(([k]) => k !== 'amigos'), m.categoria) : ''));
}
function siguienteDuda() {
  const l = S.movs.filter(m => m.clase === 'duda' && !S.saltadas.has(m.id));
  if (!l.length) { S.saltadas.clear(); hoja.close(); return; }
  const m = l[0], ent = m.importe > 0;
  hoja.dataset.mov = m.id;
  const ops = ent ? [['dia', 'Me devuelven'], ['regalo', 'Regalo'], ['prestamo', 'Préstamo'], ['traspaso', 'Traspaso mío']] : [['dia', 'Gasto'], ['fuera', 'Excepcional'], ['prestamo', 'Devuelvo deuda'], ['traspaso', 'Traspaso mío']];
  abrirHoja(ficha(m) + `<div class="respuestas">${ops.map(([k, t]) => `<button class="boton claro" data-a="responder" data-v="${k}">${t}</button>`).join('')}</div><div class="pie"><button data-a="saltar">Saltar</button><span class="mut">quedan ${l.length}</span></div>`);
}
const hojaViaje = v => abrirHoja(v
  ? `<div class="ficha"><span>${esc(v.nombre)}</span></div><p>${fecha(v.desde, { day: 'numeric', month: 'long' })} – ${fecha(v.hasta, { day: 'numeric', month: 'long', year: 'numeric' })}</p><ul>${S.movs.filter(m => m.fecha >= v.desde && m.fecha <= v.hasta).map(m => ({ ...m, real: claseReal(m, S.viajes) })).filter(m => m.real === 'fuera').map(fila).join('')}</ul><div class="pie"><button data-a="viaje-borrar" data-v="${v.id}">Quitar viaje</button></div>`
  : `<form id="viaje"><label class="campo">Viaje<input id="v-nombre" required maxlength="40"></label><div class="dos"><label class="campo">Desde<input id="v-desde" type="date" required></label><label class="campo">Hasta<input id="v-hasta" type="date" required></label></div><button class="boton">Añadir</button></form>`);
/* Importar */
async function importar(f) {
  avisar('Leyendo…');
  const { filas, titular } = await leerArchivo(f);
  if (!filas.length) throw new Error('No hay movimientos en ese archivo');
  if (titular && !S.aj.titular) await guardarAj({ titular });
  const { nuevos, enlazar } = separarNuevos(S.movs, filas);
  const pagas = new Set(S.movs.filter(m => m.clase === 'paga').map(m => m.fecha.slice(0, 7)));
  const base = S.movs.reduce((n, m) => Math.max(n, m.orden), 0);
  await db.insertar(nuevos.map((m, i) => ({ ...m, orden: base + i + 1, clase: claseDe(m, S.aj, pagas), categoria: categoriaDe(m, S.aj.categorias) })));
  await db.enlazar(enlazar);
  await recargar();
  location.hash = 'mes';
  avisar(nuevos.length ? `${nuevos.length} ${nuevos.length === 1 ? 'movimiento nuevo' : 'movimientos nuevos'}` : 'Ya estaba todo');
}

/* Acciones */
const ACC = {
  subir: () => archivo.click(),
  cerrar: () => hoja.close(),
  'cerrar-ajustes': () => { location.hash = S.volver || 'mes'; },
  dia: v => document.getElementById('d-' + v)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'center' }),
  mes: v => { const d = new Date(S.mes + '-15T12:00'); d.setMonth(d.getMonth() + +v); S.mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; S.abierta = null; pintar(); },
  ano: v => { S.ano = v; pintar(); },
  ir: v => { S.mes = v; location.hash = 'mes'; },
  abrir: v => { S.abierta = S.abierta === v ? null : v; pintar(); },
  mov: hojaMov,
  dudas: siguienteDuda,
  saltar: () => { S.saltadas.add(hoja.dataset.mov); siguienteDuda(); },
  async responder(v) {
    const m = S.movs.find(x => x.id === hoja.dataset.mov);
    await db.cambiar([m.id], { clase: v, manual: true });
    Object.assign(m, { clase: v, manual: true }); pintar(); siguienteDuda();
  },
  async clase(v) {
    const m = S.movs.find(x => x.id === hoja.dataset.mov);
    await db.cambiar([m.id], { clase: v, manual: true });
    Object.assign(m, { clase: v, manual: true }); pintar(); hojaMov(m.id);
  },
  async cat(v) {
    const m = S.movs.find(x => x.id === hoja.dataset.mov), k = norma(m.concepto);
    const iguales = S.movs.filter(x => x.tipo === 'tarjeta' && norma(x.concepto) === k);
    await db.cambiar(iguales.map(x => x.id), { categoria: v });
    await guardarAj({ categorias: { ...S.aj.categorias, [k]: v } });
    iguales.forEach(x => (x.categoria = v)); pintar(); hojaMov(m.id);
    if (iguales.length > 1) avisar(`Cambiado en ${iguales.length} movimientos`);
  },
  viaje: v => hojaViaje(S.viajes.find(x => x.id === v)),
  'viaje-nuevo': () => hojaViaje(),
  async 'viaje-borrar'(v) { await db.borrarViaje(v); hoja.close(); await recargar(); },
  async salir() { await db.salir(); location.reload(); },
};
document.addEventListener('click', e => {
  if (e.target === hoja) return hoja.close();
  const b = e.target.closest('[data-a]');
  if (b) intentar(() => ACC[b.dataset.a](b.dataset.v));
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const id = e.target.id, v = s => $(s).value.trim(), boton = e.submitter;
  if (boton) boton.disabled = true;
  intentar(async () => {
    if (id === 'entrar') {
      const correo = v('#correo'), clave = $('#clave').value;
      try {
        await db.entrar(correo, clave);
        navigator.storage?.persist?.();
      } catch (x) {
        throw new Error({ invalid_credentials: 'Correo o contraseña incorrectos', email_not_confirmed: 'Confirma antes el correo que te enviamos' }[x.code] || x.message);
      }
      await recargar();
    }
    if (id === 'viaje') {
      const desde = v('#v-desde'), hasta = v('#v-hasta');
      if (hasta < desde) throw new Error('La vuelta es anterior a la ida');
      await db.crearViaje({ nombre: v('#v-nombre'), desde, hasta }); hoja.close(); await recargar();
    }
  }).finally(() => { if (boton) boton.disabled = false; });
});
app.addEventListener('change', e => {
  const id = e.target.id, valor = +e.target.value;
  if (id === 'a-limite' && valor > 0) {
    const mes = hoy().slice(0, 7);
    intentar(() => guardarAj({ limites: [...S.aj.limites.filter(l => l.desde < mes), { desde: mes, valor }] }).then(() => avisar('Guardado')));
  }
  if (id === 'a-paga' && valor >= 0) intentar(() => guardarAj({ paga: valor }).then(() => avisar('Guardado')));
});
archivo.addEventListener('change', () => { const f = archivo.files[0]; archivo.value = ''; if (f) intentar(() => importar(f)); });

let relojCrece;
document.addEventListener('input', e => {
  const k = e.target.dataset.c;
  if (!k && e.target.id !== 'neto') return;
  const c = { ...cfgCrece(), [k || 'neto']: k ? Math.min(k === 'anos' ? 60 : 1e7, Math.max(0, +e.target.value || 0)) : e.target.checked };
  if (k === 'anos') c.anos = Math.max(1, Math.round(c.anos));
  S.aj.crece = c;
  if (k) app.querySelectorAll(`[data-c="${k}"]`).forEach(x => { if (x !== e.target) x.value = c[k]; });
  $('#futuro').innerHTML = futuro(c);
  clearTimeout(relojCrece); relojCrece = setTimeout(() => intentar(() => guardarAj({ crece: c })), 800);
});
addEventListener('hashchange', () => { S.abierta = null; pintar(); });

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try {
    if (!await db.sesion()) { app.innerHTML = vEntrada(); return; }
    await recargar();
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="vacio"><p>No se han podido cargar tus datos</p><button class="boton" data-a="reintentar">Reintentar</button></div>';
  }
})();
ACC.reintentar = () => location.reload();
