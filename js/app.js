import * as db from './db.js?v=2026-12-30.1';
import { leerArchivo } from './importar.js?v=2026-12-30.1';
import { tareas, candidatos, comprasDe, neto, comercio, otrasVeces, buscarBizum } from './afinar.js?v=2026-12-30.1';
import { VERSION } from './version.js?v=2026-12-30.1';
import { CATEGORIAS, APARTE, norma, categoriaDe, claseDe, sugerida, agrupar, resumen, mesesEntre, crecer, separarNuevos, limiteDe, evolucion, mediaGuardada, agruparSitios, tendencia, momentos, juntar, efectivos, delAno, mayores, NO_CUENTA, sitio } from './calculo.js?v=2026-12-30.1';

const $ = s => document.querySelector(s);
const app = $('#app'), nav = $('#nav'), hoja = $('#hoja'), archivo = $('#archivo');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const eur = (n, dec = 2) => n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' }) + ' €';
const signo = (n, dec = 2) => (n > 0 ? '+' : n < 0 ? '−' : '') + eur(Math.abs(n), dec);
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fecha = (f, o) => new Date(f + 'T12:00').toLocaleDateString('es-ES', o);
const nombreMes = (m, largo = 'long') => fecha(m + '-01', { month: largo }).replace('.', '');
const DEFECTO = { paga: 200, limites: [{ desde: '2000-01', valor: 200 }], categorias: {}, titular: '' };

const S = { movs: [], aj: { ...DEFECTO }, mes: hoy().slice(0, 7), ano: hoy().slice(0, 4), abierta: null, ver: 'total', historia: false, grandes: null, muchos: 20, periodo: 'mes', todas: false, lista: false, conservar: false, anoCrece: null, tramo: 'futuro', queso: false, trozo: null, juntos: null, sitio: null, tipo: 'cotidiano', busca: '', irA: null };

const ICO = {
  izq: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', der: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  ajustes: '<svg viewBox="0 0 24 24"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>',
  lista: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
  queso: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6"/></svg>', barras: '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h11M4 17h6"/></svg>',
  refrescar: '<svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9"/><path d="M19.5 4.5V9H15"/></svg>',
  cerrar: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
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
  S.sesion = true;
  const d = await db.cargar();
  S.movs = d.movs; S.aj = { ...DEFECTO, ...d.ajustes };
  pintar();
}
const guardarAj = async c => { S.aj = { ...S.aj, ...c }; await db.guardarAjustes(S.aj); };

/* Piezas */
// Lo anterior a esta fecha se guarda, para no duplicarlo al subir un extracto, pero no se enseña.
const visibles = () => S.movs.filter(m => m.fecha >= (S.aj.desde || ''));
const primerMes = () => S.aj.inicio || S.movs.reduce((a, m) => (m.fecha < a ? m.fecha : a), hoy()).slice(0, 7);
const cabAno = (extra = '') => {
  const p = +primerMes().slice(0, 4), u = +hoy().slice(0, 4), a = +S.ano;
  return `<header><div class="mes"><button class="ico" data-a="ano" data-v="${a - 1}" aria-label="Año anterior" ${a <= p ? 'disabled' : ''}>${ICO.izq}</button><h1>${a}</h1>
    <button class="ico" data-a="ano" data-v="${a + 1}" aria-label="Año siguiente" ${a >= u ? 'disabled' : ''}>${ICO.der}</button></div>${extra}${acciones()}</header>`;
};
const cabMes = (extra = '') => {
  const ult = hoy().slice(0, 7), otro = S.mes.slice(0, 4) !== ult.slice(0, 4);
  return `<header><div class="mes"><button class="ico" data-a="mes" data-v="-1" aria-label="Mes anterior" ${S.mes <= primerMes() ? 'disabled' : ''}>${ICO.izq}</button>
    <h1>${nombreMes(S.mes)}${otro ? ' ' + S.mes.slice(2, 4) : ''}</h1><button class="ico" data-a="mes" data-v="1" aria-label="Mes siguiente" ${S.mes >= ult ? 'disabled' : ''}>${ICO.der}</button></div>${extra}${acciones()}</header>`;
};
const modoAfinar = si => `<button class="modo-af" role="switch" aria-checked="${si}" data-a="modo">Modo afinar<i></i></button>`;
const acciones = () => `${modoAfinar(false)}<button class="ico refrescar" data-a="refrescar" aria-label="Actualizar">${ICO.refrescar}</button><a class="ico" href="#ajustes" aria-label="Ajustes">${ICO.ajustes}</a>`;

const logo = () => '<svg class="logo" viewBox="20 20 67 59" aria-hidden="true"><path fill="currentColor" d="M50.6 77Q43.9 77 38.6 73.5Q33.3 70.1 30.4 64Q27.4 57.9 27.4 50Q27.4 42.1 30.4 36Q33.3 29.9 38.6 26.5Q43.8 23 50.5 23Q55.2 23 59.1 24.8Q63.1 26.7 66.1 29.9Q69.1 33.2 70.6 37.5L61.7 41Q60.7 38.4 59 36.5Q57.3 34.5 55.1 33.4Q53 32.3 50.5 32.3Q46.8 32.3 44 34.6Q41.1 36.9 39.5 40.8Q37.9 44.8 37.9 50Q37.9 55.1 39.5 59.2Q41.2 63.2 44.1 65.4Q47 67.7 50.7 67.7Q53.3 67.7 55.5 66.5Q57.6 65.4 59.2 63.3Q60.8 61.3 61.8 58.6L70.9 62Q69.2 66.4 66.2 69.8Q63.2 73.2 59.3 75.1Q55.3 77 50.6 77ZM21.9 57V51.8H56V57ZM21.9 48.2V43H56V48.2Z"/><circle cx="78.5" cy="28.3" r="6.8" fill="var(--oro)"/></svg>';

// Lo gastado sobre el límite. Al pasarse, la barra desaparece y queda solo la cifra.
const barraLimite = r => (r.queda < 0 ? '' : `<div class="limite"><span class="tira"><i style="width:${Math.max(0, r.gastado) / r.limite * 100}%"></i></span><p><span>${eur(r.gastado)} gastados</span><span>de ${eur(r.limite, 0)}</span></p></div>`);
const partes = n => { const [e, d] = eur(Math.abs(n)).split(','); return `${e}<small>,${d}</small>`; };

// El concepto que ella escribe manda sobre el nombre del banco.
// Un sitio puede tener nombre propio para todas las veces: "Aleph 70" es "Copistería".
const apodo = m => (m.tipo === 'tarjeta' && S.aj.nombres?.[sitio(m.concepto)]) || '';
const nombre = m => m.nota || apodo(m) || bonito(m.concepto);
const etiqueta = m => (m.tipo === 'interes' ? '' : m.clase === 'prestamo' ? 'préstamo' : APARTE.has(m.clase) ? 'excepcional' : { paga: 'paga', traspaso: 'entre mis cuentas', inversion: 'inversión' }[m.clase] || '');
// Lo devuelto se llama solo: basta con poner nombre a la compra.
const deQue = m => { const c = S.movs.find(x => x.id === m.va_con); return c ? `de ${nombre(c)}` : ''; };
const fila = (m, conDia, sinEtiqueta) => `<li><button class="fila ${m.clase === 'dia' ? '' : 'fueras'}" data-a="mov" data-v="${m.id}"><span>${esc(nombre(m))}${conDia === true ? `<em>${fecha(m.fecha, { day: 'numeric', month: 'short' })}</em>` : ''}${m.entero ? `<em>de ${eur(-m.entero)}</em>` : ''}${m.afinar ? '<em>por afinar</em>' : ''}${m.va_con ? `<em>${esc(deQue(m))}</em>` : ''}${!sinEtiqueta && etiqueta(m) ? `<em>${etiqueta(m)}</em>` : ''}</span><span class="${conDia ? (m.importe > 0 ? 'entra' : 'sale') : m.clase === 'dia' && m.importe > 0 ? 'mas' : ''}">${conDia ? signo(m.importe) : (m.importe > 0 ? '+' : '') + eur(Math.abs(m.importe))}</span></button></li>`;
const bonito = s => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.*(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s);

const opciones = (a, ops, sel) => `<div class="opciones">${ops.map(([k, t]) => `<button data-a="${a}" data-v="${k}" aria-pressed="${k === sel}">${t}</button>`).join('')}</div>`;

