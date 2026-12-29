// Reglas y cuentas. Sin acceso a la red ni a la página.

export const CATEGORIAS = {
  comer: 'Comer fuera', snacks: 'Cafés y snacks', super: 'Súper', fiesta: 'Fiesta',
  transporte: 'Transporte', ropa: 'Ropa y compras', ocio: 'Ocio', viaje: 'Viajes',
  salud: 'Salud', digital: 'Apps y web', amigos: 'Bizums', otros: 'Otros',
};

export const CLASES = {
  dia: 'Cuenta', fuera: 'Excepcional', paga: 'Paga', regalo: 'Regalo',
  prestamo: 'Préstamo', traspaso: 'Traspaso', interes: 'Interés', inversion: 'Inversión', duda: 'Por aclarar',
};

export const HORMIGA = 5;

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

// Decide si un movimiento cuenta para el límite. Lo ambiguo queda en "duda".
export function claseDe(m, aj, pagasVistas) {
  if (m.tipo === 'interes' || m.tipo === 'inversion') return m.tipo;
  if (m.tipo === 'tarjeta') return 'dia';
  const yo = norma(aj.titular).split(' ').filter(Boolean);
  const quien = norma(m.concepto).split(' ');
  if (/^APPLE PAY/.test(quien.join(' '))) return 'traspaso';
  if (yo.length > 1 && quien[0] === yo[0] && quien[1] === yo[1]) return 'traspaso';
  const mes = m.fecha.slice(0, 7);
  if (m.importe === aj.paga && +m.fecha.slice(8) <= 5 && !pagasVistas.has(mes)) {
    pagasVistas.add(mes);
    return 'paga';
  }
  const familia = quien.some(t => yo.slice(1).includes(t) && t.length > 3) ||
    quien.some(t => /^(MAMA|MAMI|PAPA|PAPI|MARE|PARE|ABU|ABUELA|ABUELO|AVIA|AVI|IAIA)$/.test(t));
  if (familia || Math.abs(m.importe) >= limiteDe(aj, mes) * 0.75) return 'duda';
  return 'dia';
}

export function limiteDe(aj, mes) {
  const l = [...(aj.limites || [])].sort((a, b) => a.desde.localeCompare(b.desde));
  let v = l[0]?.valor ?? 200;
  for (const x of l) if (x.desde <= mes) v = x.valor;
  return v;
}

export const viajeDe = (m, viajes) => viajes.find(v => m.fecha >= v.desde && m.fecha <= v.hasta);

export function claseReal(m, viajes) {
  return m.clase === 'dia' && !m.manual && viajeDe(m, viajes) ? 'fuera' : m.clase;
}

const suma = l => Math.round(l.reduce((s, m) => s + m.importe * 100, 0)) / 100;

export function resumen(movs, viajes, aj, mes) {
  const del = movs.filter(m => m.fecha.startsWith(mes)).map(m => ({ ...m, real: claseReal(m, viajes) }));
  const de = c => del.filter(m => m.real === c);
  const dia = de('dia');
  const limite = limiteDe(aj, mes);
  const gastado = -suma(dia) || 0;
  const hormiga = dia.filter(m => m.tipo === 'tarjeta' && m.importe < 0 && m.importe > -HORMIGA);
  const cats = {};
  for (const m of dia) (cats[m.categoria || 'otros'] ??= []).push(m);
  return {
    mes, limite, gastado, queda: Math.round((limite - gastado) * 100) / 100, movs: del, dudas: de('duda').length,
    fuera: -suma(de('fuera')) || 0, regalos: suma(de('regalo')), intereses: suma(de('interes')),
    hormiga, totalHormiga: -suma(hormiga) || 0,
    categorias: Object.entries(cats).map(([id, l]) => ({ id, total: -suma(l) || 0, movs: l })).sort((a, b) => b.total - a.total),
  };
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
