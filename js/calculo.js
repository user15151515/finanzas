// Reglas y cuentas. Sin acceso a la red ni a la página.

export const CATEGORIAS = {
  comer: 'Comer fuera', snacks: 'Cafés y snacks', super: 'Súper', fiesta: 'Fiesta',
  transporte: 'Transporte', ropa: 'Ropa y compras', ocio: 'Ocio', viaje: 'Viajes',
  salud: 'Salud', digital: 'Apps y web', amigos: 'Bizums', otros: 'Otros',
};


export const HORMIGA = 5;
export const GRANDE = 100;

// Cuenta todo salvo lo que se marque. Esto es lo que queda aparte del día a día.
export const APARTE = new Set(['fuera', 'regalo', 'prestamo', 'interes']);
const RESERVA = /AIRBNB|BOOKING|EDREAMS|VUELING|RYANAIR|EASYJET|IBERIA|HOTEL|HOSTEL|RENFE|OUIGO|TRAINLINE/;
export const sugerida = m => m.clase === 'dia' && !m.manual && (Math.abs(m.importe) >= GRANDE || (m.tipo === 'tarjeta' && RESERVA.test(norma(m.concepto))));

const PISTAS = [
  ['viaje', /AIRBNB|BOOKING|EDREAMS|VUELING|RYANAIR|EASYJET|IBERIA|HOTEL|HOSTEL|BOUNCE|RENFE|OUIGO/],
  ['fiesta', /FOURVENUES|\bSALA\b|DISCO|CLUB|XCEED|\bDICE\b|COCKTAIL/],
  ['transporte', /COOLTRA|BOLT|FREE ?NOW|CABIFY|UBER|TAXI|\bTFL\b|RATP|\bTMB\b|\bALSA\b|YEGO|BICING|PARKING|GARAGE|PEAJE|TUNEL|REPSOL|CEPSA|GARE /],
  ['super', /SUPERM|\bSUPER\b|CONDIS|BON ?PREU|BON AREA|ALCAMPO|MERCADONA|CARREFOUR|LIDL|ALDI|CONSUM|COVIRAN|MONOPRIX|TESCO|CAPRABO|MARKET|COALIMENT|ESCLAT|\bDIA\b/],
  ['snacks', /SELECTA|VENDING|ARBITRADE|STARBUCKS|CAFE|KAFE|COFFEE|FORNET|FORN |BAKERY|PANADER|PASTISS|GELAT|IOGURT|YOGURT|GLACE|CHOCOLAT|GROM|CREP/],
  ['salud', /FARMAC|OPTICA|CLINIC|DENTAL|HOSPITAL|FISIO/],
  ['ropa', /ZARA|BERSHKA|PULL ?(AND|&) ?BEAR|STRADIVARIUS|MANGO|H ?& ?M|SHEIN|PRIMARK|VINTED|SINGULARU|BAZAR|ESPORT|DECATHLON|AMAZON|IKEA|SEPHORA|FNAC|^SP |GIFT/],
  ['ocio', /CINE|RENOIR|YELMO|BOWLING|STEAM|PLAYSTATION|NINTENDO|AVENTURA|ATRACC|AQUA|MUSEU|TICKET|GOLF|GYM|FITNESS|PADEL|\bLAND\b|BIG FUN|ENTERTAINMENT/],
  ['digital', /DOMINIO|DOMAIN|RESEND|SPOTIFY|NETFLIX|APPLE|GOOGLE|OPENAI|CLAUDE|ANTHROPIC|SUPABASE|GITHUB|ICLOUD|HBO|DISNEY/],
  ['comer', /RESTAUR|\bREST\b|\bRTE\b|\bBAR\b|TABERNA|BODEGA|VERMUT|PIZZ|BURGER|MCDONALD|KFC|SUSHI|KITCHEN|TAGLIATELLA|DELIVEROO|GLOVO|JUST EAT|UBER ?EATS|TIMESBURG|RIBS|KEBAB|TACO|POKE|FRANKFURT|BISTRO|BRASA|CASA |AREAS |ENTREPA|TOST/],
];

export const norma = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase().replace(/[^A-Z0-9&]+/g, ' ').trim();

export function categoriaDe(m, aprendidas = {}) {
  if (m.tipo === 'transferencia') return 'amigos';
  if (m.tipo !== 'tarjeta') return null;
  const n = norma(m.concepto);
  if (aprendidas[n]) return aprendidas[n];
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

export function agrupar(movs) {
  const dia = movs.filter(m => m.clase === 'dia'), aparte = movs.filter(m => APARTE.has(m.clase));
  const hormiga = dia.filter(m => m.tipo === 'tarjeta' && m.importe < 0 && m.importe > -HORMIGA);
  const porCategoria = l => {
    const cats = {};
    for (const m of l) (cats[m.categoria || 'otros'] ??= []).push(m);
    return Object.entries(cats).map(([id, x]) => ({ id, total: -suma(x) || 0, movs: x })).sort((a, b) => b.total - a.total);
  };
  const gordos = aparte.filter(m => m.clase === 'fuera' && (m.importe < 0 || m.tipo === 'tarjeta'));
  return {
    movs, gastado: -suma(dia) || 0, movsAparte: aparte, aparte: suma(aparte), hormiga, totalHormiga: -suma(hormiga) || 0,
    excepciones: { total: -suma(gordos) || 0, categorias: porCategoria(gordos) },
    categorias: porCategoria(dia),
  };
}

export function resumen(movs, aj, mes) {
  const g = agrupar(movs.filter(m => m.fecha.startsWith(mes))), limite = limiteDe(aj, mes);
  const queda = Math.round((limite - g.gastado) * 100) / 100;
  return { ...g, mes, limite, queda, dia: queda, total: Math.round((queda + g.aparte) * 100) / 100 };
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
  const libres = new Set(hay), nuevos = [], enlazar = [];
  const clave = (f, m) => `${f}|${Math.round(m.importe * 100)}`;
  const porTx = new Map(hay.filter(m => m.tx_id).map(m => [m.tx_id, m]));
  let resto = [];
  for (const m of llega) {
    const e = m.tx_id && porTx.get(m.tx_id);
    if (e) libres.delete(e); else resto.push(m);
  }
  const desde = llega.reduce((a, m) => (m.fecha < a ? m.fecha : a), '9999');
  const mover = (f, d) => { const x = new Date(f + 'T12:00Z'); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
  for (const d of [0, -1, 1]) {
    const idx = new Map();
    for (const e of libres) if (!d || e.fecha >= desde) {
      const k = clave(e.fecha, e);
      idx.has(k) ? idx.get(k).push(e) : idx.set(k, [e]);
    }
    resto = resto.filter(m => {
      const lista = idx.get(clave(mover(m.fecha, d), m)) || [];
      const n = lista.findIndex(e => (!e.tx_id || !m.tx_id) && (!d || e.tipo === m.tipo));
      if (n < 0) return true;
      const [e] = lista.splice(n, 1);
      libres.delete(e);
      if (m.tx_id && !e.tx_id) enlazar.push({ id: e.id, tx_id: m.tx_id });
      return false;
    });
  }
  nuevos.push(...resto);
  return { nuevos, enlazar };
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
