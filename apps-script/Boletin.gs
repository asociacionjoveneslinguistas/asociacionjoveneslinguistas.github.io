// Newsletter through Brevo: double opt-in subscription, and «Preparar boletín» (Sheet menu), which builds
// the issue from the rows marked «Boletín» and leaves it as a draft campaign in Brevo for the board to send.
// Script properties: BOLETIN_CLAVE (Brevo API key), BOLETIN_LISTA, BOLETIN_PLANTILLA_DOI (configurarBoletin).

const BREVO = 'https://api.brevo.com/v3';

const BOLETIN = {
  remitente: { name: 'Asociación de Jóvenes Lingüistas', email: 'boletin@asociacionjoveneslinguistas.org' },
  responderA: 'asociacionjoveneslinguistas@gmail.com',
  confirmado: WEB + '/difusion/?suscripcion=confirmada',
  // Sections in issue order; each form type goes to one section.
  secciones: [
    ['Congresos y jornadas', ['Congreso o jornada', 'Call for papers']],
    ['Seminarios y cursos', ['Seminario, curso o taller']],
    ['Empleo y becas', ['Empleo o beca']],
    ['Premios y ayudas', ['Premio o ayuda']],
    ['Publicaciones', ['Publicación']],
    ['Otros anuncios', ['Otro']],
  ],
  textos: {
    asunto: (n) => 'Boletín de la AJL n.º ' + n,
    antetitulo: (n) => 'Boletín n.º ' + n,
    noticias: 'Noticias de la AJL',
    masInfo: 'Más información',
    sinFecha: 'Sin plazo',
    verEnWeb: 'Ver en la web',
    llamada: {
      titulo: '¿Quieres que difundamos tu anuncio?',
      texto: 'Congresos, cursos, convocatorias u ofertas de empleo: envíanos la información desde la web de la AJL.',
      enlace: 'Envíanos tu anuncio',
    },
    baja: 'Recibes este boletín porque te suscribiste en la web de la AJL.',
    darseDeBaja: 'Darte de baja',
    hecho: (n, k) => 'Borrador del boletín n.º ' + n + ' creado en Brevo con ' + k + ' anuncios. Te hemos enviado una vista previa.',
    vacio: 'No hay anuncios marcados en «Boletín» pendientes de enviar.',
  },
  doi: {
    nombre: 'AJL: confirmación de suscripción',
    asunto: 'Confirma tu suscripción al boletín de la AJL',
    titulo: 'Confirma tu suscripción',
    texto: 'Pulsa el botón para recibir el boletín de la Asociación de Jóvenes Lingüistas.',
    boton: 'Confirmar suscripción',
    pie: 'Si no has pedido suscribirte, ignora este correo: no te escribiremos más.',
  },
};

// ---------- subscription ----------

function suscribir_(correo) {
  const p = props_();
  const clave = p.getProperty('BOLETIN_CLAVE');
  if (!clave || !p.getProperty('BOLETIN_LISTA') || !p.getProperty('BOLETIN_PLANTILLA_DOI')) return false;
  const r = brevo_('post', '/contacts/doubleOptinConfirmation', {
    email: correo,
    includeListIds: [Number(p.getProperty('BOLETIN_LISTA'))],
    templateId: Number(p.getProperty('BOLETIN_PLANTILLA_DOI')),
    redirectionUrl: BOLETIN.confirmado,
  });
  if (r.codigo >= 200 && r.codigo < 300) return true;
  console.error('Brevo DOI ' + r.codigo + ': ' + r.texto);
  return false;
}

// ---------- issue ----------

