// Recibe del iPhone cada pago con Apple Pay. La clave solo permite añadir pagos, no leer nada.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const texto = (x: unknown) => (typeof x === "string" ? x : x == null ? "" : JSON.stringify(x)).slice(0, 200);

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("No encontrado", { status: 404 });
  const crudo = await req.text();
  if (crudo.length > 5000) return new Response("Demasiado largo", { status: 413 });
  let d: Record<string, unknown>;
  try { d = JSON.parse(crudo); } catch { return new Response("No es JSON", { status: 400 }); }
  const clave = texto(d?.clave).trim();
  if (!/^[0-9a-f]{64}$/.test(clave)) return new Response("Clave incorrecta", { status: 401 });
  const { data: u } = await db.from("iphone_clave").select("user_id").eq("clave", clave).maybeSingle();
  if (!u) return new Response("Clave incorrecta", { status: 401 });
  const { error } = await db.from("iphone_prueba").insert({ user_id: u.user_id, dato: { comercio: texto(d.comercio), importe: texto(d.importe), tarjeta: texto(d.tarjeta), otros: Object.keys(d).filter((k) => !["clave", "comercio", "importe", "tarjeta"].includes(k)) } });
  if (error) { console.error(error.message); return new Response("No se ha guardado", { status: 500 }); }
  return new Response("Recibido");
});
