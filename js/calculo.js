// Reglas y cuentas. Sin acceso a la red ni a la página.

export const CATEGORIAS = {
  comer: 'Comer fuera', super: 'Súper y snacks', fiesta: 'Fiesta',
  transporte: 'Transporte', ropa: 'Ropa y compras', ocio: 'Ocio', viaje: 'Viajes',
  salud: 'Salud', digital: 'Apps y web', amigos: 'Bizums', otros: 'Otros',
};


export const HORMIGA = 5;
export const GRANDE = 100;

// Cuenta todo salvo lo que se marque. Esto es lo que queda aparte del día a día.
// Los préstamos no cuentan ni al entrar ni al devolverlos: ese dinero no es suyo.
export const APARTE = new Set(['fuera', 'regalo', 'interes']);
export const NO_CUENTA = new Set(['traspaso', 'inversion', 'prestamo']);
const RESERVA = /AIRBNB|BOOKING|EDREAMS|VUELING|RYANAIR|EASYJET|IBERIA|HOTEL|HOSTEL|RENFE|OUIGO|TRAINLINE/;
export const sugerida = m => m.clase === 'dia' && !m.manual && (Math.abs(m.importe) >= GRANDE || (m.tipo === 'tarjeta' && RESERVA.test(norma(m.concepto))));

const PISTAS = [
  ['viaje', /AIRBNB|BOOKING|EDREAMS|VUELING|RYANAIR|EASYJET|IBERIA|HOTEL|HOSTEL|BOUNCE|RENFE|OUIGO/],
  ['fiesta', /FOURVENUES|\bSALA\b|DISCO|CLUB|XCEED|\bDICE\b|COCKTAIL/],
  ['transporte', /COOLTRA|BOLT|FREE ?NOW|CABIFY|UBER|TAXI|\bTFL\b|RATP|\bTMB\b|\bALSA\b|YEGO|BICING|PARKING|GARAGE|PEAJE|TUNEL|REPSOL|CEPSA|GARE /],
  ['super', /SUPERM|\bSUPER\b|CONDIS|BON ?PREU|BON AREA|ALCAMPO|MERCADONA|CARREFOUR|LIDL|ALDI|CONSUM|COVIRAN|MONOPRIX|TESCO|CAPRABO|MARKET|COALIMENT|ESCLAT|\bDIA\b/],
  ['super', /SELECTA|VENDING|ARBITRADE|STARBUCKS|CAFE|KAFE|COFFEE|FORNET|FORN |BAKERY|PANADER|PASTISS|GELAT|IOGURT|YOGURT|GLACE|CHOCOLAT|GROM|CREP/],
  ['salud', /FARMAC|OPTICA|CLINIC|DENTAL|HOSPITAL|FISIO/],
  ['ropa', /ZARA|BERSHKA|PULL ?(AND|&) ?BEAR|STRADIVARIUS|MANGO|H ?& ?M|SHEIN|PRIMARK|VINTED|SINGULARU|BAZAR|ESPORT|DECATHLON|AMAZON|IKEA|SEPHORA|FNAC|^SP |GIFT/],
  ['ocio', /CINE|RENOIR|YELMO|BOWLING|STEAM|PLAYSTATION|NINTENDO|AVENTURA|ATRACC|AQUA|MUSEU|TICKET|GOLF|GYM|FITNESS|PADEL|\bLAND\b|BIG FUN|ENTERTAINMENT/],
  ['digital', /DOMINIO|DOMAIN|RESEND|SPOTIFY|NETFLIX|APPLE|GOOGLE|OPENAI|CLAUDE|ANTHROPIC|SUPABASE|GITHUB|ICLOUD|HBO|DISNEY/],
  ['comer', /RESTAUR|\bREST\b|\bRTE\b|\bBAR\b|TABERNA|BODEGA|VERMUT|PIZZ|BURGER|MCDONALD|KFC|SUSHI|KITCHEN|TAGLIATELLA|DELIVEROO|GLOVO|JUST EAT|UBER ?EATS|TIMESBURG|RIBS|KEBAB|TACO|POKE|FRANKFURT|BISTRO|BRASA|CASA |AREAS |ENTREPA|TOST/],
];

export const delAno = (movs, ano, desde) => movs.filter(m => mesDe(m).startsWith(ano) && mesDe(m) >= desde);

export const norma = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/[^A-Z0-9&]+/g, ' ').trim();