function prepararBoletin() {
  noDesdeLaWeb_();
  const libro = SpreadsheetApp.openById(props_().getProperty('HOJA_ID'));
  const hoja = libro.getSheetByName(HOJA.propuestas);
  const n = hoja.getLastRow() - 1;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const filas = n < 1 ? [] : hoja.getRange(2, 1, n, COLUMNAS.length).getValues()
    .map((v, i) => Object.assign(Object.fromEntries(COLUMNAS.map((c, j) => [c, v[j]])), { fila: i + 2 }))
    .filter((r) => r['Boletín'] === true && !r['Número de boletín'] && r['Estado'] !== 'Descartada' &&
      !(r['Fecha límite'] instanceof Date && r['Fecha límite'] < hoy));
  if (!filas.length) {
    libro.toast(BOLETIN.textos.vacio, 'Boletín', 10);
    return;
  }

  const num = leerNumero_(libro);
  const html = htmlBoletin_(num, filas);
  const p = props_();
  const r = brevo_('post', '/emailCampaigns', {
    name: 'Boletín n.º ' + num.numero,
    subject: num.asunto,
    previewText: num.apertura.split('\n')[0].slice(0, 140),
    sender: BOLETIN.remitente,
    replyTo: BOLETIN.responderA,
    htmlContent: html,
    mirrorActive: true,
    recipients: { listIds: [Number(p.getProperty('BOLETIN_LISTA'))] },
  });
  if (r.codigo !== 201) throw new Error('Brevo ' + r.codigo + ': ' + r.texto);

  filas.forEach((f) => hoja.getRange(f.fila, COL['Número de boletín']).setValue(num.numero));
  libro.getSheetByName(HOJA.numero).getRange(1, 2).setValue(num.numero + 1);
  const vista = html.replace(/\{\{\s*(mirror|unsubscribe)\s*\}\}/g, '#');
  MailApp.sendEmail({
    to: Session.getActiveUser().getEmail(),
    subject: 'Vista previa: ' + num.asunto,
    htmlBody: vista,
    name: TEXTO.remitente.nombre,
  });
  libro.toast(BOLETIN.textos.hecho(num.numero, filas.length), 'Boletín', 15);
}

function leerNumero_(libro) {
  const v = libro.getSheetByName(HOJA.numero).getRange(1, 2, 5, 1).getValues().map((x) => x[0]);
  const numero = Number(v[0]) || 1;
  const fecha = v[1] instanceof Date ? v[1] : new Date();
  return {
    numero,
    fecha,
    asunto: String(v[2] || '').trim() || BOLETIN.textos.asunto(numero),
    apertura: String(v[3] || '').trim(),
    noticias: String(v[4] || '').trim(),
  };
}

// Poster thumbnails: the file is shared by link so that mail clients can load it.
function miniatura_(enlace) {
  const m = String(enlace || '').match(/\/d\/([\w-]+)/);
  if (!m) return '';
  try {
    DriveApp.getFileById(m[1]).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w400';
  } catch (err) {
    console.error('miniatura ' + m[1] + ': ' + err);
    return '';
  }
}

// ---------- template: agenda layout, one ticket per item ----------

function htmlBoletin_(num, filas) {
  const t = BOLETIN.textos;
  const mesAnio = Utilities.formatDate(num.fecha, ZONA, 'M|yyyy').split('|');
  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre',
    'Octubre', 'Noviembre', 'Diciembre'];
  const cabecera = [t.antetitulo(num.numero), meses[Number(mesAnio[0]) - 1] + ' de ' + mesAnio[1]];

  const partes = [
    `<tr><td align="right" class="pad" style="padding:0 40px 10px;font-family:${FUENTE.texto};font-size:12px;color:${C.tinta};"><a href="{{ mirror }}" style="color:${C.cabeza};font-weight:600;">${esc_(t.verEnWeb)} ↗</a></td></tr>`,
    bandaGrande_(cabecera),
  ];
  if (num.apertura) {
    partes.push(`<tr><td class="pad" style="background:${C.panel};padding:28px 40px 30px;border-radius:0 0 6px 6px;font-family:${FUENTE.texto};font-size:16px;line-height:1.6;color:${C.tinta};">${parrafos_(num.apertura)}</td></tr>`);
  }
  if (num.noticias) {
    partes.push(cabezaSeccion_(t.noticias));
    partes.push(`<tr><td class="pad" style="background:${C.panel};padding:26px 40px 28px;border-radius:16px;font-family:${FUENTE.texto};font-size:15px;line-height:1.6;color:${C.tinta};">${parrafos_(num.noticias)}</td></tr>`);
  }
  for (const [titulo, tipos] of BOLETIN.secciones) {
    const items = filas.filter((f) => tipos.includes(f['Tipo'])).sort((a, b) => ordenFecha_(a) - ordenFecha_(b));
    if (!items.length) continue;
    partes.push(cabezaSeccion_(titulo));
    items.forEach((f) => partes.push(entrada_(f)));
  }
  const otros = filas.filter((f) => !BOLETIN.secciones.some(([, tipos]) => tipos.includes(f['Tipo'])));
  if (otros.length) {
    partes.push(cabezaSeccion_(BOLETIN.secciones[BOLETIN.secciones.length - 1][0]));
    otros.forEach((f) => partes.push(entrada_(f)));
  }
  partes.push(llamada_(), pieBoletin_());
  return documento_(num.asunto, partes.join('\n'), num.apertura);
}

