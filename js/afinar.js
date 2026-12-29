// Qué conviene repasar y cómo se reparte una compra. Sin acceso a la red ni a la página.
import { norma, sitio } from './calculo.js?v=2026-12-29.30';

const c = n => Math.round(n * 100);
const dias = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const SIN = 'Sin nombre';

// Lo que ha entrado y todavía no está asignado a ninguna compra.
const libre = m => m.importe > 0 && !m.va_con && m.clase === 'dia';
const esCompra = m => m.importe < 0 && (m.clase === 'dia' || m.clase === 'fuera') && m.tipo !== 'transferencia';
const envio = m => m.tipo === 'transferencia' && m.importe < 0 && (m.clase === 'dia' || m.clase === 'fuera');
const esBizum = m => m.tipo === 'transferencia' || m.tipo === 'banco';

// Seguro: la misma tienda devuelve, o el bizum es justo el total, la mitad, un tercio...
const PARTES = [1, 1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4, 1 / 5];
function exacto(compra, m) {
  const total = -compra.importe;
  if (m.tipo === 'tarjeta') return sitio(m.concepto) === sitio(compra.concepto);
  return m.importe >= 4 && PARTES.some(p => Math.abs(total * p - m.importe) <= .021);
}

// Pagó por varios y cada uno le mandó lo mismo: 55,50 entre 6 son cinco bizums de 9,25.
function grupo(compra, l) {
  for (let n = 3; n <= 15; n++) {
    const g = l.filter(m => m.importe >= 2 && Math.abs(-compra.importe / n - m.importe) <= .03);
    if (g.length >= 2 && g.length >= n - 2 && g.length <= n) return new Set(g);
  }
  return new Set();
}

// Bizums que pueden ser de esta compra: dos días antes y hasta diez después.
export function candidatos(compra, movs) {
  const l = movs.filter(m => {
    if (m.va_con === compra.id) return true;
    if (!libre(m) || m.importe > -compra.importe + .5) return false;
    const d = dias(compra.fecha, m.fecha);
    if (m.tipo === 'tarjeta') return d >= 0 && d <= 45 && exacto(compra, m);
    return esBizum(m) && m.importe >= 1 && d >= -2 && d <= 10;
  }), g = grupo(compra, l);
  return l.map(m => ({ m, seguro: g.has(m) || (compra.tipo !== 'transferencia' && exacto(compra, m)), d: Math.abs(dias(compra.fecha, m.fecha)) }))
    .sort((a, b) => (b.m.va_con === compra.id) - (a.m.va_con === compra.id) || b.seguro - a.seguro || a.d - b.d || b.m.importe - a.m.importe);
}

const p90 = l => l.sort((a, b) => a - b)[Math.floor(l.length * .9)] || 0;

// Cada tarea, con lo que más dinero mueve primero.
export function tareas(movs, desde, aprendidas = {}) {
  const l = movs.filter(m => m.fecha.slice(0, 7) >= desde), falta = (m, t) => !(m.revisado || []).includes(t);
  const suya = new Set(movs.map(m => m.va_con).filter(Boolean));
  const orden = x => x.sort((a, b) => Math.abs(b.importe) - Math.abs(a.importe));
  const cat = {};
  for (const m of l) if (esCompra(m) && m.clase === 'dia' && m.tipo === 'tarjeta') (cat[m.categoria] ??= []).push(-m.importe);
  const tope = Object.fromEntries(Object.entries(cat).map(([k, v]) => [k, v.length >= 8 ? p90([...v]) * 2 : Infinity]));

  // Un bizum exacto puede encajar con varias compras: se propone solo en la más cercana.
  const mejor = new Map(), compras = l.filter(m => (esCompra(m) || envio(m)) && !suya.has(m.id) && !m.partes);
  for (const x of compras) for (const k of candidatos(x, movs)) if (k.seguro) {
    const v = mejor.get(k.m.id);
    if (!v || k.d < v.d || (k.d === v.d && x.importe < v.importe)) mejor.set(k.m.id, { id: x.id, d: k.d, importe: x.importe });
  }
  const exactas = new Set([...mejor.values()].map(v => v.id));
  const suma = x => candidatos(x, movs).reduce((s, k) => s + k.m.importe, 0);
  // Sitios de una sola vez cuya categoría se puso a ojo, sin una pista clara en el nombre.
  const veces = {};
  for (const m of movs) veces[sitio(m.concepto)] = (veces[sitio(m.concepto)] || 0) + 1;
  const aOjo = m => !m.nota && m.tipo === 'tarjeta' && veces[sitio(m.concepto)] === 1 && m.categoria !== 'otros' && aprendidas[norma(m.concepto)];
  const t = {
    marcado: l.filter(m => m.afinar),
    nombre: l.filter(m => falta(m, 'nombre') && !m.nota && !m.va_con && (m.concepto === SIN || (m.tipo === 'transferencia' && m.importe < 0 && m.clase === 'dia' && (m.categoria || 'amigos') === 'amigos'))),
    clasificar: l.filter(m => falta(m, 'clasificar') && esCompra(m) && (m.categoria || 'otros') === 'otros' && (m.concepto !== SIN || m.nota)),
    repartir: compras.filter(m => falta(m, 'repartir') && (exactas.has(m.id) || (m.importe <= -40 && !envio(m) && suma(m) >= -m.importe * .2))),
    revisar: l.filter(m => falta(m, 'revisar') && esCompra(m) && m.clase === 'dia' && !suya.has(m.id) && !m.partes && -m.importe >= 20 && (-m.importe > (tope[m.categoria] ?? Infinity) || aOjo(m))),
  };
  for (const k in t) orden(t[k]);
  return { ...t, seguros: new Map([...mejor].map(([b, v]) => [b, v.id])) };
}

