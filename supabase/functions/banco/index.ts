// Lee Trade Republic a través de Enable Banking. Solo lectura: aquí no hay ninguna llamada de pago.
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.enablebanking.com";
const APP = "https://user15151515.github.io";
const VUELTA = "https://hpmniynadvrvecxvfctc.supabase.co/functions/v1/banco/vuelta";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, "Content-Type": "application/json" } });
const ok = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw error; return data; };

class Aviso extends Error { constructor(m: string, public estado = 0, public codigo = "") { super(m); } }

const b64 = (x: Uint8Array | string) => btoa(typeof x === "string" ? x : String.fromCharCode(...x)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function jwt() {
  const id = Deno.env.get("EB_APP_ID")?.trim(), pem = Deno.env.get("EB_PRIVATE_KEY");
  if (!id || !pem) throw new Aviso("Faltan las claves de Enable Banking");
  if (/RSA PRIVATE KEY/.test(pem)) throw new Aviso("La clave no está en el formato PKCS8");
  let key: CryptoKey;
  try {
    const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\\n|\s/g, "")), (c) => c.charCodeAt(0));
    key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  } catch { throw new Aviso("La clave de Enable Banking no se puede leer. Pega el archivo entero"); }
  const t = Math.floor(Date.now() / 1000);
  const base = b64(JSON.stringify({ typ: "JWT", alg: "RS256", kid: id })) + "." + b64(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: t, exp: t + 600 }));
  return base + "." + b64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(base))));
}
async function eb(ruta: string, cuerpo?: unknown, psu: Record<string, string> = {}): Promise<any> {
  const r = await fetch(API + ruta, { method: cuerpo ? "POST" : "GET", headers: { Authorization: `Bearer ${await jwt()}`, "Content-Type": "application/json", ...psu }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(45000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("enablebanking", ruta.split("?")[0].replace(/[0-9a-f-]{36}/g, "…"), r.status, d.error ?? d.code, d.message); 
    // Si el banco pide más datos de quien está delante, se lee sin ninguno.
    if (Object.keys(psu).length && /PSU_HEADER/.test(JSON.stringify(d))) return eb(ruta, cuerpo);
    throw new Aviso(`Enable Banking: ${d.message ?? d.error ?? r.status}`, r.status, String(d.error ?? d.code ?? "")); }
  return d;
}

async function buscarBanco() {
  const { aspsps } = await eb("/aspsps?country=ES&psu_type=personal");
  const b = aspsps.find((a: { name: string }) => /trade\s*republic/i.test(a.name));
  if (!b) throw new Aviso("Trade Republic no aparece en España");
  return b as { name: string; country: string; maximum_consent_validity?: number };
}

async function leer(uid: string, params: Record<string, string>, psu: Record<string, string>) {
  const todo: Record<string, unknown>[] = [];
  let sigue: string | null = null, previa = "";
  for (let n = 0; n < 40; n++) {
    const q = new URLSearchParams({ ...params, ...(sigue ? { continuation_key: sigue } : {}) });
    const d = await eb(`/accounts/${uid}/transactions?${q}`, undefined, psu);
    const pagina = JSON.stringify(d.transactions ?? []);
    // Trade Republic a veces repite página y clave sin fin.
    if (pagina === previa) break;
    previa = pagina;
    todo.push(...(d.transactions ?? []));
    if (!d.continuation_key || d.continuation_key === sigue) break;
    sigue = d.continuation_key;
  }
  return todo;
}

const HORA = 3600e3;
const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
type Sesion = { user_id: string; cuentas: { uid: string }[]; hasta: string | null; leido: string | null };

// Aparta el turno de lectura: con la app abierta en dos sitios solo lee uno.
async function turno(user_id: string, espera: number) {
  return ok(await db.from("banco_sesion").update({ intento: new Date().toISOString() }).eq("user_id", user_id).gt("hasta", new Date().toISOString())
    .or(`intento.is.null,intento.lt.${new Date(Date.now() - espera).toISOString()}`).select("*").maybeSingle()) as Sesion | null;
}

async function sincronizar(s: Sesion, psu: Record<string, string> = {}, primera = false) {
  try {
    const desde = dia(primera ? Date.now() - 365 * 24 * HORA : Math.min(Date.now(), Date.parse(s.leido ?? "") || Date.now()) - 14 * 24 * HORA);
    for (const c of s.cuentas) {
      let l: any[];
      try { l = await leer(c.uid, primera ? { date_from: desde, strategy: "longest" } : { date_from: desde }, psu); }
      catch (e) { if (!primera) throw e; l = await leer(c.uid, { date_from: dia(Date.now() - 85 * 24 * HORA) }, psu); }
      // El banco no da identificadores: cada movimiento es su día, su importe y su orden entre los iguales.
      const veces = new Map<string, number>(), filas = [];
      for (const t of l) {
        const f = t.booking_date ?? t.transaction_date ?? t.value_date, n = Math.round(Math.abs(Number(t.transaction_amount?.amount)) * 100);
        if (!f || !n || (t.status && t.status !== "BOOK")) continue;
        const base = `${f}|${t.credit_debit_indicator === "DBIT" ? -n : n}`, k = (veces.get(base) ?? 0) + 1;
        veces.set(base, k); filas.push({ user_id: s.user_id, clave: `${base}|${k}`, dato: t });
      }
      if (filas.length) ok(await db.from("banco_lineas").upsert(filas, { onConflict: "user_id,clave" }));
    }
    ok(await db.from("banco_sesion").update({ leido: new Date().toISOString() }).eq("user_id", s.user_id));
  } catch (e) {
    if (e instanceof Aviso) {
      // Permiso retirado o caducado: la app pedirá renovarlo.
      if (/SESSION|CONSENT/i.test(e.codigo)) ok(await db.from("banco_sesion").update({ hasta: new Date().toISOString() }).eq("user_id", s.user_id));
      if (e.estado === 429) ok(await db.from("banco_sesion").update({ intento: new Date(Date.now() + 3 * HORA).toISOString() }).eq("user_id", s.user_id));
    }
    throw e;
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  // Vuelta desde el banco: solo vale con un "state" nuestro, reciente y de un solo uso.
  if (req.method === "GET") {
    const fin = (r: string) => Response.redirect(`${APP}/finanzas/?banco=${r}#ajustes`, 303);
    const state = url.searchParams.get("state") ?? "", code = url.searchParams.get("code");
    if (!url.pathname.endsWith("/vuelta") || !/^[0-9a-f-]{36}$/.test(state)) return new Response("No encontrado", { status: 404 });
    try {
      const e = ok(await db.from("banco_estado").delete().eq("state", state).select("user_id, creado").maybeSingle());
      if (!e || Date.now() - Date.parse(e.creado) > 30 * 60e3 || !code) return fin("no");
      const s = await eb("/sessions", { code });
      const cuentas = (s.accounts ?? []).map((a: Record<string, unknown>) => ({ uid: a.uid, hash: a.identification_hash, nombre: a.name, moneda: a.currency, tipo: a.cash_account_type })).filter((a: { uid: unknown }) => a.uid);
      ok(await db.from("banco_sesion").upsert({ user_id: e.user_id, session_id: s.session_id, cuentas, hasta: s.access?.valid_until ?? null, creado: new Date().toISOString(), intento: new Date().toISOString() }));
      if (!cuentas.length) return fin("vacio");
      const nueva = ok(await db.from("banco_sesion").select("*").eq("user_id", e.user_id).single()) as Sesion;
      // Al renovar basta con lo que falte desde la última lectura.
      await sincronizar(nueva, {}, !nueva.leido);
      return fin("si");
    } catch (x) { console.error(x instanceof Error ? x.message : x); return fin("error"); }
  }

  // Lectura de cada noche, lanzada desde la propia base de datos.
  const tarea = req.headers.get("x-tarea");
  if (tarea) {
    if (!ok(await db.from("banco_tarea").select("clave").eq("clave", tarea).maybeSingle())) return json({ error: "No" }, 401);
    let bien = 0;
    for (const { user_id } of ok(await db.from("banco_sesion").select("user_id")) ?? []) {
      const s = await turno(user_id, HORA);
      if (s) await sincronizar(s).then(() => bien++, (x) => console.error(x instanceof Error ? x.message : x));
    }
    return json({ bien });
  }

  try {
    const { data: { user } } = await db.auth.getUser((req.headers.get("Authorization") ?? "").replace(/^Bearer /, ""));
    if (!user) return json({ error: "Entra primero en la app" }, 401);
    const { accion } = await req.json().catch(() => ({}));
    if (accion === "conectar") {
      const b = await buscarBanco();
      const seg = Math.min(b.maximum_consent_validity ?? 90 * 86400, 180 * 86400) - 3600;
      const { state } = ok(await db.from("banco_estado").insert({ user_id: user.id }).select("state").single())!;
      const { url: ir } = await eb("/auth", { access: { valid_until: new Date(Date.now() + seg * 1000).toISOString() }, aspsp: { name: b.name, country: b.country }, state, redirect_url: VUELTA, psu_type: "personal", language: "es" });
      return json({ url: ir });
    }
    // "abrir" lee como mucho una vez cada hora; "leer", cuando ella lo pide.
    if (accion === "abrir" || accion === "leer") {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim(), ua = req.headers.get("user-agent");
      const s = await turno(user.id, accion === "leer" ? 60e3 : HORA);
      let fallo: string | null = null;
      if (s) await sincronizar(s, ip && ua ? { "Psu-Ip-Address": ip, "Psu-User-Agent": ua } : {}).catch((x) => { console.error(x instanceof Error ? x.message : x); fallo = "El banco no responde ahora"; });
      const e = ok(await db.from("banco_sesion").select("hasta, leido").eq("user_id", user.id).maybeSingle());
      return json({ listo: !!(Deno.env.get("EB_APP_ID") && Deno.env.get("EB_PRIVATE_KEY")), conectado: !!e, hasta: e?.hasta ?? null, leido: e?.leido ?? null, fallo, ...ok(await db.rpc("banco_pendiente", { u: user.id })) as object });
    }
    return json({ error: "Acción desconocida" }, 400);
  } catch (x) {
    console.error(x instanceof Error ? x.message : x);
    return json({ error: x instanceof Aviso ? x.message : "Algo ha fallado. Prueba otra vez" }, 500);
  }
});