/* Vistas */
function balance(l) {
  const e = l.reduce((s, m) => s + Math.max(0, m.importe), 0), g = l.reduce((s, m) => s + Math.max(0, -m.importe), 0), max = Math.max(e, g, 1);
  return `<button class="balance" data-a="lista" aria-expanded="false">${[['Ingresos', e, 'be'], ['Gastos', g, 'bs']].map(([t, n, c]) => `<span><span>${t}</span><span>${eur(n, 0)}</span></span><i class="${c}" style="width:${Math.max(1, n / max * 100)}%"></i>`).join('')}</button>`;
}
function vMes() {
  const r = resumen(S.ef, S.aj, S.mes), pend = S.movs.filter(sugerida), p = pend[0];
  const porTamano = l => [...l].sort((a, b) => Math.abs(b.importe) - Math.abs(a.importe));
  const todo = porTamano(r.movs.filter(x => !NO_CUENTA.has(x.clase)));
  const linea = (a, v, t, n, abierta, movs) => `<button class="linea2" data-a="${a}" data-v="${v}" aria-expanded="${abierta}"><span>${t}</span><span>${n}${ICO.der}</span></button>
    ${abierta ? `<ul class="suave">${porTamano(movs).map(m => fila(m, true, v === 'aparte')).join('') || '<li class="mut">Nada este mes</li>'}</ul>` : ''}`;
  return `${cabMes()}${tocaRenovar() ? `<button class="renovar" data-a="banco"><span>${diasPermiso() < 0 ? 'El banco ya no se lee' : 'El permiso del banco caduca pronto'}</span><b>Renovar</b></button>` : ''}<section class="ahora">
    <p class="cab"><span>Cotidiano</span><span>${eur(r.gastado, 0).replace(' €', '')} de ${eur(r.limite, 0)}</span></p>
    <p class="cifra ${r.queda < 0 ? 'menos' : ''}">${r.queda < 0 ? '−' : ''}${partes(r.queda)}</p>
    ${r.queda < 0 ? '' : `<span class="tira"><i style="width:${Math.min(1, Math.max(0, r.gastado) / r.limite) * 100}%"></i></span>`}
    ${p ? `<div class="pregunta"><div><button data-a="mov" data-v="${p.id}"><b>${esc(nombre(p))}</b><span>${signo(p.importe)}, ${fecha(p.fecha, { day: 'numeric', month: 'short' })}</span></button>${pend.length > 1 ? `<span class="mut">1 de ${pend.length}</span>` : ''}</div>
      <p>¿Es excepcional?</p><div class="dos"><button class="boton claro" data-a="excepcion" data-v="no" data-id="${p.id}">No, cotidiano</button><button class="boton" data-a="excepcion" data-v="si" data-id="${p.id}">Sí</button></div>${p.tipo === 'banco' ? `<button class="propio" data-a="excepcion" data-v="traspaso" data-id="${p.id}">Es entre mis cuentas</button>` : ''}</div>` : ''}
    <div class="lineas">${linea('abrir', 'aparte', 'Excepcional', signo(r.aparte), S.abierta === 'aparte', r.movsAparte)}
    ${r.ajuste ? `<p class="linea2"><span>${r.paga ? 'Diferencia con la paga' : 'Sin paga'}</span><span>${signo(r.ajuste)}</span></p>` : ''}
    <p class="linea2 fuerte"><span>Total</span><span>${signo(r.total)}</span></p>
    ${S.lista || !todo.length ? linea('lista', '', 'Gastos e ingresos', '', S.lista, todo) : balance(todo)}</div></section>
    ${S.lista || S.mes !== hoy().slice(0, 7) ? '' : `<ul class="ultimos" aria-label="Últimos movimientos">${S.movs.slice(0, 3).map(m => `<li><button data-a="mov" data-v="${m.id}"><span>${esc(nombre(m))}</span><span>${signo(m.importe)}</span></button></li>`).join('')}</ul>`}
    ${S.lista ? '' : `<button class="burbuja" data-a="movimientos" aria-label="Todos los movimientos">${ICO.lista}</button>`}`;
}

function vMovimientos() {
  return `<header><h1>Movimientos</h1><button class="ico" data-a="volver" aria-label="Cerrar">${ICO.cerrar}</button></header>
    <div class="buscar"><input id="busca" type="search" placeholder="Nombre o importe" aria-label="Buscar por nombre o importe" value="${esc(S.busca)}" autocomplete="off"><label><span>Ir a un día</span><input id="ir-dia" type="date" min="${visibles().at(-1).fecha}" max="${S.movs[0].fecha}"></label></div><div id="lista">${listado()}</div>`;
}
// "45" encuentra 45,00 y 45,80; "45,8" solo 45,80. Vale coma o punto.
function porImporte(t) {
  const x = t.trim().replace(/[€\s+−-]/g, '').replace(/^(\d+)\.(\d{1,2})$/, '$1,$2').replace(/\.(?=\d{3})/g, '');
  if (!/^\d+(,\d{0,2})?$/.test(x)) return null;
  const [e, d] = x.split(',');
  return m => { const [a, b] = Math.abs(m.importe).toFixed(2).split('.'); return a === String(+e) && b.startsWith(d || ''); };
}
function listado() {
  const num = porImporte(S.busca);
  const q = norma(S.busca), hay = q || num;
  const l = hay ? S.movs.filter(m => num?.(m) || q && (norma(m.concepto).includes(q) || norma(m.nota || apodo(m)).includes(q))).filter(m => m.fecha >= (S.aj.desde || '')) : visibles();
  let dia = '', mes = '';
  return `<ul>${l.map(m => {
    let h = '';
    if (m.fecha.slice(0, 7) !== mes) { mes = m.fecha.slice(0, 7); h += `<li class="cabmes" id="m-${mes}">${nombreMes(mes)} ${mes.slice(0, 4)}</li>`; }
    if (m.fecha !== dia) { dia = m.fecha; h += `<li class="dia" id="d-${dia}" data-f="${dia}">${fecha(dia, { weekday: 'long', day: 'numeric' })}</li>`; }
    return h + (hay ? fila(m).replace('</li>', `<button class="ver" data-a="ver-mov" data-v="${m.id}">Ver</button></li>`).replace('<li>', '<li class="res">') : fila(m));
  }).join('') || '<li class="mut">Nada con ese nombre o importe</li>'}</ul>`;
}

function vMeses() {
  const todo = S.historia, dentro = m => todo || m.startsWith(S.ano);
  const ms = mesesEntre(primerMes(), hoy().slice(0, 7)).filter(dentro).map(m => resumen(S.ef, S.aj, m)).filter(r => r.movs.length);
  const suma = k => ms.reduce((s, r) => s + r[k], 0), k = S.ver;
  const abs = ms.map(r => Math.abs(r[k])).sort((a, b) => a - b), tope = Math.max(50, Math.min(abs.at(-1) || 0, (abs[Math.floor(abs.length / 2)] || 0) * 4));
  // Con un solo año, "Todo" diría lo mismo.
  const cual = primerMes().slice(0, 4) < hoy().slice(0, 4) ? opciones('historia', [['ano', 'Año'], ['todo', 'Todo']], todo ? 'todo' : 'ano') : '';
  const movs = ms.flatMap(r => r.movs).filter(m => k === 'total' || (k === 'dia' ? m.clase === 'dia' : APARTE.has(m.clase)));
  return `${todo ? `<header><h1>Todo</h1>${cual}${acciones()}</header>` : cabAno(cual)}<div class="tres">${[['dia', 'Cotidiano'], ['aparte', 'Excepcional'], ['total', 'Total']].map(([id, t]) => `<button data-a="ver" data-v="${id}" aria-pressed="${id === k}"><span>${t}</span><b class="${suma(id) < 0 ? 'menos' : 'mas'}">${signo(suma(id), 0)}</b></button>`).join('')}</div>
    <ul class="meses">${ms.map(r => `<li><button data-a="ir" data-v="${r.mes}"><span>${nombreMes(r.mes, 'short')}${todo && r.mes.slice(0, 4) !== hoy().slice(0, 4) ? ` ${r.mes.slice(2, 4)}` : ''}</span><span class="eje"><i class="${r[k] < 0 ? 'p' : 'm'} ${Math.abs(r[k]) > tope ? 'corta' : ''}" style="width:${Math.min(1, Math.abs(r[k]) / tope) * 50}%"></i></span><span class="${r[k] < 0 ? 'menos' : 'mas'}">${signo(r[k], 0)}</span></button></li>`).join('')}</ul>${grandes(movs)}`;
}
// Ingresos y gastos más grandes. Cada barra abre su lista.
function grandes(movs) {
  const l = { in: mayores(movs, 1), out: mayores(movs, -1) }, t = x => Math.abs(x.reduce((s, m) => s + m.importe, 0)), max = Math.max(t(l.in), t(l.out), 1);
  const una = m => (m.junto ? `<li><button class="fila" data-a="sitio" data-v="${m.id}" aria-expanded="${S.sitio === m.id}"><span>${m.junto === 'paga' ? 'Paga' : 'Intereses'}<em>×${m.movs.length}</em></span><span class="entra">${signo(m.importe)}</span></button>${S.sitio === m.id ? `<ul class="sub">${m.movs.map(x => fila(x, true, true)).join('')}</ul>` : ''}</li>` : fila(m, true, true));
  return `<div class="grandes">${[['in', 'Ingresos', 'be'], ['out', 'Gastos', 'bs']].map(([id, n, c]) => (!l[id].length ? '' : `<button class="balance" data-a="grandes" data-v="${id}" aria-expanded="${S.grandes === id}"><span><span>${n}</span><span>${eur(t(l[id]), 0)}</span></span><i class="${c}" style="width:${Math.max(1, t(l[id]) / max * 100)}%"></i></button>
    ${S.grandes === id ? `<ul class="suave">${l[id].slice(0, S.muchos).map(una).join('')}${l[id].length > S.muchos ? `<li><button class="mas-cat" data-a="muchos">Ver más</button></li>` : ''}</ul>` : ''}`)).join('')}</div>`;
}