export function categoriaDe(m, aprendidas = {}) {
  if (m.tipo === 'transferencia') return 'amigos';
  // Sin nombre: lo que entra suele ser un bizum; lo que sale queda en Otros.
  if (m.tipo === 'banco') return m.importe > 0 ? 'amigos' : 'otros';
  if (m.tipo !== 'tarjeta') return null;
  const n = norma(m.concepto);
  const a = aprendidas[n] || aprendidas[sitio(m.concepto)];
  if (a) return a === 'snacks' ? 'super' : a;
  return (PISTAS.find(([, re]) => re.test(n)) || ['otros'])[0];
}

// Solo se apartan de entrada la paga, los intereses y los traspasos entre cuentas propias.
export function claseDe(m, aj, pagasVistas) {
  if (m.tipo === 'interes' || m.tipo === 'inversion') return m.tipo;
  if (m.tipo === 'tarjeta') return 'dia';
  const yo = norma(aj.titular).split(' ').filter(Boolean), quien = norma(m.concepto).split(' ');
  if (quien[0] === 'APPLE' && quien[1] === 'PAY') return 'traspaso';
  if (yo.length > 1 && quien[0] === yo[0] && quien[1] === yo[1]) return 'traspaso';
  const mes = m.fecha.slice(0, 7);
  if (m.importe === aj.paga && +m.fecha.slice(8) <= 5 && !pagasVistas.has(mes)) {
    pagasVistas.add(mes);
    return 'paga';
  }
  return 'dia';
}

export function limiteDe(aj, mes) {
  const l = [...(aj.limites || [])].sort((a, b) => a.desde.localeCompare(b.desde));
  let v = l[0]?.valor ?? 200;
  for (const x of l) if (x.desde <= mes) v = x.valor;
  return v;
}

const suma = l => Math.round(l.reduce((s, m) => s + m.importe * 100, 0)) / 100;

// Lo devuelto va con su compra: mismo mes, misma parte (cotidiano o excepcional) y restando de su categoría.
// Solo cambia de sitio, nunca de cantidad: la suma de todo sigue siendo la del banco.
export function efectivos(movs) {
  const por = new Map(movs.map(m => [m.id, m])), dev = new Map();
  for (const m of movs) if (m.va_con && por.has(m.va_con)) dev.set(m.va_con, (dev.get(m.va_con) || 0) + Math.round(m.importe * 100));
  return movs.map(m => {
    const c = m.va_con && por.get(m.va_con);
    if (c) return { ...m, mes: c.fecha.slice(0, 7), clase: c.clase, dentro: true };
    if (!dev.has(m.id) && !m.partes?.length) return m;
    const partes = m.partes || [], neto = Math.round(-m.importe * 100) - (dev.get(m.id) || 0), resto = neto - partes.reduce((s, p) => s + Math.round(p.importe * 100), 0);
    return { ...m, trozos: [{ categoria: m.categoria, importe: resto / 100 }, ...partes] };
  });
}
const mesDe = m => m.mes || m.fecha.slice(0, 7);
const porTrozos = l => l.flatMap(m => (m.dentro ? [] : m.trozos ? m.trozos.filter(t => t.importe).map(t => ({ ...m, categoria: t.categoria, importe: -t.importe, entero: m.importe })) : [m]));

// Lo que costó o entró de verdad, de mayor a menor. La paga y los intereses van juntos en una línea.
export function mayores(movs, signo) {
  const juntos = {}, l = [];
  for (const m of porTrozos(movs.filter(x => !NO_CUENTA.has(x.clase)).map(m => (m.trozos ? { ...m, trozos: [{ categoria: m.categoria, importe: m.trozos.reduce((s, t) => s + Math.round(t.importe * 100), 0) / 100 }] } : m)))) {
    if (m.importe * signo <= 0) continue;
    if (m.clase === 'paga' || m.clase === 'interes') (juntos[m.clase] ??= []).push(m); else l.push(m);
  }
  for (const [id, x] of Object.entries(juntos)) l.push(x.length === 1 ? x[0] : { id: '_' + id, junto: id, movs: x, importe: suma(x) });
  return l.sort((a, b) => Math.abs(b.importe) - Math.abs(a.importe));
}

