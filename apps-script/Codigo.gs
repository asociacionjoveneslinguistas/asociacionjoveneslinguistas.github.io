// Backend of the Difusión page (asociacionjoveneslinguistas.org/difusion/): emailed codes, submissions,
// notifications with signed Aceptar/Descartar links, confirmation page. Setup and handover: README.md.
// The web app answers only doPost (JSON) and doGet (a plain line). Helpers end in "_"; the functions meant
// for the Sheet menu or the editor refuse to run inside the web app (noDesdeLaWeb_).

const HOJA = { propuestas: 'Propuestas', destinatarios: 'Destinatarios', numero: 'Número' };

const COLUMNAS = [
  'ID', 'Recibido', 'Nombre', 'Correo', 'Institución', 'Tipo', 'Título', 'Fecha límite',
  'Fechas de celebración', 'Enlace', 'Descripción', 'Archivo', 'Autoriza difusión', 'Quiere boletín',
  'Estado', 'Decidido por', 'Decidido el', 'Responsable', 'Fecha de publicación', 'Redes',
  'Boletín', 'Texto para el boletín', 'Fecha en el boletín', 'Etiqueta de la fecha', 'Número de boletín',
];
const ETIQUETAS_FECHA = ['Fecha', 'Inicio', 'Plazo'];
const COL = Object.fromEntries(COLUMNAS.map((c, i) => [c, i + 1]));
const ESTADOS = ['Pendiente', 'Aceptada', 'Programada', 'Publicada', 'Descartada'];

const LIMITE = {
  minutosCodigo: 15,
  codigosPorHora: 3,      // per address
  codigosPorDia: 60,      // all addresses
  intentos: 5,            // wrong codes before the code is dropped
  suscripcionesPorDia: 50,
  bytesArchivo: 10 * 1024 * 1024,
  texto: 300,
  descripcion: 600,
};

const ZONA = 'Europe/Madrid';
const props_ = () => PropertiesService.getScriptProperties();

// ---------- web app ----------

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'general' });
  }
  try {
    if (d.accion === 'codigo') return json_(pedirCodigo_(d));
    if (d.accion === 'enviar') return json_(recibirPropuesta_(d));
    if (d.accion === 'suscribir') return json_(suscribirDesdeWeb_(d));
    if (d.accion === 'propuesta') return json_(verPropuesta_(d));
    if (d.accion === 'decidir') return json_(decidir_(d));
    return json_({ ok: false, error: 'general' });
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, error: 'general' });
  }
}

// The Aceptar/Descartar links open the site's /difusion/decision/ page, which posts here: an Apps Script
// page opened from a browser signed in to several Google accounts is redirected to /u/N/ and fails.
function doGet() {
  return ContentService.createTextOutput('AJL Difusión');
}

// ---------- board decision (signed links) ----------

function verPropuesta_(d) {
  const v = validarEnlace_(d);
  if (!v) return { ok: false, error: 'enlace' };
  const hoja = hoja_(HOJA.propuestas);
  const fila = buscarFila_(hoja, v.id);
  if (!fila) return { ok: false, error: 'fila' };
  return Object.assign({ ok: true, accion: v.accion }, resumen_(leerFila_(hoja, fila)));
}

function decidir_(d) {
  const v = validarEnlace_(d);
  if (!v) return { ok: false, error: 'enlace' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const hoja = hoja_(HOJA.propuestas);
    const fila = buscarFila_(hoja, v.id);
    if (!fila) return { ok: false, error: 'fila' };
    const r = leerFila_(hoja, fila);
    if (r['Estado'] !== 'Pendiente') return Object.assign({ ok: true, hecho: false }, resumen_(r));
    const estado = v.accion === 'aceptar' ? 'Aceptada' : 'Descartada';
    const ahora = new Date();
    hoja.getRange(fila, COL['Estado'], 1, 3).setValues([[estado, v.dest, ahora]]);
    SpreadsheetApp.flush();
    if (estado === 'Aceptada') enviarCorreo_(r['Correo'], correoAceptada_(r));
    Object.assign(r, { 'Estado': estado, 'Decidido por': v.dest, 'Decidido el': ahora });
    return Object.assign({ ok: true, hecho: true }, resumen_(r));
  } finally {
    lock.releaseLock();
  }
}

function resumen_(r) {
  return {
    titulo: String(r['Título']),
    correo: String(r['Correo']),
    estado: String(r['Estado']).toLowerCase(),
    pendiente: r['Estado'] === 'Pendiente',
    por: String(r['Decidido por'] || ''),
    el: r['Decidido el'] instanceof Date ? fechaLarga_(r['Decidido el']) : '',
  };
}

// ---------- code ----------