const TONOS = ['var(--oro)', 'var(--ink)', '#e08a62', '#5f9280', '#8db2c7', '#b3a3d3', 'light-dark(#d3d3ce,#4a4b51)'];
function trozos(cs) {
  const l = cs.length > 7 ? [...cs.slice(0, 6), { id: 'resto', total: cs.slice(6).reduce((s, c) => s + c.total, 0), movs: cs.slice(6).flatMap(c => c.movs) }] : cs, t = l.reduce((s, c) => s + c.total, 0);
  let ini = 0;
  return l.map((c, i) => { const p = c.total / t * 100, x = { ...c, p, ini, tono: TONOS[i], nombre: c.id === 'amigos' ? 'Transferencias' : CATEGORIAS[c.id] || 'El resto' }; ini += p; return x; });
}
function quesito(cs, total, listado) {
  const l = trozos(cs), sel = l.find(c => c.id === S.trozo);
  S.queso = l;
  return `<div class="queso"><svg viewBox="0 0 100 100" role="img" aria-label="${l.map(c => `${c.nombre} ${Math.round(c.p)} %`).join(', ')}">${l.map(c =>
    `<circle cx="50" cy="50" r="39" pathLength="100" fill="none" stroke="${c.tono}" stroke-width="${c === sel ? 17 : 12}" stroke-dasharray="${Math.max(.3, c.p - (l.length > 1 ? .7 : 0))} 100" stroke-dashoffset="${-c.ini}"/>`).join('')}</svg>
    <p>${sel ? `<b>${Math.round(sel.p)} %</b><span>${sel.nombre}</span><span class="mut">${eur(sel.total, 0)}</span>` : `<b>${eur(total, 0)}</b>`}</p></div>${sel ? listado(sel.movs) : ''}`;
}
document.addEventListener('click', e => {
  const q = e.target.closest?.('.queso');
  if (!q || !Array.isArray(S.queso)) return;
  const c = q.getBoundingClientRect(), x = e.clientX - c.left - c.width / 2, y = e.clientY - c.top - c.height / 2;
  const p = ((Math.atan2(x, -y) / Math.PI * 50) + 100) % 100;
  const id = Math.hypot(x, y) < c.width * .28 ? null : S.queso.find(t => p >= t.ini && p < t.ini + t.p)?.id;
  S.trozo = id === S.trozo ? null : id; S.sitio = null; pintar();
});

function vGastos() {
  const ano = S.periodo === 'ano';
  const r = ano ? agrupar(delAno(S.ef, S.ano, primerMes())) : resumen(S.ef, S.aj, S.mes);
  const exc = S.tipo === 'excepcional', lista = exc ? r.excepciones.categorias : r.categorias;
  const antes = ano || exc ? [] : mesesEntre(primerMes(), S.mes).filter(m => m < S.mes).slice(-6).map(m => resumen(S.ef, S.aj, m)).filter(x => x.movs.length);
  const media = id => (antes.length ? antes.reduce((s, x) => s + (x.categorias.find(c => c.id === id)?.total || 0), 0) / antes.length : 0);
  // Los bizums restan en el total, pero no se enseñan como categoría.
  const cs = lista.filter(c => c.total > 0 && (exc || c.id !== 'amigos')).map(c => ({ ...c, media: media(c.id) })), corta = S.todas ? cs : cs.slice(0, 5);
  // Lo que hace que las categorías no sumen el total se dice aparte.
  const sinRepartir = lista.filter(c => !cs.some(x => x.id === c.id) && Math.abs(c.total) >= .005);
  const max = Math.max(1, ...cs.flatMap(c => [c.total, c.media]));
  const juntos = S.juntos ?? ano;
  const suelto = l => [...l].sort((a, b) => a.importe - b.importe).map(m => fila(m, true, true)).join('');
  const listado = movs => `<ul class="suave">${movs.length > 1 ? `<li class="modo"><button data-a="juntar">${juntos ? 'Separar' : 'Agrupar'}</button></li>` : ''}${juntos ? agruparSitios(movs).map(g => (g.movs.length === 1 ? suelto(g.movs)
    : `<li><button class="fila" data-a="sitio" data-v="${esc(g.id)}" aria-expanded="${S.sitio === g.id}"><span>${esc(apodo(g.movs[0]) || bonito(g.id))}<em>×${g.movs.length}</em></span><span class="${g.total > 0 ? 'entra' : 'sale'}">${signo(g.total)}</span></button>${S.sitio === g.id ? `<ul class="sub">${suelto(g.movs)}</ul>` : ''}</li>`)).join('') : suelto(movs)}</ul>`;
  const abre = (id, movs) => (S.abierta === id ? listado(movs) : '');
  const cual = opciones('periodo', [['mes', 'Mes'], ['ano', 'Año']], S.periodo);
  return `${ano ? cabAno(cual) : cabMes(cual)}<section class="gastos">
    <div class="tres dosc conq">${[['cotidiano', 'Cotidiano', r.gastado], ['excepcional', 'Excepcional', r.excepciones.total]].map(([k, t, n]) => `<button data-a="tipo" data-v="${k}" aria-pressed="${k === S.tipo}"><span>${t}</span><b>${eur(n, 0)}</b></button>`).join('')}<button class="ico" data-a="queso" aria-label="${S.queso ? 'Ver barras' : 'Ver quesito'}">${S.queso ? ICO.barras : ICO.queso}</button></div>
    ${S.queso && cs.length ? quesito(cs, exc ? r.excepciones.total : r.gastado, listado) : `${corta.map(c => `<button class="cat" data-a="abrir" data-v="${c.id}" aria-expanded="${S.abierta === c.id}"><div><span>${c.id === 'amigos' ? 'Transferencias' : CATEGORIAS[c.id] || c.id}</span><span>${eur(c.total, 0)}</span></div>
      <span class="barra"><i style="width:${c.total / max * 100}%"></i>${c.media > 0 ? `<u style="left:${Math.min(99.5, c.media / max * 100)}%"></u>` : ''}</span></button>${abre(c.id, c.movs)}`).join('') || '<p class="mut">Sin gastos</p>'}
    ${cs.length > 5 ? `<button class="mas-cat" data-a="todas">${S.todas ? 'Ver menos' : `Ver ${cs.length - 5} más`}</button>` : ''}
    ${sinRepartir.length ? `<button class="linea2 hormigas" data-a="abrir" data-v="bizums" aria-expanded="${S.abierta === 'bizums'}"><span>Bizums sin repartir</span><span>${signo(-sinRepartir.reduce((s, c) => s + c.total, 0), 0)}${ICO.der}</span></button>${abre('bizums', sinRepartir.flatMap(c => c.movs))}` : ''}
    ${exc || !r.hormiga.length ? '' : `<button class="linea2 hormigas" data-a="abrir" data-v="hormiga" aria-expanded="${S.abierta === 'hormiga'}"><span>${r.hormiga.length} gastos hormiga</span><span>${eur(r.totalHormiga, 0)}${ICO.der}</span></button>${abre('hormiga', r.hormiga)}`}`}</section>`;
}

const cfgCrece = () => ({ capital: Math.max(0, Math.round(S.movs.reduce((s, m) => s + m.importe, 0))), mensual: 50, interes: 2.75, anos: 10, neto: true, ...S.aj.crece });
const mediaMes = () => Math.max(0, Math.round(mediaGuardada(S.movs, primerMes() + '-01', hoy())));
// Lo de hoy: el mismo saldo que enseña "Hasta hoy", lo que guarda de media y el interés de Trade Republic.
const deHoy = () => ({ capital: Math.round(evolucion(S.movs, S.aj, S.aj.desde || primerMes() + '-01', hoy()).at(-1).valor), mensual: mediaMes(), interes: 2.75 });
const esDeHoy = c => Object.entries(deHoy()).every(([k, v]) => c[k] === v);