export function agrupar(movs) {
  const dia = movs.filter(m => m.clase === 'dia'), aparte = movs.filter(m => APARTE.has(m.clase));
  const hormiga = porTrozos(dia).filter(m => (m.tipo === 'tarjeta' || (m.tipo === 'banco' && m.categoria !== 'amigos')) && m.importe < 0 && m.importe > -HORMIGA);
  const porCategoria = l => {
    const cats = {};
    for (const m of porTrozos(l)) (cats[m.categoria || 'otros'] ??= []).push(m);
    return Object.entries(cats).map(([id, x]) => ({ id, total: -suma(x) || 0, movs: x })).sort((a, b) => b.total - a.total);
  };
  const gordos = aparte.filter(m => m.clase === 'fuera' && !m.dentro && (m.importe < 0 || m.tipo === 'tarjeta'));
  return {
    movs, gastado: -suma(dia) || 0, movsAparte: aparte, aparte: suma(aparte), hormiga, totalHormiga: -suma(hormiga) || 0,
    excepciones: { total: -suma(porTrozos(gordos)) || 0, categorias: porCategoria(gordos) },
    categorias: porCategoria(dia),
  };
}

export function resumen(movs, aj, mes) {
  const g = agrupar(movs.filter(m => mesDe(m) === mes)), limite = limiteDe(aj, mes);
  const queda = Math.round((limite - g.gastado) * 100) / 100, d = new Date();
  // El total usa la paga que llegó de verdad. Este mes, si aún no ha llegado, se da por hecha.
  const paga = suma(g.movs.filter(m => m.clase === 'paga'));
  const entrada = paga || (mes === `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` ? limite : 0);
  const dia = Math.round((entrada - g.gastado) * 100) / 100;
  return { ...g, mes, limite, queda, paga, ajuste: Math.round((entrada - limite) * 100) / 100, dia, total: Math.round((dia + g.aparte) * 100) / 100 };
}

export function mesesEntre(a, b) {
  const r = [];
  let [y, m] = a.split('-').map(Number);
  for (let k = a; k <= b;) { r.push(k); if (++m > 12) { m = 1; y++; } k = `${y}-${String(m).padStart(2, '0')}`; }
  return r;
}

// Interés mensual, con retención opcional del 19 %.
export function crecer({ capital, mensual, interes, anos, neto }) {
  const i = interes / 100 / 12 * (neto ? 0.81 : 1);
  const puntos = [{ puesto: capital, total: capital }];
  let t = capital;
  for (let n = 1; n <= anos * 12; n++) {
    t = t * (1 + i) + mensual;
    if (n % 12 === 0) puntos.push({ puesto: capital + mensual * n, total: t });
  }
  return puntos;
}

// Empareja lo que llega con lo que ya hay, para no duplicar entre extractos, sean PDF o CSV.
export function separarNuevos(hay, llega) {
  const libres = new Set(hay), nuevos = [], enlazar = [], nombrar = [];
  const clave = (f, m) => `${f}|${Math.round(m.importe * 100)}`;
  const porTx = new Map(hay.filter(m => m.tx_id).map(m => [m.tx_id, m]));
  let resto = [];
  // El CSV trae más que el PDF: hora, mensaje del bizum y tipo de comercio.
  const completar = (e, m) => {
    const c = Object.fromEntries(['tx_id', 'momento', 'mensaje', 'mcc'].filter(k => m[k] && !e[k]).map(k => [k, m[k]]));
    if (Object.keys(c).length) enlazar.push({ id: e.id, ...c });
  };
  for (const m of llega) {
    const e = m.tx_id && porTx.get(m.tx_id);
    if (e) { libres.delete(e); completar(e, m); } else resto.push(m);
  }
  const desde = llega.reduce((a, m) => (m.fecha < a ? m.fecha : a), '9999');
  for (const d of [0, -1, 1]) {
    const idx = new Map();
    for (const e of libres) if (!d || (e.fecha_banco || e.fecha) >= desde) {
      const k = clave(e.fecha_banco || e.fecha, e);
      idx.has(k) ? idx.get(k).push(e) : idx.set(k, [e]);
    }
    resto = resto.filter(m => {
      const lista = idx.get(clave(mover(m.fecha, d), m)) || [];
      const n = lista.findIndex(e => (!e.tx_id || !m.tx_id) && (!d || e.tipo === m.tipo));
      if (n < 0) return true;
      const [e] = lista.splice(n, 1);
      libres.delete(e);
      completar(e, m);
      if (e.tipo === 'banco') nombrar.push({ e, m });
      return false;
    });
  }
  nuevos.push(...resto);
  return { nuevos, enlazar, nombrar };
}