// Lo que queda de una compra al quitar lo devuelto.
export const neto = (m, movs) => (c(-m.importe) - movs.reduce((s, x) => s + (x.va_con === m.id ? c(x.importe) : 0), 0)) / 100;

const MCC = { 5812: 'restaurante', 5813: 'bar', 5814: 'comida rápida', 5411: 'supermercado', 5499: 'alimentación', 5462: 'panadería', 4121: 'taxi', 4111: 'transporte', 4131: 'autobús', 4112: 'tren', 4511: 'avión', 7011: 'hotel', 7523: 'aparcamiento', 4784: 'peaje', 5541: 'gasolinera', 5542: 'gasolinera', 7922: 'entradas', 7832: 'cine', 7911: 'baile', 7996: 'parque de atracciones', 7999: 'ocio', 7941: 'deporte', 5992: 'floristería', 5912: 'farmacia', 5651: 'ropa', 5621: 'ropa', 5691: 'ropa', 5661: 'zapatería', 5947: 'regalos', 5942: 'librería', 5977: 'cosmética', 9399: 'administración', 9222: 'multa', 5921: 'licores', 5993: 'estanco', 7230: 'peluquería', 5311: 'grandes almacenes', 5331: 'bazar', 5441: 'golosinas' };
export const comercio = m => MCC[m.mcc] || '';

// Las compras de las que puede venir un bizum recibido.
export function comprasDe(m, movs, seguros) {
  return movs.filter(x => m.va_con === x.id || ((esCompra(x) || envio(x)) && -x.importe >= m.importe - .5 && dias(x.fecha, m.fecha) >= -2 && dias(x.fecha, m.fecha) <= 10))
    .sort((a, b) => (b.id === m.va_con) - (a.id === m.va_con) || (seguros.get(m.id) === b.id) - (seguros.get(m.id) === a.id) || Math.abs(dias(a.fecha, m.fecha)) - Math.abs(dias(b.fecha, m.fecha)) || a.importe - b.importe);
}
export function otrasVeces(m, movs) {
  if (m.concepto === SIN) return [];
  const k = m.tipo === 'transferencia' ? norma(m.concepto).split(' ')[0] : sitio(m.concepto);
  return movs.filter(x => x.id !== m.id && x.tipo === m.tipo && (m.tipo === 'transferencia' ? norma(x.concepto).split(' ')[0] : sitio(x.concepto)) === k);
}
export function buscarBizum(q, compra, movs) {
  const n = norma(q), num = q.trim().replace('.', ',');
  if (!n) return [];
  return movs.filter(m => libre(m) && esBizum(m) && Math.abs(dias(compra.fecha, m.fecha)) <= 150 && (norma(m.concepto).includes(n) || norma(m.nota).includes(n) || (/^\d/.test(num) && m.importe.toFixed(2).replace('.', ',').startsWith(num))))
    .sort((a, b) => Math.abs(dias(compra.fecha, a.fecha)) - Math.abs(dias(compra.fecha, b.fecha))).slice(0, 5);
}