function fechaDe_(f) {
  if (f['Fecha en el boletín'] instanceof Date) return { fecha: f['Fecha en el boletín'], etiqueta: f['Etiqueta de la fecha'] || 'Fecha' };
  if (f['Fecha límite'] instanceof Date) return { fecha: f['Fecha límite'], etiqueta: f['Etiqueta de la fecha'] || 'Plazo' };
  return null;
}

function ordenFecha_(f) {
  const d = fechaDe_(f);
  return d ? d.fecha.getTime() : Number.MAX_SAFE_INTEGER;
}

function entrada_(f) {
  const d = fechaDe_(f);
  const abrev = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'];
  let talon;
  if (d) {
    const dm = Utilities.formatDate(d.fecha, ZONA, 'd|M').split('|');
    talon = `<div style="font-family:${FUENTE.texto};font-size:10px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;color:${C.cabeza};">${esc_(d.etiqueta)}</div>
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:38px;line-height:1.05;color:${C.cabeza};">${Number(dm[0])}</div>
<div style="font-family:${FUENTE.texto};font-size:14px;font-weight:600;color:${C.cabeza};">${abrev[Number(dm[1]) - 1]}</div>`;
  } else {
    talon = `<div style="font-family:${FUENTE.texto};font-size:11px;font-weight:600;letter-spacing:0.12em;text-transform:uppercase;line-height:1.5;color:${C.cabeza};">${esc_(BOLETIN.textos.sinFecha)}</div>`;
  }
  const lineas = [f['Institución'], f['Fechas de celebración']].filter(Boolean).map((l, i) =>
    `<div style="font-family:${FUENTE.texto};font-size:15px;line-height:1.5;color:${C.tinta};${i === 0 ? 'font-weight:600;' : ''}">${esc_(l)}</div>`).join('');
  const texto = String(f['Texto para el boletín'] || f['Descripción'] || '').trim();
  const desc = texto ? `<div style="font-family:${FUENTE.texto};font-size:15px;line-height:1.55;color:${C.tinta};margin-top:10px;">${esc_(texto)}</div>` : '';
  const img = miniatura_(f['Archivo']);
  const miniatura = img
    ? `<td class="thumb" valign="top" width="84" style="width:84px;padding-left:18px;"><img src="${esc_(img)}" width="84" alt="" style="display:block;width:84px;height:auto;border:3px solid ${C.pagina};border-radius:10px;"></td>`
    : '';
  return `<tr><td style="padding:0 0 14px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td class="date" valign="middle" align="center" width="92" style="width:92px;background:${C.banda};border-radius:16px 0 0 16px;padding:18px 6px;">${talon}</td>
<td valign="top" style="background:${C.panel};border-left:3px dashed ${C.pagina};border-radius:0 16px 16px 0;padding:24px 28px 26px 26px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="top">
${etiqueta_(f['Tipo'])}
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:21px;line-height:1.2;color:${C.cabeza};margin:8px 0 8px;">${esc_(f['Título'])}</div>
${lineas}${desc}
<div style="margin-top:14px;"><a href="${esc_(f['Enlace'])}" style="font-family:${FUENTE.texto};font-size:15px;font-weight:600;color:${C.acento};">${esc_(BOLETIN.textos.masInfo)} →</a></div>
</td>${miniatura}</tr></table></td></tr></table></td></tr>`;
}

function bandaGrande_(lineas) {
  const ante = lineas.map((l, i) =>
    `<div style="font-family:${FUENTE.texto};font-size:13px;line-height:1.5;font-weight:${i === 0 ? 600 : 500};letter-spacing:0.06em;color:${C.cabeza};">${esc_(l)}</div>`).join('');
  return `<tr><td class="pad" style="background:${C.banda};padding:32px 40px;border-radius:6px 6px 0 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="bottom">${ante}
<div class="band-name" style="font-family:${FUENTE.titulo};font-weight:800;font-size:34px;line-height:1.08;color:${C.cabeza};margin-top:14px;">Asociación<br>de Jóvenes<br>Lingüistas</div></td>
<td valign="top" align="right" width="104" style="width:104px;"><img class="seal" src="${IMG}sello-blanco.png" width="104" alt="" style="display:block;width:104px;height:auto;border:0;"></td>
</tr></table></td></tr>`;
}

function cabezaSeccion_(titulo) {
  return `<tr><td class="pad" style="padding:34px 40px 12px;font-family:${FUENTE.titulo};font-weight:800;font-size:24px;line-height:1.2;color:${C.cabeza};">${esc_(titulo)}</td></tr>`;
}