// Dinero propio día a día. Mover dinero entre cuentas propias no cuenta: "base" es lo que ya tenía.
export function evolucion(movs, aj, desde, hasta) {
  const fuera = m => m.clase === 'traspaso' || m.clase === 'inversion';
  let v = (aj.base ?? movs.filter(fuera).reduce((s, m) => s + m.importe, 0));
  const dias = {};
  for (const m of movs) if (!fuera(m)) { if (m.fecha < desde) v += m.importe; else dias[m.fecha] = (dias[m.fecha] || 0) + m.importe; }
  const r = [];
  for (const d = new Date(desde + 'T12:00Z'); ; d.setUTCDate(d.getUTCDate() + 1)) {
    const f = d.toISOString().slice(0, 10);
    if (f > hasta) return r;
    r.push({ fecha: f, valor: v += dias[f] || 0 });
  }
}

// Lo que queda de media al mes en el último año, sin contar préstamos.
export function mediaGuardada(movs, desde, hoy) {
  const d = new Date(hoy + 'T12:00Z'); d.setUTCDate(d.getUTCDate() - 364);
  const ini = [d.toISOString().slice(0, 10), desde].sort().at(-1);
  const meses = Math.max(1, (new Date(hoy) - new Date(ini)) / 86400000 / 30.44);
  return movs.filter(m => m.fecha >= ini && !['traspaso', 'inversion', 'prestamo'].includes(m.clase)).reduce((s, m) => s + m.importe, 0) / meses;
}

// Un mismo sitio aunque el banco le añada códigos: "BOLT.EUO2602041035" es Bolt.
export const sitio = c => norma(c).replace(/\b(?=\w*\d)\w+\b/g, '').replace(/ EU$/, '').replace(/ +/g, ' ').trim() || norma(c);
export function agruparSitios(movs) {
  const g = new Map();
  for (const m of movs) { const k = sitio(m.concepto); g.has(k) ? g.get(k).push(m) : g.set(k, [m]); }
  return [...g].map(([id, l]) => ({ id, movs: l, total: l.reduce((s, m) => s + m.importe, 0) })).sort((a, b) => a.total - b.total);
}

// Recta que mejor se ajusta a la evolución. "mes" es lo que sube o baja en un mes medio.
export function tendencia(l) {
  const n = l.length, mx = (n - 1) / 2, my = l.reduce((s, p) => s + p.valor, 0) / n;
  let a = 0, b = 0;
  l.forEach((p, i) => { a += (i - mx) * (p.valor - my); b += (i - mx) ** 2; });
  const k = b ? a / b : 0;
  return { ini: my - k * mx, fin: my + k * mx, mes: k * 30.44 };
}

// Los días que más movieron el dinero: tres subidas y dos bajadas, en orden.
export function momentos(l) {
  const c = l.slice(1).map((p, j) => ({ i: j + 1, fecha: p.fecha, cambio: p.valor - l[j].valor })).sort((a, b) => b.cambio - a.cambio);
  return [...c.slice(0, 3).filter(x => x.cambio > 0), ...c.slice(-2).filter(x => x.cambio < 0)].sort((a, b) => a.i - b.i);
}