function vHastaHoy() {
  const l = evolucion(S.movs, S.aj, S.aj.desde || primerMes() + '-01', hoy());
  let min = Math.min(...l.map(p => p.valor)), max = Math.max(...l.map(p => p.valor));
  const aire = Math.max(20, (max - min) * .08); min -= aire; max += aire;
  const X = i => i / Math.max(1, l.length - 1) * 100, Y = v => (max - v) / (max - min) * 100;
  const d = l.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(p.valor).toFixed(2)}`).join('');
  const meses = l.map((p, i) => [p, i]).filter(([p]) => p.fecha.endsWith('-01')), salto = Math.ceil(meses.length / 12);
  const t = tendencia(l);
  S.linea = { l, X, Y, t };
  return `<div class="pasado"><p class="total" id="p-total"></p><p class="solo" id="p-solo"></p>
    <div class="linea-dinero" id="linea"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L100 100L0 100Z" class="fondo"/><path d="M0 ${Y(t.ini)}L100 ${Y(t.fin)}" class="tend"/><path d="${d}" class="trazo"/></svg><i id="punto"></i></div>
    <div class="meses-eje" aria-hidden="true">${meses.filter((_, i) => i % salto === 0).map(([p, i]) => `<span style="left:${X(i)}%">${nombreMes(p.fecha.slice(0, 7), 'short').slice(0, 3)}</span>`).join('')}</div><div id="debajo"></div></div>`;
}
const delDia = f => S.movs.filter(m => m.fecha === f && m.clase !== 'traspaso' && m.clase !== 'inversion').sort((a, b) => Math.abs(b.importe) - Math.abs(a.importe));
function resumenLinea() {
  const { l, t } = S.linea;
  const interes = S.movs.filter(m => m.clase === 'interes' && m.fecha >= l[0].fecha).reduce((s, m) => s + m.importe, 0);
  return `<ul class="suave momentos">${momentos(l).map(x => `<li><button class="fila" data-a="momento" data-v="${x.i}"><span>${esc([...new Set(delDia(x.fecha).filter(m => m.importe * x.cambio > 0).slice(0, 2).map(nombre))].join(' y '))}<em>${fecha(x.fecha, { day: 'numeric', month: 'short' })}</em></span><span class="${x.cambio > 0 ? 'entra' : 'sale'}">${signo(x.cambio, 0)}</span></button></li>`).join('')}</ul>
    <p class="linea2"><span>Tendencia</span><span>${signo(t.mes, 0)} al mes</span></p><p class="linea2"><span>Intereses</span><span>${signo(interes, 0)}</span></p>`;
}
function marcarDia(i, tocado = false) {
  const { l, X, Y } = S.linea, p = l[i], c = p.valor - l[0].valor + delDia(l[0].fecha).reduce((s, m) => s + m.importe, 0);
  $('#p-total').innerHTML = `${eur(p.valor, 0)}<small>${i === l.length - 1 ? 'hoy' : fecha(p.fecha, { day: 'numeric', month: 'short', year: 'numeric' })}</small>`;
  $('#p-solo').textContent = `${signo(c, 0)} desde ${fecha(l[0].fecha, { month: 'long', year: 'numeric' })}`;
  const h = tocado ? `<div class="undia"><b>${fecha(p.fecha, { weekday: 'long', day: 'numeric', month: 'long' })}</b><button class="ico" data-a="linea-hoy" aria-label="Cerrar">${ICO.cerrar}</button></div><ul class="suave">${delDia(p.fecha).map(m => fila(m, 'suave')).join('') || '<li class="mut">Sin movimientos</li>'}</ul>` : resumenLinea();
  if ($('#debajo').dataset.v !== String(tocado && i)) { $('#debajo').innerHTML = h; $('#debajo').dataset.v = tocado && i; }
  Object.assign($('#punto').style, { left: X(i) + '%', top: Y(p.valor) + '%' });
}
for (const t of ['pointerdown', 'pointermove']) document.addEventListener(t, e => {
  const q = e.target.closest?.('#linea');
  if (!q || (t === 'pointermove' && e.pointerType === 'mouse' && !e.buttons)) return;
  const c = q.getBoundingClientRect(), n = S.linea.l.length - 1;
  marcarDia(Math.round(Math.min(1, Math.max(0, (e.clientX - c.left) / c.width)) * n), true);
});

function vCrece() {
  const cual = opciones('tramo', [['hoy', 'Hasta hoy'], ['futuro', 'Futuro']], S.tramo);
  if (S.tramo === 'hoy') return `<header><h1>Crece</h1>${cual}${acciones()}</header>${vHastaHoy()}`;
  const c = cfgCrece();
  const regla = (id, t, u, min, max, paso) => `<div class="regla"><label for="n-${id}">${t}</label><div data-u="${u}"><input id="n-${id}" data-c="${id}" type="number" inputmode="decimal" min="0" step="any" value="${c[id]}"></div><input type="range" aria-label="${t}" data-c="${id}" min="${min}" max="${max}" step="${paso}" value="${c[id]}"></div>`;
  return `<header><h1>Crece</h1>${cual}${acciones()}</header><div class="par ancha"><section id="futuro">${futuro(c)}</section><section>
    ${regla('capital', 'Tengo', '€', 0, 20000, 50)}${regla('mensual', 'Guardo al mes', '€', 0, 500, 5)}${regla('interes', 'Interés', '%', 0, 8, .05)}${regla('anos', 'Años', '', 1, 40, 1)}
    <label class="marca"><input id="neto" type="checkbox" ${c.neto ? 'checked' : ''}>Quitar el 19 % que retiene el banco</label>
    <button class="boton claro ancho" id="de-hoy" data-a="de-hoy" ${esDeHoy(c) ? 'disabled' : ''}>Usar actual</button></section></div>`;
}
function futuro(c) {
  const p = crecer(c), max = Math.max(1, p.at(-1).total);
  if (S.anoCrece > p.length - 1) S.anoCrece = null;
  const n = S.anoCrece, f = p[n ?? p.length - 1], antes = n ? p[n - 1] : null;
  const solo = antes ? `Solo ese año: ${signo(f.puesto - antes.puesto, 0)} tuyos y ${signo(f.total - f.puesto - antes.total + antes.puesto, 0)} de interés` : '';
  return `<p class="total">${eur(f.total, 0)}${n === null ? '' : `<small>${n ? `año ${n}` : 'hoy'}</small>`}</p><div class="reparto"><div><span style="--c:var(--ink)">pones tú</span><b>${eur(f.puesto, 0)}</b></div><div><span style="--c:var(--oro)">interés</span><b>${signo(f.total - f.puesto, 0)}</b></div></div>
    <p class="solo">${solo}</p>
    <div class="torre ${n === null ? '' : 'elegida'}">${p.map((x, i) => `<button data-a="ano-crece" data-v="${i}" aria-pressed="${i === n}"><b>${eur(x.total, 0).replace(' €', '')}</b><i style="height:calc(var(--alto) * ${(x.total / max).toFixed(4)})"><u style="height:${(1 - x.puesto / Math.max(1, x.total)) * 100}%"></u></i><span>${i ? `año ${i}` : 'hoy'}</span></button>`).join('')}</div>`;
}
function pintarFuturo(c) {
  const x = $('.torre').scrollLeft;
  $('#futuro').innerHTML = futuro(c); $('.torre').scrollLeft = x;
}

function vEntrada() {
  return `<div class="entrada">${logo()}<h1>Finances</h1><form id="entrar"><label class="campo">Correo<input id="correo" type="email" autocomplete="username" required></label>
    <label class="campo">Contraseña<input id="clave" type="password" autocomplete="current-password" minlength="8" required></label>
    <button class="boton">Entrar</button></form></div>`;
}
const vVacio = () => `<header><h1>Finances</h1></header><div class="vacio">${logo()}<p>Sube tu extracto de Trade Republic</p><button class="boton" data-a="subir">Elegir PDF o CSV</button></div>`;

const diasPermiso = () => Math.floor((new Date(S.auto.hasta) - Date.now()) / 86400000);
const tocaRenovar = () => S.auto?.conectado && diasPermiso() < 7;
function textoBanco() {
  const a = S.auto;
  if (!a) return '…';
  if (!a.listo) return 'faltan las claves';
  if (!a.conectado) return 'conectar';
  if (tocaRenovar()) return 'renovar';
  if (!a.leido) return 'leer';
  const d = new Date(a.leido), f = d.toLocaleDateString('sv-SE');
  return `${f === hoy() ? 'hoy' : fecha(f, { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
}
function vAjustes() {
  const ult = S.movs[0]?.fecha;
  return `<header><h1>Ajustes</h1><button class="ico" data-a="volver" aria-label="Cerrar">${ICO.cerrar}</button></header><div class="ajustes">
    ${S.auto?.conectado ? '' : `<button class="boton ancho" data-a="subir">Subir extracto</button><p class="mut centro">último movimiento, ${fecha(ult, { day: 'numeric', month: 'long' })}</p>`}
    <label class="linea"><span>Límite al mes</span><span><input id="a-limite" type="number" inputmode="decimal" min="1" step="any" value="${limiteDe(S.aj, hoy().slice(0, 7))}"> €</span></label>
    <label class="linea"><span>Paga</span><span><input id="a-paga" type="number" inputmode="decimal" min="0" step="any" value="${S.aj.paga}"> €</span></label>
    <button class="linea solo-movil" data-a="modo"><span>Modo afinar</span><span class="mut">${S.movs.filter(m => m.fecha.startsWith(hoy().slice(0, 7)) && !conTic(m)).length || 'nada'} por revisar este mes</span></button>
    <button class="linea" data-a="banco"><span>Banco</span><span class="mut" id="e-banco">${textoBanco()}</span></button>
    <button class="linea" data-a="iphone"><span>iPhone</span><span class="mut" id="e-iphone">copiar clave</span></button>
    ${S.auto?.conectado ? '<button class="linea" data-a="subir">Subir extracto</button>' : ''}
    <button class="linea" data-a="salir">Cerrar sesión</button><p class="mut centro">versión ${VERSION}</p></div>`;
}

/* Modo afinar, en el ordenador: todos los movimientos a un lado y el elegido al otro */
S.af = { id: null, lista: false, busca: '', q: '', abierto: false };
const TECLAS = '1234567890';
const conTic = m => (m.revisado || []).includes('ok');
const catsAfinar = () => Object.entries(CATEGORIAS);
function afLista() {
  const af = S.af, num = porImporte(af.busca), q = norma(af.busca);
  return visibles().filter(m => !q && !num || num?.(m) || q && (norma(m.concepto).includes(q) || norma(nombre(m)).includes(q)));
}
function filasAfinar() {
  let mes = '', dia = '';
  const cuenta = {};
  for (const m of visibles()) { const c = cuenta[m.fecha.slice(0, 7)] ??= [0, 0]; c[1]++; if (conTic(m)) c[0]++; }
  return afLista().map(m => {
    let h = '';
    if (m.fecha.slice(0, 7) !== mes) { mes = m.fecha.slice(0, 7); h += `<li class="cabmes"><b>${nombreMes(mes)} ${mes.slice(0, 4)}</b><span class="${cuenta[mes][0] === cuenta[mes][1] ? 'mas' : ''}">${cuenta[mes].join(' de ')}</span></li>`; }
    if (m.fecha !== dia) { dia = m.fecha; h += `<li class="dia">${fecha(dia, { weekday: 'long', day: 'numeric' })}</li>`; }
    return `${h}<li><button class="af-fila" data-a="af-ir" data-v="${m.id}" aria-current="${m.id === S.af.id}"><span>${esc(nombre(m))}${m.va_con ? `<em>${esc(deQue(m))}</em>` : ''}${m.afinar ? '<em>por afinar</em>' : ''}</span><span class="${m.importe > 0 ? 'entra' : ''}">${signo(m.importe)}</span><svg viewBox="0 0 24 24" ${conTic(m) ? 'role="img" aria-label="Revisado"' : 'class="no" aria-hidden="true"'}><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></li>`;
  }).join('') || '<li class="mut">Nada</li>';
}
function vAfinar() {
  const af = S.af, t = tareas(S.movs, primerMes(), S.aj.categorias);
  af.t = t;
  if (!afActual()) af.id = (visibles().find(m => !conTic(m)) || S.movs[0]).id;
  return `<header><h1>${af.lista ? 'Movimientos' : 'Afinar'}</h1><button class="ico solo-movil" data-a="af-lista" aria-label="${af.lista ? 'Volver al movimiento' : 'Ver la lista'}" aria-pressed="${af.lista}">${ICO.lista}</button><button class="ico solo-movil" data-a="modo" aria-label="Cerrar">${ICO.cerrar}</button>${modoAfinar(true)}</header>
    <div class="afinar ${af.lista ? 'ver-lista' : ''}"><section class="af-izq"><input id="af-busca" type="search" placeholder="Nombre o importe" aria-label="Buscar movimiento" autocomplete="off" value="${esc(af.busca)}"><ul id="af-lista">${filasAfinar()}</ul></section>
    <section class="af-der">${fichaAfinar(afActual(), t)}</section></div>`;
}
function fichaAfinar(m, t) {
  const sale = m.importe < 0 && (m.clase === 'dia' || m.clase === 'fuera' || m.clase === 'regalo'), compra = m.importe < 0 && m.tipo !== 'transferencia', entra = m.importe > 0 && m.tipo !== 'interes' && (m.clase === 'dia' || m.va_con);
  const unidos = S.movs.some(x => x.va_con === m.id), detectado = unidos || m.partes?.length || t.repartir.includes(m) || candidatos(m, S.movs).some(x => x.seguro && t.seguros.get(x.m.id) === m.id);
  const otras = otrasVeces(m, S.movs).slice(0, 5);
  return `<div class="af-cab"><h2>${esc(nombre(m))}</h2><b>${signo(m.importe)}</b></div>
    <p class="mut">${fecha(m.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${[hora(m), nombre(m) !== bonito(m.concepto) && esc(bonito(m.concepto)), comercio(m)].filter(Boolean).map(x => `, ${x}`).join('')}</p>${m.mensaje ? `<p>«${esc(m.mensaje)}»</p>` : ''}
    ${m.tipo === 'interes' || m.va_con ? '' : `<input id="af-nota" data-id="${m.id}" enterkeyhint="done" maxlength="80" autocomplete="off" placeholder="¿Qué fue?" aria-label="Qué fue" value="${esc(m.nota || apodo(m))}">
    ${m.tipo === 'tarjeta' ? `<label class="af-siempre"><input id="af-siempre" type="checkbox" ${!m.nota && (apodo(m) || (m.categoria || 'otros') === 'otros') ? 'checked' : ''}>Llamar así siempre a ${esc(bonito(m.concepto))}</label>` : ''}`}
    ${sale ? (detectado || S.af.abierto ? repartoAfinar(m, t) : '<button class="af-mas" data-a="af-abrir">Me devolvieron una parte</button>') : ''}
    ${entra ? vieneDe(m) : ''}
    ${sale || compra ? `<div class="chips af-cats">${catsAfinar().map(([k, n], i) => `<button data-a="cat" data-v="${k}" aria-pressed="${k === (m.categoria || 'otros')}">${n}${TECLAS[i] ? `<kbd>${TECLAS[i]}</kbd>` : ''}</button>`).join('')}</div>` : ''}
    ${m.tipo === 'interes' || m.va_con ? '' : `<div class="chips af-clase">${[['dia', 'Cotidiano'], ['fuera', 'Excepcional'], ...(m.tipo === 'tarjeta' ? [] : [['prestamo', 'Préstamo'], ['traspaso', 'Entre mis cuentas']]), ...(m.importe === S.aj.paga ? [['paga', 'Paga']] : [])].map(([k, n]) => `<button data-a="af-clase" data-v="${k}" aria-pressed="${k === (m.clase === 'regalo' ? 'fuera' : m.clase)}">${n}</button>`).join('')}</div>`}
    <div class="af-pie"><button class="boton" data-a="af-listo">${conTic(m) ? 'Siguiente' : 'Confirmar'}</button>${conTic(m) ? '<button class="af-luego" data-a="af-sintic">Quitar el tic</button>' : ''}</div>
    ${otras.length || m.tipo === 'tarjeta' ? `<div class="af-otras">${otras.length ? `<h2>Otras veces</h2><ul>${otras.map(x => `<li><button data-a="af-ir" data-v="${x.id}"><span>${fecha(x.fecha, { day: 'numeric', month: 'short' })}${x.nota ? `, ${esc(x.nota)}` : x.categoria && x.categoria !== 'amigos' ? `, ${CATEGORIAS[x.categoria]}` : ''}</span><span>${signo(x.importe)}</span></button></li>`).join('')}</ul>` : ''}
    ${m.tipo === 'tarjeta' ? `<a class="af-google" href="https://www.google.com/search?q=${encodeURIComponent(sitio(m.concepto))}" target="_blank" rel="noopener noreferrer">Buscar en Google</a>` : ''}</div>` : ''}`;
}
// Un bizum recibido: de qué compra es. Se une desde aquí igual que desde la compra.
function vieneDe(m) {
  const l = comprasDe(m, S.movs, S.af.t.seguros).slice(0, 6);
  return l.length ? `<div class="af-rep"><p>¿De qué te lo devolvían?</p><ul>${l.map(x => `<li><label><input type="checkbox" data-compra="${x.id}" ${m.va_con === x.id ? 'checked' : ''}><span>${esc(nombre(x))}${S.af.t.seguros.get(m.id) === x.id && !m.va_con ? '<em>encaja</em>' : ''}</span><span class="mut">${fecha(x.fecha, { day: 'numeric', month: 'short' })}</span><b>${eur(-x.importe)}</b></label></li>`).join('')}</ul></div>` : '';
}
function repartoAfinar(m, t) {
  const cs = candidatos(m, S.movs), ids = new Set(cs.map(x => x.m.id)), extra = buscarBizum(S.af.q, m, S.movs).filter(x => !ids.has(x.id)).map(x => ({ m: x }));
  const mio = neto(m, S.movs), partes = m.partes || [];
  const una = ({ m: x }) => `<li><label><input type="checkbox" data-biz="${x.id}" ${x.va_con === m.id ? 'checked' : ''}><span>${esc(nombre(x))}${t.seguros.get(x.id) === m.id && !x.va_con ? '<em>encaja</em>' : ''}</span><span class="mut">${fecha(x.fecha, { day: 'numeric', month: 'short' })}</span><b>${eur(x.importe)}</b></label></li>`;
  return `<div class="af-rep"><p>¿Qué te devolvieron?</p><ul>${[...cs, ...extra].map(una).join('')}</ul>
    <input id="af-q" type="search" placeholder="Buscar otro bizum" aria-label="Buscar otro bizum" autocomplete="off" value="${esc(S.af.q)}">
    <p class="af-mio"><span>Tuyo</span><b>${eur(mio)}</b></p>${mio < 0 ? '<p class="menos">Te han devuelto más de lo que costó</p>' : ''}
    ${partes.map((p, i) => `<div class="af-parte"><span>${eur(p.importe)}</span><span>van a ${CATEGORIAS[p.categoria]}</span><button class="ico" data-a="af-quitar" data-v="${i}" aria-label="Quitar">${ICO.cerrar}</button></div>`).join('')}</div>`;
}
const afActual = () => S.movs.find(x => x.id === S.af.id);
async function afCambiar(m, c) { await db.cambiar([m.id], c); Object.assign(m, c); }
async function afNota(campo = $('#af-nota')) {
  const m = campo && S.movs.find(x => x.id === campo.dataset.id), texto = campo?.value.trim() || null;
  if (!m) return;
  const siempre = m.tipo === 'tarjeta' && campo.parentElement.querySelector('#af-siempre')?.checked, k = sitio(m.concepto), antes = apodo(m);
  if (siempre && (texto || antes) && (texto || '') !== antes) {
    const nombres = { ...S.aj.nombres };
    if (texto) nombres[k] = texto; else delete nombres[k];
    await guardarAj({ nombres });
  }
  const nota = siempre || texto === antes ? null : texto;
  if (nota !== (m.nota || null)) { m.nota = nota; await db.cambiar([m.id], { nota }); }
}
async function afIr(id) {
  await afNota();
  Object.assign(S.af, { id, q: '', abierto: false, lista: false });
  pintar();
  if (!nav.hidden && innerWidth < 860) return scrollTo(0, 0);
  app.querySelector('.af-fila[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
}
const afVecino = d => { const l = afLista(), i = l.findIndex(m => m.id === S.af.id); return l[i + d]?.id; };
// Enter confirma que todo está bien, pone el tic y salta al siguiente que no lo tiene.
async function afListo() {
  const m = afActual(), af = S.af;
  if (!m || af.ocupado) return;
  af.ocupado = true;
  try {
    await afNota();
    if (!conTic(m) || m.afinar) {
      await afCambiar(m, { afinar: false, revisado: [...new Set([...(m.revisado || []), 'ok'])] });
      // Los bizums unidos a una compra quedan revisados con ella.
      for (const x of S.movs) if (x.va_con === m.id && !conTic(x)) await afCambiar(x, { revisado: [...(x.revisado || []), 'ok'] });
    }
    const l = afLista(), i = l.findIndex(x => x.id === m.id), sig = l.slice(i + 1).find(x => !conTic(x)) || l.find(x => !conTic(x));
    if (!sig && !af.busca) avisar('Todo revisado');
    af.ocupado = false;
    await afIr((sig || m).id);
  } finally { af.ocupado = false; }
}
app.addEventListener('change', e => {
  if (e.target.id === 'af-nota') intentar(() => afNota(e.target));
  // Al quitarlo, el nombre se queda solo en este y el sitio recupera el suyo.
  if (e.target.id === 'af-siempre') intentar(async () => {
    const m = afActual(), nota = $('#af-nota').value.trim() || null;
    if (e.target.checked) return afNota();
    if (apodo(m)) { const nombres = { ...S.aj.nombres }; delete nombres[sitio(m.concepto)]; await guardarAj({ nombres }); }
    if (nota !== (m.nota || null)) await afCambiar(m, { nota });
  });
  const compra = e.target.dataset.compra;
  if (compra) intentar(async () => { await afCambiar(afActual(), { va_con: e.target.checked ? compra : null }); pintar(); });
  const biz = e.target.dataset.biz;
  if (biz) intentar(async () => {
    const x = S.movs.find(y => y.id === biz);
    await afCambiar(x, { va_con: e.target.checked ? S.af.id : null });
    pintar(); app.querySelector(`[data-biz="${biz}"]`)?.focus();
  });
});
app.addEventListener('input', e => {
  if (e.target.id === 'af-busca') { S.af.busca = e.target.value; $('#af-lista').innerHTML = filasAfinar(); $('#af-lista').scrollTop = 0; return; }
  if (e.target.id !== 'af-q') return;
  S.af.q = e.target.value;
  const p = e.target.selectionStart;
  pintar(); $('#af-q').focus(); $('#af-q').setSelectionRange?.(p, p);
});
document.addEventListener('keydown', e => {
  if (location.hash !== '#afinar' || hoja.open || e.metaKey || e.ctrlKey || e.altKey || !afActual()) return;
  const en = e.target;
  if (en.id === 'af-nota') { if (e.key === 'Enter') { e.preventDefault(); intentar(afListo); } else if (e.key === 'Escape') en.blur(); return; }
  if (en.matches('input:not([type=checkbox]),select')) return;
  const i = TECLAS.indexOf(e.key);
  if (i >= 0 && $('.af-cats')) return intentar(() => ACC.cat(catsAfinar()[i][0]));
  if (e.key === 'Enter' && en.closest('button:not(.af-fila),a')) return;
  const mover = d => { const id = afVecino(d); return id && afIr(id); };
  const f = { Enter: afListo, ArrowDown: () => mover(1), ArrowUp: () => mover(-1) }[e.key];
  if (f) { e.preventDefault(); intentar(async () => f()); }
});

const SUELTAS = ['ajustes', 'movimientos', 'afinar'];
const VISTAS = { ajustes: vAjustes, movimientos: vMovimientos, mes: vMes, meses: vMeses, gastos: vGastos, crece: vCrece, afinar: vAfinar };
let vistaPrevia;
function pintar() {
  S.ef = efectivos(S.movs);
  const v = VISTAS[location.hash.slice(1)] ? location.hash.slice(1) : 'mes';
  nav.hidden = !S.movs.length;
  const y = $('#af-lista')?.scrollTop;
  app.innerHTML = S.movs.length ? VISTAS[v]() : vVacio();
  if ($('#af-lista')) y === undefined ? app.querySelector('.af-fila[aria-current=true]')?.scrollIntoView({ block: 'center' }) : $('#af-lista').scrollTop = y;
  nav.querySelectorAll('a').forEach(a => (a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if ($('#linea')) marcarDia(S.linea.l.length - 1);
  if (v !== vistaPrevia) { scrollTo(0, 0); if (!SUELTAS.includes(v)) S.volver = v; }
  if (v === 'movimientos' && S.irA) { document.getElementById(S.irA)?.scrollIntoView(); S.irA = null; }
  if (v === 'movimientos' && S.irMov) { const id = S.irMov; S.irMov = null; irAlMov(id); }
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
// Qué parte es suya, o a qué compra va un bizum.
const hora = m => {
  if (!m.momento) return '';
  const d = new Date(m.momento), f = d.toLocaleDateString('sv-SE');
  return `${f === m.fecha ? '' : `${fecha(f, { weekday: 'long', day: 'numeric' })}, `}${d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
};
const conQuien = m => {
  const c = m.va_con && S.movs.find(x => x.id === m.va_con);
  if (c) return `<br>va con ${esc(nombre(c))}`;
  return S.movs.some(x => x.va_con === m.id) ? `<br>tuyo, ${eur(neto(m, S.movs))}` : '';
};
const ficha = m => `<div class="ficha"><span>${esc(nombre(m))}</span><b class="${m.importe > 0 ? 'mas' : ''}">${signo(m.importe)}</b></div><p>${fecha(m.fecha, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${hora(m) ? `, ${hora(m)}` : ''}${m.mensaje ? `<br>«${esc(m.mensaje)}»` : ''}${nombre(m) !== bonito(m.concepto) ? `<br>${esc(bonito(m.concepto))}` : ''}${conQuien(m)}</p>
  <form id="concepto"><input id="nota" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="¿Qué fue?" aria-label="Concepto" value="${esc(m.nota || '')}"></form>`;

function hojaMov(id) {
  const m = S.movs.find(x => x.id === id);
  if (!m) return;
  hoja.dataset.mov = id;
  const ops = [['dia', 'Cotidiano'], ['fuera', 'Excepcional']];
  if (m.tipo === 'transferencia' || m.tipo === 'banco') ops.push(['prestamo', 'Préstamo'], ['traspaso', 'Entre mis cuentas']);
  if (m.importe === S.aj.paga) ops.push(['paga', 'Paga']);
  abrirHoja(ficha(m) + (m.tipo === 'interes' || m.tipo === 'inversion' ? '' : chips('clase', ops, m.clase !== 'prestamo' && APARTE.has(m.clase) ? 'fuera' : m.clase)) +
    (m.tipo === 'tarjeta' || m.tipo === 'banco' ? chips('cat', Object.entries(CATEGORIAS).filter(([k]) => k !== 'amigos' || m.tipo === 'banco'), m.categoria) : '') +
    `<div class="chips"><button data-a="marcar" aria-pressed="${!!m.afinar}">Por afinar</button></div><button class="boton claro ancho todo" data-a="ver-mov" data-v="${m.id}">Ver qué hice esos días</button>`);
}

// Guarda el concepto al salir del campo o pulsar Intro. Cambia la ficha sin redibujarla, para no perder el toque siguiente.
async function guardarNota() {
  const m = S.movs.find(x => x.id === hoja.dataset.mov), nota = $('#nota').value.trim() || null;
  if (!m || nota === (m.nota || null)) return;
  await db.cambiar([m.id], { nota });
  m.nota = nota; pintar();
  if (hoja.dataset.mov === m.id && hoja.open) $('.ficha span').textContent = nombre(m);
}
hoja.addEventListener('change', e => { if (e.target.id === 'nota') intentar(guardarNota); });

/* Importar */
async function importar(f) {
  avisar('Leyendo…');
  const { filas, titular } = await leerArchivo(f);
  if (!filas.length) throw new Error('No hay movimientos en ese archivo');
  if (titular && !S.aj.titular) await guardarAj({ titular });
  await S.leyendo;
  const { nuevos, enlazar, nombrar } = separarNuevos(S.movs, filas);
  const pagas = new Set(S.movs.filter(m => m.clase === 'paga').map(m => m.fecha.slice(0, 7)));
  const base = S.movs.reduce((n, m) => Math.max(n, m.orden), 0);
  await db.insertar(nuevos.map((m, i) => ({ ...m, orden: base + i + 1, clase: claseDe(m, S.aj, pagas), categoria: categoriaDe(m, S.aj.categorias) })));
  await db.enlazar(enlazar);
  // El extracto pone nombre a lo que el banco mandó sin él. Lo que ella ya clasificó se respeta.
  for (const { e, m } of nombrar) await db.cambiar([e.id], { concepto: m.concepto, tipo: m.tipo, ...(e.manual ? {} : { clase: claseDe(m, S.aj, pagas) }), ...(e.categoria === 'otros' || m.tipo !== 'tarjeta' || e.categoria === 'amigos' ? { categoria: categoriaDe(m, S.aj.categorias) } : {}) });
  await recargar();
  location.hash = 'mes';
  avisar(nuevos.length ? cuantos(nuevos.length) : nombrar.length ? `${nombrar.length} ${nombrar.length === 1 ? 'nombre puesto' : 'nombres puestos'}` : enlazar.length ? `${enlazar.length} completados` : 'Ya estaba todo');
}
const cuantos = n => `${n} ${n === 1 ? 'movimiento nuevo' : 'movimientos nuevos'}`;

/* Banco e iPhone: se leen al abrir y al volver a la app, sin hacer esperar */
let ultimaLectura = 0;
function leerBanco(accion = 'abrir') {
  if (accion === 'abrir' && (S.leyendo || !S.sesion || Date.now() - ultimaLectura < 60000)) return S.leyendo;
  ultimaLectura = Date.now();
  const f = async () => {
    S.auto = await db.banco(accion);
    if (!S.movs.length) return 0;
    const { nuevos, cambios, sobran } = juntar(S.movs, S.auto, S.aj, hoy());
    const base = S.movs.reduce((n, m) => Math.max(n, m.orden), 0);
    await db.insertarBanco(nuevos.map((m, i) => ({ ...m, orden: base + i + 1 })));
    for (const c of cambios) await db.cambiar([c.id], c.datos);
    await db.borrar(sobran);
    if (nuevos.length || cambios.length || sobran.length) {
      const d = await db.cargar();
      S.movs = d.movs; S.aj = { ...DEFECTO, ...d.ajustes };
    }
    await sinEscribir();
    pintar();
    if (nuevos.length) avisar(cuantos(nuevos.length));
    return nuevos.length;
  };
  const p = Promise.resolve(S.leyendo).catch(() => {}).then(f);
  document.body.classList.add('leyendo');
  const este = p.finally(() => { if (S.leyendo === este) { S.leyendo = null; document.body.classList.remove('leyendo'); } });
  S.leyendo = este;
  S.leyendo.catch(() => {});
  return p;
}
// Si está escribiendo en la página, se espera a que acabe para no borrarle lo que lleva.
const sinEscribir = () => new Promise(r => {
  const el = document.activeElement;
  if (!app.contains(el) || !el.matches('input:not([type=range]):not([type=checkbox])')) return r();
  el.addEventListener('blur', () => setTimeout(r, 300), { once: true });
});

/* Acciones */
const ACC = {
  subir: () => archivo.click(),
  cerrar: () => hoja.close(),
  volver: () => { location.hash = S.volver || 'mes'; },
  mes: v => { const d = new Date(S.mes + '-15T12:00'); d.setMonth(d.getMonth() + +v); S.mes = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; S.abierta = S.trozo = null; pintar(); },
  historia: v => { S.historia = v === 'todo'; S.muchos = 20; pintar(); },
  grandes: v => { S.grandes = S.grandes === v ? null : v; S.muchos = 20; S.sitio = null; pintar(); },
  muchos: () => { S.muchos += 30; pintar(); },
  ano: v => { S.muchos = 20; S.ano = v; S.trozo = null; pintar(); },
  ir: v => { S.mes = v; S.lista = S.conservar = true; location.hash = 'mes'; },
  abrir: v => { S.abierta = S.abierta === v ? null : v; S.sitio = null; pintar(); },
  mov: hojaMov,
  ver: v => { S.ver = v; pintar(); },
  periodo: v => { S.periodo = v; S.juntos = S.sitio = S.trozo = null; S.abierta = null; if (v === 'ano') S.ano = S.mes.slice(0, 4); pintar(); },
  'ver-mov': irAlMov,
  lista: () => { S.lista = !S.lista; pintar(); },
  'ano-crece': v => { S.anoCrece = S.anoCrece === +v ? null : +v; pintarFuturo(cfgCrece()); },
  queso: () => { S.queso = !S.queso; S.trozo = null; pintar(); },
  juntar: () => { S.juntos = !(S.juntos ?? S.periodo === 'ano'); S.sitio = null; pintar(); },
  sitio: v => { S.sitio = S.sitio === v ? null : v; pintar(); },
  momento: v => marcarDia(+v, true),
  'linea-hoy': () => marcarDia(S.linea.l.length - 1),
  tramo: v => { S.tramo = v; pintar(); },
  'de-hoy': () => { const c = { ...cfgCrece(), ...deHoy() }; S.aj.crece = c; pintar(); return guardarAj({ crece: c }); },
  todas: () => { S.todas = !S.todas; pintar(); },
  tipo: v => { S.tipo = v; S.abierta = S.trozo = null; S.todas = false; pintar(); },
  movimientos: () => { S.busca = ''; S.irA = 'm-' + S.mes; location.hash = 'movimientos'; },
  async excepcion(v, b) {
    const m = S.movs.find(x => x.id === b.dataset.id), c = { clase: { si: 'fuera', no: 'dia' }[v] || v, manual: true };
    await db.cambiar([m.id], c); Object.assign(m, c); pintar();
    if (v === 'si') hojaMov(m.id);
  },
  async clase(v) {
    const m = S.movs.find(x => x.id === hoja.dataset.mov);
    await db.cambiar([m.id], { clase: v, manual: true });
    Object.assign(m, { clase: v, manual: true }); pintar(); hojaMov(m.id);
  },
  async marcar() {
    const m = S.movs.find(x => x.id === hoja.dataset.mov), afinar = !m.afinar;
    await db.cambiar([m.id], { afinar });
    m.afinar = afinar; pintar(); hojaMov(m.id);
  },
  async cat(v) {
    const m = S.movs.find(x => x.id === (hoja.open ? hoja.dataset.mov : S.af.id)), k = sitio(m.concepto);
    // Lo que no tiene nombre se clasifica de uno en uno.
    if (m.tipo !== 'tarjeta') { await db.cambiar([m.id], { categoria: v }); m.categoria = v; pintar(); return hoja.open && hojaMov(m.id); }
    const iguales = S.movs.filter(x => x.tipo === 'tarjeta' && sitio(x.concepto) === k);
    await db.cambiar(iguales.map(x => x.id), { categoria: v });
    if (!(m.revisado || []).includes('revisar')) { const revisado = [...(m.revisado || []), 'revisar']; await db.cambiar([m.id], { revisado }); m.revisado = revisado; }
    await guardarAj({ categorias: { ...S.aj.categorias, [k]: v, [norma(m.concepto)]: v } });
    iguales.forEach(x => (x.categoria = v)); pintar(); if (hoja.open) hojaMov(m.id);
    if (iguales.length > 1) avisar(`Cambiado en ${iguales.length} movimientos`);
  },
  async banco() {
    if (!S.auto) return ACC.refrescar();
    if (!S.auto.listo) return avisar('Primero hay que guardar las claves en Supabase');
    if (S.auto.conectado && !tocaRenovar()) return ACC.refrescar();
    // Trade Republic vuelve siempre a Chrome: hay que salir también desde Chrome.
    if (navigator.standalone) { location.href = `googlechromes://${location.host}${location.pathname}#ajustes`; return; }
    avisar('Abriendo Trade Republic…');
    location.href = (await db.banco('conectar')).url;
  },
  // Lee ahora mismo y siempre dice qué ha pasado.
  async refrescar() {
    avisar('Leyendo…');
    const n = await leerBanco('leer');
    if (!S.auto.conectado) return avisar('Conecta el banco en Ajustes');
    if (new Date(S.auto.hasta) < new Date()) return avisar('Hay que renovar el permiso del banco');
    avisar(S.auto.fallo || (n ? cuantos(n) : 'Nada nuevo'));
  },
  modo: () => { S.af.lista = false; location.hash = location.hash === '#afinar' ? S.volver || 'mes' : 'afinar'; },
  'af-ir': afIr,
  'af-lista': async () => { await afNota(); S.af.lista = !S.af.lista; pintar(); S.af.lista ? app.querySelector('.af-fila[aria-current=true]')?.scrollIntoView({ block: 'center' }) : scrollTo(0, 0); },
  'af-listo': afListo,
  'af-sintic': async () => { const m = afActual(); await afCambiar(m, { revisado: m.revisado.filter(x => x !== 'ok') }); pintar(); },
  'af-abrir': () => { S.af.abierto = true; pintar(); },
  async 'af-clase'(v) { await afCambiar(afActual(), { clase: v, manual: true }); pintar(); },
  async 'af-quitar'(v) { const m = afActual(), p = m.partes.filter((_, i) => i !== +v); await afCambiar(m, { partes: p.length ? p : null }); pintar(); },
  async iphone() {
    if (!S.clave) { S.clave = await db.claveIphone(); return avisar('Toca otra vez para copiarla'); }
    await navigator.clipboard.writeText(S.clave); avisar('Clave copiada');
  },
  async salir() { await db.salir(); location.reload(); },
};
document.addEventListener('click', e => {
  if (e.target === hoja) return hoja.close();
  const b = e.target.closest('[data-a]');
  if (b) intentar(() => ACC[b.dataset.a](b.dataset.v, b));
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'concepto') { $('#nota').blur(); hoja.close(); return; }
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
      leerBanco()?.catch(() => {});
    }
  }).finally(() => { if (boton) boton.disabled = false; });
});
app.addEventListener('change', e => {
  if (e.target.id === 'ir-dia' && e.target.value) irAlDia(e.target.value);
  const id = e.target.id, valor = +e.target.value;
  if (id === 'a-limite' && valor > 0) {
    const mes = hoy().slice(0, 7);
    intentar(() => guardarAj({ limites: [...S.aj.limites.filter(l => l.desde < mes), { desde: mes, valor }] }).then(() => avisar('Guardado')));
  }
  if (id === 'a-paga' && valor >= 0) intentar(() => guardarAj({ paga: valor }).then(() => avisar('Guardado')));
});
archivo.addEventListener('change', () => { const f = archivo.files[0]; archivo.value = ''; if (f) intentar(() => importar(f)); });

// En iPhone, al cerrarse el teclado o el calendario la página vuelve a su sitio: por eso se repite el salto.
function llevarA(buscarEl) {
  const ir = () => {
    const el = buscarEl();
    if (!el) return;
    document.querySelector('.aqui')?.classList.remove('aqui');
    el.classList.add('aqui'); el.scrollIntoView({ block: 'center' });
  };
  ir(); setTimeout(ir, 150); setTimeout(ir, 450);
}
function quitarBusqueda() {
  if (!S.busca) return;
  S.busca = ''; $('#busca').value = ''; $('#lista').innerHTML = listado();
}
// Lleva al día pedido o, si ese día no hubo nada, al anterior con movimientos.
function irAlDia(f) {
  quitarBusqueda();
  llevarA(() => { const l = [...document.querySelectorAll('#lista [data-f]')]; return l.find(x => x.dataset.f <= f) || l.at(-1); });
}
function irAlMov(id) {
  hoja.close();
  if (location.hash !== '#movimientos') { S.busca = ''; S.irMov = id; location.hash = 'movimientos'; return; }
  document.activeElement?.blur(); quitarBusqueda();
  llevarA(() => document.querySelector(`#lista [data-v="${id}"]`));
}
app.addEventListener('focusout', e => { if (e.target.id === 'ir-dia' && e.target.value) irAlDia(e.target.value); });

let relojCrece;
document.addEventListener('input', e => {
  if (e.target.id === 'busca') { S.busca = e.target.value; $('#lista').innerHTML = listado(); scrollTo(0, 0); return; }
  const k = e.target.dataset.c;
  if (!k && e.target.id !== 'neto') return;
  const c = { ...cfgCrece(), [k || 'neto']: k ? Math.min(k === 'anos' ? 60 : 1e7, Math.max(0, +e.target.value || 0)) : e.target.checked };
  if (k === 'anos') c.anos = Math.max(1, Math.round(c.anos));
  S.aj.crece = c;
  if (k) app.querySelectorAll(`[data-c="${k}"]`).forEach(x => { if (x !== e.target) x.value = c[k]; });
  pintarFuturo(c);
  $('#de-hoy').disabled = esDeHoy(c);
  clearTimeout(relojCrece); relojCrece = setTimeout(() => intentar(() => guardarAj({ crece: c })), 800);
});
// Pulsar Mes, Año o Gastos estando ya ahí lleva al mes o al año actual.
nav.addEventListener('click', e => {
  const v = e.target.hash?.slice(1);
  if (v !== vistaPrevia || !['mes', 'meses', 'gastos'].includes(v)) return;
  e.preventDefault();
  S.mes = hoy().slice(0, 7); S.ano = hoy().slice(0, 4); S.periodo = 'mes'; S.abierta = null; S.lista = false;
  if (v === 'meses') Object.assign(S, { ver: 'total', historia: false, grandes: null });
  pintar(); scrollTo({ top: 0 });
});
// La burbuja se aparta al bajar, para no tapar importes, y vuelve al subir.
let yPrevio = 0;
addEventListener('scroll', () => {
  if (Math.abs(scrollY - yPrevio) < 6) return;
  $('.burbuja')?.classList.toggle('fuera', scrollY > yPrevio && scrollY > 20);
  yPrevio = scrollY;
}, { passive: true });
// La lista de Mes solo se abre sola al llegar desde Meses.
addEventListener('hashchange', () => {
  if (location.hash === '#mes' && !S.conservar && !SUELTAS.includes(vistaPrevia)) S.lista = false;
  if (location.hash === '#meses') Object.assign(S, { ano: hoy().slice(0, 4), ver: 'total', historia: false, grandes: null, muchos: 20, sitio: null });
  S.conservar = false; S.abierta = null; pintar();
});

/* Sin zoom al pellizcar ni al tocar dos veces */
document.addEventListener('gesturestart', e => e.preventDefault());

/* Versión nueva: se mira al abrir, al volver a la app y cada diez minutos */
let versionNueva;
async function mirarVersion() {
  try {
    const t = await (await fetch('js/version.js?t=' + Date.now(), { cache: 'no-store' })).text(), v = t.match(/'([^']+)'/)?.[1];
    versionNueva = v;
    $('#nueva').hidden = !v || v === VERSION;
  } catch { /* sin conexión */ }
}
$('#nueva').addEventListener('click', async () => {
  $('#nueva b').textContent = 'Actualizando…';
  try {
    for (const k of await caches.keys()) if (k.startsWith('finanzas-')) await caches.delete(k);
    await (await navigator.serviceWorker?.getRegistration())?.update();
  } catch { /* se recarga igualmente */ }
  location.replace(`${location.pathname}?v=${encodeURIComponent(versionNueva)}${location.hash}`);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { mirarVersion(); leerBanco()?.catch(() => {}); } });
setInterval(mirarVersion, 600000);
mirarVersion();

(async () => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try {
    if (!await db.sesion()) { app.innerHTML = vEntrada(); return; }
    await recargar();
    const vuelta = new URLSearchParams(location.search).get('banco');
    if (vuelta) {
      history.replaceState(null, '', location.pathname + location.hash);
      avisar({ si: 'Banco conectado', no: 'No se ha dado permiso', vacio: 'El banco no ha enviado ninguna cuenta', error: 'Conectado a medias. Prueba otra vez' }[vuelta] || '');
    }
    leerBanco()?.catch(e => console.warn(e.message));
  } catch (e) {
    console.error(e);
    app.innerHTML = '<div class="vacio"><p>No se han podido cargar tus datos</p><button class="boton" data-a="reintentar">Reintentar</button></div>';
  }
})();
ACC.reintentar = () => location.reload();
