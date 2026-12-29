// Acceso a Supabase. La clave es pública por diseño: cada fila solo la ve su dueño (RLS).
const sb = window.supabase.createClient('https://hpmniynadvrvecxvfctc.supabase.co', 'sb_publishable_tE8Mocv_FKXJHRvDxWHSQA_mt2Q3Fz5');
const ok = ({ data, error }) => { if (error) throw error; return data; };

// Si falla la red al renovar, la sesión sigue guardada: se avisa en vez de pedir la contraseña.
export async function sesion() {
  const { data, error } = await sb.auth.getSession();
  if (!data.session && error && Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k))) throw error;
  return data.session;
}
export const entrar = async (email, password) => ok(await sb.auth.signInWithPassword({ email, password }));
export const salir = () => sb.auth.signOut();

export async function cargar() {
  const movs = [];
  for (let n = 0; ; n += 1000) {
    const t = ok(await sb.from('movimientos').select('id,fecha,importe,concepto,tipo,clase,categoria,manual,orden,tx_id,nota,banco_id,pago_id,fecha_banco,va_con,partes,afinar,revisado,momento,mensaje,mcc')
      .order('fecha', { ascending: false }).order('orden', { ascending: false }).order('id').range(n, n + 999));
    movs.push(...t.map(m => ({ ...m, importe: Number(m.importe) })));
    if (t.length < 1000) break;
  }
  const aj = ok(await sb.from('ajustes').select('datos').maybeSingle());
  return { movs, ajustes: aj?.datos || {} };
}
export async function insertar(filas) {
  for (let i = 0; i < filas.length; i += 500) ok(await sb.from('movimientos').insert(filas.slice(i, i + 500)));
}
export const cambiar = async (ids, datos) => {
  for (let i = 0; i < ids.length; i += 100) ok(await sb.from('movimientos').update(datos).in('id', ids.slice(i, i + 100)));
};
export async function enlazar(l) {
  for (let i = 0; i < l.length; i += 20) await Promise.all(l.slice(i, i + 20).map(async ({ id, ...c }) => ok(await sb.from('movimientos').update(c).eq('id', id))));
}
export async function guardarAjustes(datos) {
  const { user } = await sesion();
  ok(await sb.from('ajustes').upsert({ user_id: user.id, datos }));
}

// Conexión automática. Las claves del banco viven en Supabase y nunca llegan aquí.
export async function banco(accion) {
  const { data, error } = await sb.functions.invoke('banco', { body: { accion } });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message);
  return data;
}
// Los índices únicos de banco_id y pago_id impiden duplicar si la app está abierta en dos sitios.
export async function insertarBanco(filas) {
  for (const f of filas) { const { error } = await sb.from('movimientos').insert(f); if (error && error.code !== '23505') throw error; }
}
export async function borrar(ids) { if (ids.length) ok(await sb.from('movimientos').delete().in('id', ids)); }
export async function claveIphone() {
  const hay = ok(await sb.from('iphone_clave').select('clave').maybeSingle());
  if (hay) return hay.clave;
  const { user } = await sesion();
  return ok(await sb.from('iphone_clave').insert({ user_id: user.id }).select('clave').single()).clave;
}