const mover = (f, d) => { const x = new Date(f + 'T12:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
const cent = m => Math.round(m.importe * 100);

// "12,50 €", "€12.50" o "1.234,56 €". Otra moneda no sirve: el banco cobrará otra cantidad.
export function importeIphone(t) {
  if (/[$£¥]|[A-Z]{3}/.test(t.replace(/EUR/g, ''))) return null;
  const n = t.replace(/[^\d.,]/g, '').replace(/[.,](?=.*[.,])/g, '').replace(',', '.');
  return +n > 0 ? -Number(n) : null;
}

// Los intereses entran el día 1 y se parecen a lo que da el saldo del mes anterior. Así no se confunden con un bizum.
function interesEsperado(movs, f) {
  const ini = mover(f, -1).slice(0, 8) + '01';
  let saldo = 0, area = 0;
  const dias = {};
  for (const m of movs) if (m.fecha < ini) saldo += m.importe; else if (m.fecha < f) dias[m.fecha] = (dias[m.fecha] || 0) + m.importe;
  for (let d = ini; d < f; d = mover(d, 1)) area += saldo += dias[d] || 0;
  return area / 365 * 0.021;
}

const SIN_NOMBRE = 'Sin nombre';
// Junta lo del banco (día e importe) con lo del iPhone (tienda e importe) y con lo que ya hay.
export function juntar(movs, { lineas, pagos, leido }, aj, hoy) {
  const v = movs.map(m => ({ ...m })), nuevos = [], cambios = new Map();
  const cambiar = (m, c) => { Object.assign(m, c); if (m.id) cambios.set(m.id, { ...cambios.get(m.id), ...c }); };
  const crear = m => { v.push(m); nuevos.push(m); return m; };
  const tienda = c => ({ concepto: c, tipo: 'tarjeta' });
  const catTienda = c => categoriaDe(tienda(c), aj.categorias);
  // El cargo puede llegar al banco hasta cuatro días después de pagar.
  const cerca = (l, desde, importe, f) => l.filter(m => cent(m) === cent({ importe }) && m.fecha >= mover(desde, f[0]) && m.fecha <= mover(desde, f[1])).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  const pagas = new Set(movs.filter(m => m.clase === 'paga').map(m => m.fecha.slice(0, 7)));

  const quedan = [...lineas].sort((a, b) => a.fecha.localeCompare(b.fecha)).filter(l => {
    const m = cerca(v.filter(x => !x.banco_id && !x.pago_id), l.fecha, l.importe, [0, 0]) || cerca(v.filter(x => !x.banco_id && x.pago_id), l.fecha, l.importe, [-4, 1]);
    if (m) cambiar(m, { banco_id: l.id, ...(m.fecha !== l.fecha ? { fecha_banco: l.fecha } : {}) });
    return !m;
  });

  // El banco apunta el día del cargo, a veces posterior. Manda el día en que se pagó con el iPhone.
  for (const p of pagos) {
    const importe = importeIphone(p.importe);
    if (!importe) continue;
    const concepto = p.comercio.trim() || SIN_NOMBRE;
    const sin = cerca(v.filter(x => x.tipo === 'banco' && !x.pago_id), p.fecha, importe, [-1, 4]);
    if (sin) { cambiar(sin, { pago_id: p.id, momento: p.momento ?? null, ...(sin.fecha !== p.fecha ? { fecha: p.fecha, fecha_banco: sin.fecha } : {}), ...tienda(concepto), ...(sin.categoria === 'otros' ? { categoria: catTienda(concepto) } : {}) }); continue; }
    const ya = cerca(v.filter(x => x.tipo === 'tarjeta' && !x.pago_id), p.fecha, importe, [0, 1]);
    if (ya) { cambiar(ya, { pago_id: p.id, momento: ya.momento ?? p.momento ?? null }); continue; }
    const l = cerca(quedan, p.fecha, importe, [-1, 4]);
    if (l) quedan.splice(quedan.indexOf(l), 1);
    else if (p.fecha < mover(hoy, -5)) continue;
    crear({ fecha: p.fecha, fecha_banco: l && l.fecha !== p.fecha ? l.fecha : null, importe, ...tienda(concepto), clase: 'dia', categoria: catTienda(concepto), momento: p.momento ?? null, pago_id: p.id, banco_id: l?.id ?? null });
  }

  // Interés: el ingreso del día 1 más parecido a lo esperado, uno por mes.
  for (const f of new Set(quedan.map(l => l.fecha).filter(f => f.endsWith('-01')))) {
    if (v.some(m => m.clase === 'interes' && m.fecha === f)) continue;
    const e = interesEsperado([...v, ...quedan], f), lejos = l => Math.abs(Math.log(l.importe / e));
    const l = quedan.filter(x => x.fecha === f && x.importe % 1 && x.importe > 0 && e > 0 && lejos(x) < Math.log(1.6)).sort((a, b) => lejos(a) - lejos(b))[0];
    if (!l) continue;
    quedan.splice(quedan.indexOf(l), 1);
    crear({ fecha: f, importe: l.importe, concepto: 'Intereses', tipo: 'interes', clase: 'interes', categoria: null, banco_id: l.id, pago_id: null });
  }

  for (const l of quedan) {
    const m = { fecha: l.fecha, importe: l.importe, concepto: l.nombre || SIN_NOMBRE, tipo: 'banco', banco_id: l.id, pago_id: null };
    m.clase = claseDe(m, aj, pagas);
    if (m.clase === 'paga') { m.tipo = 'transferencia'; m.concepto = l.nombre || movs.find(x => x.clase === 'paga')?.concepto || 'Paga'; }
    m.categoria = categoriaDe(m, aj.categorias);
    crear(m);
  }

  // Un pago del iPhone que el banco no confirma en cinco días no llegó a cobrarse.
  const sobran = leido ? movs.filter(m => m.pago_id && !v.find(x => x.id === m.id).banco_id && !m.nota && !m.manual && m.tx_id == null && m.fecha < mover(leido.slice(0, 10), -5)).map(m => m.id) : [];
  return { nuevos: nuevos.sort((a, b) => a.fecha.localeCompare(b.fecha)), cambios: [...cambios].filter(([id]) => !sobran.includes(id)).map(([id, datos]) => ({ id, datos })), sobran };
}
