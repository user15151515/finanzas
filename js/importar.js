// Lee el extracto de Trade Republic, en CSV o PDF. Todo ocurre en el dispositivo.

const MES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, sept: 9, oct: 10, nov: 11, dic: 12 };

// Se queda con el nombre: fuera IBAN, teléfonos y tipos de cambio.
export function limpiar(s) {
  return (s || '')
    .replace(/^(Incoming|Outgoing) transfer (from|for|to)\s+/i, '')
    .replace(/\s*\([^)]*\d{5,}[^)]*\)/g, '')
    .replace(/,\s*[\d.,]+\s*\S{1,3},\s*exchange rate.*$/i, '')
    .replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/g, '')
    .replace(/null$/, '').replace(/\s+/g, ' ').trim() || 'Sin nombre';
}

export function leerTextoPDF(texto) {
  const num = s => Number(s.replace(/\./g, '').replace(',', '.'));
  const saldoInicial = texto.match(/Cuenta corriente\s+([\d.]+,\d\d)\s*€/);
  if (!saldoInicial) throw new Error('No parece un extracto de cuenta de Trade Republic');
  const re = /(\d\d)\s+(ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic)\s+(20\d\d)\s+(Transferencia|Operar|Interés|Rentabilidad|Transacción\s+con\s+tarjeta)\s+([\s\S]*?)\s*([\d.]+,\d\d)\s*€\s+(-?[\d.]+,\d\d)\s*€/g;
  let saldo = num(saldoInicial[1]);
  const filas = [];
  for (const [, d, m, a, t, desc, imp, sal] of texto.matchAll(re)) {
    const nuevo = num(sal), importe = Math.round((nuevo - saldo) * 100) / 100;
    if (Math.abs(Math.abs(importe) - num(imp)) > 0.001) throw new Error(`El extracto no cuadra el ${d} ${m} ${a}`);
    saldo = nuevo;
    filas.push({
      fecha: `${a}-${String(MES[m]).padStart(2, '0')}-${d}`, importe, tx_id: null,
      concepto: t === 'Interés' ? 'Intereses' : limpiar(desc.replace(/\s+/g, ' ')),
      tipo: t.startsWith('Trans') ? (t.startsWith('Transf') ? 'transferencia' : 'tarjeta') : t === 'Interés' ? 'interes' : 'inversion',
    });
  }
  const titular = texto.match(/BIC\s+\S+\s*\n\s*([^\n]+)/)?.[1].trim();
  return { filas, titular };
}

function partirCSV(t) {
  const cab = t.slice(0, t.indexOf('\n') + 1 || undefined);
  const sep = [',', ';', '\t'].sort((a, b) => cab.split(b).length - cab.split(a).length)[0];
  const filas = [[]];
  let c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === sep) { filas.at(-1).push(c); c = ''; }
    else if (x === '\n') { filas.at(-1).push(c); c = ''; filas.push([]); }
    else if (x !== '\r') c += x;
  }
  filas.at(-1).push(c);
  return filas.filter(f => f.some(v => v.trim()));
}

const numero = s => {
  s = (s || '').trim();
  if (!s) return 0;
  if (s.includes(',') && s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return Number(s) || 0;
};

const local = s => {
  const d = new Date(s);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function leerCSV(texto) {
  const [cab, ...filas] = partirCSV(texto.replace(/^\uFEFF/, ''));
  const col = Object.fromEntries((cab || []).map((c, i) => [c.trim().toLowerCase(), i]));
  if (!('amount' in col) || !('date' in col || 'datetime' in col)) throw new Error('El CSV no tiene las columnas de Trade Republic');
  const res = [];
  for (const f of filas) {
    const v = k => (k in col ? (f[col[k]] || '').trim() : '');
    const importe = Math.round((numero(v('amount')) + numero(v('fee')) + numero(v('tax'))) * 100) / 100;
    const fecha = /^\d{4}-\d\d-\d\d$/.test(v('date')) ? v('date') : local(v('datetime') || v('date'));
    if (!importe) continue;
    if (!/^\d{4}-\d\d-\d\d$/.test(fecha)) throw new Error('No entiendo las fechas del CSV');
    const t = `${v('category')} ${v('type')}`.toUpperCase();
    const tipo = /INTEREST/.test(t) ? 'interes'
      : /TRADING|DELIVERY|CORPORATE|DIVIDEND|\bBUY\b|\bSELL\b|SAVEBACK|ROUND/.test(t) ? 'inversion'
        : /CARD/.test(t) ? 'tarjeta' : 'transferencia';
    const nombre = tipo === 'transferencia' ? v('counterparty_name') || v('description') || v('name') : v('name') || v('description') || v('counterparty_name');
    const cuando = /T|\d \d\d:/.test(v('datetime')) ? new Date(v('datetime')) : null;
    const extra = { momento: cuando && !isNaN(cuando) ? cuando.toISOString() : null, mensaje: v('payment_reference').slice(0, 200) || null, mcc: /^\d{3,4}$/.test(v('mcc_code')) ? v('mcc_code').padStart(4, '0') : null };
    res.push({ fecha, importe, tipo, ...extra, tx_id: v('transaction_id') || null, concepto: tipo === 'interes' ? 'Intereses' : limpiar(nombre) });
  }
  res.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return { filas: res };
}

export async function textoDePDF(datos, pdfjs) {
  const doc = await pdfjs.getDocument({ data: datos }).promise;
  let t = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    let y = null;
    for (const i of items) {
      if (!i.str) { continue; }
      const nueva = y !== null && Math.abs(i.transform[5] - y) > 2;
      t += (nueva ? '\n' : ' ') + i.str;
      y = i.transform[5];
    }
    t += '\n';
  }
  return t.replace(/ {2,}/g, ' ');
}

export async function leerArchivo(archivo) {
  if (/\.pdf$/i.test(archivo.name) || archivo.type === 'application/pdf') {
    const pdfjs = await import('../vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
    return leerTextoPDF(await textoDePDF(new Uint8Array(await archivo.arrayBuffer()), pdfjs));
  }
  return leerCSV(await archivo.text());
}