function pedirCodigo_(d) {
  const correo = correo_(d.correo);
  if (!correo) return { ok: false, error: 'general' };
  const cache = CacheService.getScriptCache();
  const k = huella_(correo);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const n = Number(cache.get('h:' + k) || 0);
    if (n >= LIMITE.codigosPorHora) return { ok: false, error: 'limite' };
    if (!contarHoy_('codigos', LIMITE.codigosPorDia)) return { ok: false, error: 'limite' };
    const codigo = codigoNuevo_();
    cache.put('c:' + k, huella_(codigo + '|' + correo), LIMITE.minutosCodigo * 60);
    cache.remove('i:' + k);
    cache.put('h:' + k, String(n + 1), 3600);
    enviarCorreo_(correo, correoCodigo_(codigo));
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function codigoNuevo_() {
  const hex = Utilities.getUuid().replace(/-/g, '');
  return String(parseInt(hex.slice(0, 12), 16) % 1000000).padStart(6, '0');
}

// ---------- submission ----------

function recibirPropuesta_(d) {
  const correo = correo_(d.correo);
  if (!correo) return { ok: false, error: 'general' };
  const cache = CacheService.getScriptCache();
  const k = huella_(correo);
  const guardado = cache.get('c:' + k);
  if (!guardado) return { ok: false, error: 'caducado' };
  const codigo = String(d.codigo || '').replace(/\D/g, '');
  if (huella_(codigo + '|' + correo) !== guardado) {
    const i = Number(cache.get('i:' + k) || 0) + 1;
    if (i >= LIMITE.intentos) {
      cache.removeAll(['c:' + k, 'i:' + k]);
      return { ok: false, error: 'caducado' };
    }
    cache.put('i:' + k, String(i), LIMITE.minutosCodigo * 60);
    return { ok: false, error: 'codigo' };
  }
  const c = campos_(d.campos || {});
  if (!c) return { ok: false, error: 'general' };
  const archivo = d.archivo ? archivo_(d.archivo) : null;
  if (d.archivo && !archivo) return { ok: false, error: 'archivo' };
  cache.removeAll(['c:' + k, 'i:' + k]);

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let r;
  try {
    const id = idNuevo_();
    let enlaceArchivo = '';
    let blob = null;
    if (archivo) {
      blob = Utilities.newBlob(archivo.bytes, archivo.tipo, id + ' ' + archivo.nombre);
      enlaceArchivo = DriveApp.getFolderById(props_().getProperty('CARPETA_ID')).createFile(blob).getUrl();
    }
    r = {
      'ID': id, 'Recibido': new Date(), 'Nombre': c.nombre, 'Correo': correo, 'Institución': c.institucion,
      'Tipo': c.tipo, 'Título': c.titulo, 'Fecha límite': c.plazo ? fecha_(c.plazo) : '',
      'Fechas de celebración': c.fechas, 'Enlace': c.enlace, 'Descripción': c.descripcion,
      'Archivo': enlaceArchivo, 'Autoriza difusión': 'Sí', 'Quiere boletín': c.boletin ? 'Sí' : 'No',
      'Estado': 'Pendiente', 'Boletín': false,
    };
    const hoja = hoja_(HOJA.propuestas);
    hoja.appendRow(COLUMNAS.map((col) => celda_(r[col] === undefined ? '' : r[col])));
    SpreadsheetApp.flush();
    r.archivoInfo = archivo ? archivo.nombre + ' (' + archivo.tipo.split('/')[1].toUpperCase() + ', ' + tamano_(archivo.bytes.length) + ')' : '';
    r.blob = blob;
  } finally {
    lock.releaseLock();
  }

  for (const dest of destinatarios_()) {
    try {
      enviarCorreo_(dest, correoAviso_(r, dest), r.blob ? [r.blob] : []);
    } catch (err) {
      console.error('aviso ' + dest + ': ' + err);
    }
  }
  if (c.boletin) {
    try {
      suscribir_(correo);
    } catch (err) {
      console.error('suscripción: ' + err);
    }
  }
  return { ok: true };
}

function campos_(c) {
  const t = (v, max) => String(v == null ? '' : v)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
  const r = {
    nombre: t(c.nombre, LIMITE.texto),
    institucion: t(c.institucion, LIMITE.texto),
    tipo: t(c.tipo, 100),
    titulo: t(c.titulo, LIMITE.texto),
    plazo: t(c.plazo, 10),
    fechas: t(c.fechas, LIMITE.texto),
    enlace: t(c.enlace, 2000),
    descripcion: t(c.descripcion, LIMITE.descripcion),
    autoriza: c.autoriza === true,
    boletin: c.boletin === true,
  };
  if (!r.nombre || !r.tipo || !r.titulo || !r.enlace || !r.autoriza) return null;
  if (!/^https?:\/\/[^\s]+$/i.test(r.enlace)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.plazo)) r.plazo = '';
  return r;
}

