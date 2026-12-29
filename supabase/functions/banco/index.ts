// Lee Trade Republic a través de Enable Banking. Solo lectura: aquí no hay ninguna llamada de pago.
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.enablebanking.com";
const APP = "https://user15151515.github.io";
const VUELTA = "https://hpmniynadvrvecxvfctc.supabase.co/functions/v1/banco/vuelta";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...cors, "Content-Type": "application/json" } });
const ok = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw error; return data; };

class Aviso extends Error {}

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
async function eb(ruta: string, cuerpo?: unknown) {
  const r = await fetch(API + ruta, { method: cuerpo ? "POST" : "GET", headers: { Authorization: `Bearer ${await jwt()}`, "Content-Type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(45000) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("enablebanking", ruta.split("?")[0].replace(/[0-9a-f-]{36}/g, "…"), r.status, d.error ?? d.code, d.message); throw new Aviso(`Enable Banking: ${d.message ?? d.error ?? r.status}`); }
  return d;
}

async function buscarBanco() {
  const { aspsps } = await eb("/aspsps?country=ES&psu_type=personal");
  const b = aspsps.find((a: { name: string }) => /trade\s*republic/i.test(a.name));
  if (!b) throw new Aviso("Trade Republic no aparece en España");
  return b as { name: string; country: string; maximum_consent_validity?: number };
}

async function leer(uid: string, params: Record<string, string>) {
  const todo: Record<string, unknown>[] = [];
  let sigue: string | null = null, previa = "";
  for (let n = 0; n < 40; n++) {
    const q = new URLSearchParams({ ...params, ...(sigue ? { continuation_key: sigue } : {}) });
    const d = await eb(`/accounts/${uid}/transactions?${q}`);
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

async function sincronizar(user_id: string, primera = false) {
  const s = ok(await db.from("banco_sesion").select("*").eq("user_id", user_id).maybeSingle());
  if (!s) throw new Aviso("Conecta primero el banco");
  let total = 0;
  for (const c of s.cuentas as { uid: string }[]) {
    const desde = new Date(Date.now() - (primera ? 365 : 14) * 864e5).toISOString().slice(0, 10);
    let l: Record<string, unknown>[];
    try { l = await leer(c.uid, primera ? { date_from: desde, strategy: "longest" } : { date_from: desde }); }
    catch (e) { if (!primera) throw e; l = await leer(c.uid, { date_from: new Date(Date.now() - 85 * 864e5).toISOString().slice(0, 10) }); }
    // Sin identificador del banco, dos pagos iguales el mismo día se distinguen por su orden.
    const veces = new Map<string, number>();
    const filas = l.map((t) => {
      const base = JSON.stringify([t.transaction_id, t.entry_reference, t.booking_date ?? t.transaction_date ?? t.value_date, t.transaction_amount, t.credit_debit_indicator, t.status]);
      const n = (veces.get(base) ?? 0) + 1; veces.set(base, n);
      return { user_id, clave: `${base}#${n}`, dato: t };
    });
    if (filas.length) ok(await db.from("banco_prueba").upsert(filas, { onConflict: "user_id,clave", ignoreDuplicates: true }));
    total += l.length;
  }
  return total;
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
      ok(await db.from("banco_sesion").upsert({ user_id: e.user_id, session_id: s.session_id, cuentas, hasta: s.access?.valid_until ?? null, creado: new Date().toISOString() }));
      if (!cuentas.length) return fin("vacio");
      await sincronizar(e.user_id, true);
      return fin("si");
    } catch (x) { console.error(x instanceof Error ? x.message : x); return fin("error"); }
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
    if (accion === "leer") return json({ leidos: await sincronizar(user.id) });
    if (accion === "estado") {
      const s = ok(await db.from("banco_sesion").select("hasta").eq("user_id", user.id).maybeSingle());
      const { count: banco } = await db.from("banco_prueba").select("*", { count: "exact", head: true }).eq("user_id", user.id);
      const { count: iphone } = await db.from("iphone_prueba").select("*", { count: "exact", head: true }).eq("user_id", user.id);
      return json({ listo: !!(Deno.env.get("EB_APP_ID") && Deno.env.get("EB_PRIVATE_KEY")), hasta: s?.hasta ?? null, conectado: !!s, banco, iphone });
    }
    return json({ error: "Acción desconocida" }, 400);
  } catch (x) {
    console.error(x instanceof Error ? x.message : x);
    return json({ error: x instanceof Aviso ? x.message : "Algo ha fallado. Prueba otra vez" }, 500);
  }
});
