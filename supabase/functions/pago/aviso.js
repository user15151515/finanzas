// Decide si un pago merece aviso: al bajar de 100, 50, 25 y 0 €, una vez por tramo y mes.
const TRAMOS = [0, 25, 50, 100];
const eur = n => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ','));

// "ya" es el tramo más bajo avisado este mes. Devuelve null si no hay nada que decir.
export function avisoDe({ juntar, efectivos, resumen, sugerida }, { movs, pendiente, aj, hoy, pago, ya = null }) {
  const { nuevos, cambios, sobran } = juntar(movs, { ...pendiente, leido: null }, aj, hoy);
  const c = new Map(cambios.map(x => [x.id, x.datos]));
  const todo = [...movs.filter(m => !sobran.includes(m.id)).map(m => ({ ...m, ...c.get(m.id) })), ...nuevos.map((m, i) => ({ ...m, id: `n${i}` }))]
    .filter(m => m.fecha >= (aj.desde || ''));
  // Lo grande o de viaje no cuenta aquí hasta que ella diga si es excepcional.
  const dudas = new Set(todo.filter(sugerida).map(m => m.id));
  const este = todo.find(m => m.pago_id === pago);
  if (!este || dudas.has(este.id)) return null;
  const { queda, limite } = resumen(efectivos(todo).filter(m => !dudas.has(m.id) && !dudas.has(m.va_con)), aj, hoy.slice(0, 7));
  const tramo = TRAMOS.find(t => queda <= t && t < limite);
  if (tramo === undefined || (ya !== null && tramo >= ya)) return null;
  const [a, m, d] = hoy.split('-').map(Number), dias = new Date(Date.UTC(a, m, 0)).getUTCDate() - d;
  return { tramo, texto: `${queda < 0 ? `T'has passat ${eur(-queda)} €` : `Et queden ${eur(queda)} €`} · ${dias ? `${dias} ${dias === 1 ? 'dia' : 'dies'}` : 'últim dia'}` };
}