// Type from the first bytes, not from the name the browser sends.
function archivo_(a) {
  let bytes;
  try {
    bytes = Utilities.base64Decode(String(a.datos || ''));
  } catch (err) {
    return null;
  }
  if (!bytes.length || bytes.length > LIMITE.bytesArchivo) return null;
  const b = (i) => bytes[i] & 0xff;
  const es = (sig) => sig.every((x, i) => b(i) === x);
  let tipo, ext;
  if (es([0x25, 0x50, 0x44, 0x46, 0x2d])) { tipo = 'application/pdf'; ext = 'pdf'; }
  else if (es([0xff, 0xd8, 0xff])) { tipo = 'image/jpeg'; ext = 'jpg'; }
  else if (es([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) { tipo = 'image/png'; ext = 'png'; }
  else return null;
  const base = String(a.nombre || '').replace(/\.[^.]*$/, '')
    .replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 80) || 'archivo';
  return { bytes, tipo, nombre: base + '.' + ext };
}

function idNuevo_() {
  const anio = Utilities.formatDate(new Date(), ZONA, 'yyyy');
  const clave = 'ID_' + anio;
  const n = Number(props_().getProperty(clave) || 0) + 1;
  props_().setProperty(clave, String(n));
  return anio + '-' + String(n).padStart(3, '0');
}

function destinatarios_() {
  const hoja = hoja_(HOJA.destinatarios);
  const n = hoja.getLastRow() - 1;
  if (n < 1) return [];
  return hoja.getRange(2, 1, n, 1).getValues().map((f) => correo_(f[0])).filter(Boolean);
}

// ---------- newsletter subscription (service set in Boletin.gs) ----------

function suscribirDesdeWeb_(d) {
  const correo = correo_(d.correo);
  if (!correo) return { ok: false, error: 'general' };
  if (!contarHoy_('suscripciones', LIMITE.suscripcionesPorDia)) return { ok: false, error: 'limite' };
  return { ok: suscribir_(correo) };
}

// ---------- signed links ----------

function enlaceDecision_(id, accion, dest) {
  const url = props_().getProperty('URL_DECISION') || WEB + '/difusion/decision/';
  return url + '?p=' + encodeURIComponent(id) + '&a=' + accion + '&d=' + encodeURIComponent(dest) +
    '&t=' + firma_(id + '|' + accion + '|' + dest);
}

function validarEnlace_(q) {
  const id = String(q.p || ''), accion = String(q.a || ''), dest = String(q.d || ''), t = String(q.t || '');
  if (!id || !dest || (accion !== 'aceptar' && accion !== 'descartar')) return null;
  if (t !== firma_(id + '|' + accion + '|' + dest)) return null;
  return { id, accion, dest };
}

function firma_(s) {
  return Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(s, clave_())).replace(/=+$/, '');
}

function huella_(s) {
  return firma_('h|' + s);
}

function clave_() {
  const k = props_().getProperty('CLAVE');
  if (!k) throw new Error('Falta CLAVE: ejecuta configurar.');
  return k;
}

// ---------- sheet ----------

function hoja_(nombre) {
  return SpreadsheetApp.openById(props_().getProperty('HOJA_ID')).getSheetByName(nombre);
}

function buscarFila_(hoja, id) {
  const n = hoja.getLastRow() - 1;
  if (n < 1) return 0;
  const ids = hoja.getRange(2, 1, n, 1).getDisplayValues();
  const i = ids.findIndex((f) => f[0] === id);
  return i < 0 ? 0 : i + 2;
}

function leerFila_(hoja, fila) {
  const v = hoja.getRange(fila, 1, 1, COLUMNAS.length).getValues()[0];
  return Object.fromEntries(COLUMNAS.map((c, i) => [c, v[i]]));
}

// Text that Sheets would read as a formula is stored as text.
function celda_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function contarHoy_(nombre, max) {
  const hoy = Utilities.formatDate(new Date(), ZONA, 'yyyyMMdd');
  const clave = 'N_' + nombre + '_' + hoy;
  const p = props_();
  const n = Number(p.getProperty(clave) || 0);
  if (n >= max) return false;
  p.setProperty(clave, String(n + 1));
  p.getKeys().filter((x) => x.startsWith('N_' + nombre + '_') && x !== clave).forEach((x) => p.deleteProperty(x));
  return true;
}

// ---------- small helpers ----------

function correo_(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  return s.length <= 254 && /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/.test(s) ? s : '';
}

function fecha_(iso) {
  return Utilities.parseDate(iso, ZONA, 'yyyy-MM-dd');
}

function tamano_(n) {
  return n >= 1048576
    ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB'
    : Math.max(1, Math.round(n / 1024)) + ' kB';
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function enviarCorreo_(para, m, adjuntos) {
  MailApp.sendEmail({
    to: para,
    subject: m.asunto,
    htmlBody: m.html,
    body: m.texto,
    name: TEXTO.remitente.nombre,
    replyTo: TEXTO.remitente.responderA,
    attachments: adjuntos || [],
  });
}
