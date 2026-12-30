// Recibe del iPhone cada pago con Apple Pay. La clave permite añadir pagos y, al cruzar un tramo, saber cuánto queda del mes. Nada más.
import { createClient } from "npm:@supabase/supabase-js@2";
// Las mismas reglas que la app, fijadas a una versión. Si cambian en js/calculo.js, hay que poner aquí el commit nuevo y volver a publicar.
import * as calculo from "https://raw.githubusercontent.com/user15151515/finanzas/a866a515ed9e6b3b9729e6012557d28a2480a725/js/calculo.js";
import { avisoDe } from "./aviso.js";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const texto = (x: unknown) => (typeof x === "string" ? x : x == null ? "" : JSON.stringify(x)).slice(0, 200);
const ok = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw error; return data; };

async function aviso(user_id: string, pago: number) {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()), mes = hoy.slice(0, 7);
  const antes = new Date(Date.parse(mes + "-01T12:00Z") - 62 * 864e5).toISOString().slice(0, 10);
  const [movs, aj, pendiente, ya] = await Promise.all([
    db.from("movimientos").select("id,fecha,importe,concepto,tipo,clase,categoria,manual,nota,tx_id,banco_id,pago_id,fecha_banco,va_con,partes,momento").eq("user_id", user_id).gte("fecha", antes).order("fecha", { ascending: false }).limit(1000).then(ok),
    db.from("ajustes").select("datos").eq("user_id", user_id).maybeSingle().then(ok),
    db.rpc("banco_pendiente", { u: user_id }).then(ok),
    db.from("iphone_avisos").select("tramo").eq("user_id", user_id).eq("mes", mes).maybeSingle().then(ok),
  ]);
  const a = avisoDe(calculo, { movs: movs!.map((m) => ({ ...m, importe: Number(m.importe) })), pendiente, aj: { paga: 200, limites: [{ desde: "2000-01", valor: 200 }], categorias: {}, titular: "", ...aj?.datos }, hoy, pago, ya: ya?.tramo ?? null });
  if (!a) return null;
  ok(await db.from("iphone_avisos").upsert({ user_id, mes, tramo: a.tramo }));
  return a.texto;
}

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
  const { data: p, error } = await db.from("iphone_pagos").insert({ user_id: u.user_id, dato: { comercio: texto(d.comercio), importe: texto(d.importe), tarjeta: texto(d.tarjeta), otros: Object.keys(d).filter((k) => !["clave", "comercio", "importe", "tarjeta"].includes(k)) } }).select("id").single();
  if (error) { console.error(error.message); return new Response("No se ha guardado", { status: 500 }); }
  // El pago ya está guardado: si el aviso falla, no se pierde nada. Sin importe es una prueba hecha a mano.
  let a: string | null = null;
  try { a = texto(d.importe).trim() ? await aviso(u.user_id, p.id) : "Avisos en marxa"; } catch (x) { console.error("aviso", x instanceof Error ? x.message : JSON.stringify(x)); }
  return Response.json(a ? { aviso: a } : {});
});