function llamada_() {
  const k = BOLETIN.textos.llamada;
  return `<tr><td style="padding:34px 0 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.tinte};border-radius:6px;"><tr><td class="pad" style="padding:26px 40px 28px;">
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:21px;line-height:1.2;color:${C.cabeza};">${esc_(k.titulo)}</div>
<div style="font-family:${FUENTE.texto};font-size:15px;line-height:1.55;color:${C.tintaFuerte};margin-top:8px;">${esc_(k.texto)}</div>
<div style="margin-top:14px;"><a href="${WEB}/difusion/" style="font-family:${FUENTE.texto};font-size:15px;font-weight:600;color:${C.cabeza};">${esc_(k.enlace)} →</a></div>
</td></tr></table></td></tr>`;
}

function pieBoletin_() {
  const t = BOLETIN.textos;
  return pie_().replace(/<\/td><\/tr>\s*$/, `<div style="margin-top:16px;font-family:${FUENTE.texto};font-size:12px;line-height:1.55;color:${C.tintaFuerte};">${esc_(t.baja)} <a href="{{ unsubscribe }}" style="color:${C.cabeza};font-weight:600;">${esc_(t.darseDeBaja)}</a></div>
</td></tr>`);
}

function parrafos_(s) {
  return s.split(/\n\s*\n/).map((p, i) =>
    `<p style="margin:${i ? '12px' : '0'} 0 0;">${esc_(p).replace(/\n/g, '<br>')}</p>`).join('');
}

// ---------- Brevo setup (run once from the editor, after BOLETIN_CLAVE is set) ----------

function configurarBoletin() {
  noDesdeLaWeb_();
  const p = props_();
  if (!p.getProperty('BOLETIN_LISTA')) {
    const carpeta = brevo_('post', '/contacts/folders', { name: 'AJL' });
    if (carpeta.codigo !== 201) throw new Error('Brevo carpeta ' + carpeta.codigo + ': ' + carpeta.texto);
    const lista = brevo_('post', '/contacts/lists', { name: 'Boletín AJL', folderId: carpeta.json.id });
    if (lista.codigo !== 201) throw new Error('Brevo lista ' + lista.codigo + ': ' + lista.texto);
    p.setProperty('BOLETIN_LISTA', String(lista.json.id));
  }
  if (!p.getProperty('BOLETIN_PLANTILLA_DOI')) {
    const k = BOLETIN.doi;
    const cuerpo = banda_() + `
<tr><td class="pad" style="background:${C.panel};padding:28px 40px 32px;border-radius:0 0 6px 6px;font-family:${FUENTE.texto};font-size:16px;line-height:1.6;color:${C.tinta};">
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:23px;line-height:1.2;color:${C.cabeza};">${esc_(k.titulo)}</div>
<p style="margin:12px 0 20px;">${esc_(k.texto)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${C.banda};border-radius:999px;padding:11px 26px;border:1px solid ${C.cabeza};"><a href="{{ params.DOIurl }}" style="font-family:${FUENTE.texto};font-size:15px;font-weight:600;color:${C.cabeza};text-decoration:none;">${esc_(k.boton)}</a></td></tr></table>
<p style="margin:20px 0 0;font-size:14px;">${esc_(k.pie)}</p>
</td></tr>` + pie_();
    const r = brevo_('post', '/smtp/templates', {
      templateName: k.nombre,
      subject: k.asunto,
      sender: BOLETIN.remitente,
      replyTo: BOLETIN.responderA,
      htmlContent: documento_(k.asunto, cuerpo, k.texto),
      isActive: true,
      tag: 'optin',
    });
    if (r.codigo !== 201) throw new Error('Brevo plantilla ' + r.codigo + ': ' + r.texto);
    p.setProperty('BOLETIN_PLANTILLA_DOI', String(r.json.id));
  }
  console.log('Lista ' + p.getProperty('BOLETIN_LISTA') + ', plantilla DOI ' + p.getProperty('BOLETIN_PLANTILLA_DOI'));
}

function brevo_(metodo, ruta, cuerpo) {
  const r = UrlFetchApp.fetch(BREVO + ruta, {
    method: metodo,
    contentType: 'application/json',
    headers: { 'api-key': props_().getProperty('BOLETIN_CLAVE'), accept: 'application/json' },
    payload: cuerpo ? JSON.stringify(cuerpo) : undefined,
    muteHttpExceptions: true,
  });
  const texto = r.getContentText();
  let json = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch (err) {
    json = null;
  }
  return { codigo: r.getResponseCode(), texto, json };
}
