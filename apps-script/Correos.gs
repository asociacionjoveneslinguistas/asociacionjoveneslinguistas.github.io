// Texts and HTML of the automatic emails. Every Spanish text the emails show is in TEXTO; the layout follows the site's design.md (600 px tables, inline styles).

const WEB = 'https://asociacionjoveneslinguistas.org';
const IMG = WEB + '/imagenes/correo/';

const TEXTO = {
  remitente: {
    nombre: 'Asociación de Jóvenes Lingüistas',
    responderA: 'asociacionjoveneslinguistas@gmail.com',
  },
  direccion: [
    'Departamento de Lengua Española, Lingüística y Teoría de la Literatura',
    'Facultad de Filología. Universidad de Sevilla',
    'Calle Palos de la Frontera, 41004, Sevilla, España',
  ],
  redes: [
    ['instagram', 'Instagram', 'https://www.instagram.com/ajl_info/'],
    ['x', 'X', 'https://x.com/ajl_info'],
    ['bluesky', 'Bluesky', 'https://bsky.app/profile/ajl-info.bsky.social'],
    ['envelope', 'Correo', 'mailto:asociacionjoveneslinguistas@gmail.com'],
  ],
  codigo: {
    asunto: 'Tu código para confirmar el envío a la AJL',
    titulo: 'Tu código de confirmación',
    texto: 'Escribe este código en la página de la AJL para confirmar tu propuesta de difusión:',
    pie: 'Caduca en 15 minutos. Si no has pedido este código, puedes ignorar este correo.',
  },
  aviso: {
    asunto: (r) => 'Nueva propuesta de difusión: ' + r['Título'],
    antetitulo: 'Nueva propuesta de difusión',
    campos: [
      ['Enviada por', (r) => r['Nombre']],
      ['Correo', (r) => r['Correo'] + ' (verificado)'],
      ['Institución', (r) => r['Institución'] || 'Sin indicar'],
      ['Tipo', (r) => r['Tipo']],
      ['Fecha límite', (r) => (r['Fecha límite'] ? fechaLarga_(r['Fecha límite']) : 'Sin fecha')],
      ['Celebración', (r) => r['Fechas de celebración'] || 'Sin indicar'],
      ['Enlace', (r) => r['Enlace']],
      ['Descripción', (r) => r['Descripción'] || 'Sin indicar'],
      ['Archivo', (r) => r.archivoInfo || 'Sin archivo'],
      ['Quiere el boletín', (r) => r['Quiere boletín']],
      ['Referencia', (r) => r['ID']],
    ],
    aceptar: 'Aceptar',
    descartar: 'Descartar',
    hoja: 'Abrir en la hoja',
    nota: 'Tendrás que confirmar la decisión en la página que se abre. Si ya ha decidido otra persona de la Junta Directiva, lo verás allí.',
  },
  aceptada: {
    asunto: 'La AJL difundirá tu anuncio',
    titulo: 'Hemos aceptado tu anuncio',
    texto: (r) => 'La Junta Directiva de la Asociación de Jóvenes Lingüistas ha aceptado tu propuesta «' + r['Título'] +
      '» y la difundirá en sus redes sociales.',
    pie: 'Gracias por contar con la AJL.',
  },
};

// ---------- colours and type (design.md) ----------

const C = {
  panel: '#ffffff', pagina: '#e7ede7', banda: '#93b392', tinta: '#444444', tintaFuerte: '#3a3a3a',
  cabeza: '#283d4b', acento: '#537853', tinte: '#a8c2a7',
};
const FUENTE = {
  titulo: "Spectral, Georgia, 'Times New Roman', serif",
  texto: "'General Sans', Arial, Helvetica, sans-serif",
};
const ENLACES_FUENTES =
  '<link href="https://fonts.googleapis.com/css2?family=Spectral:wght@800&display=swap" rel="stylesheet">' +
  '<link href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap" rel="stylesheet">';

// ---------- emails ----------

function correoCodigo_(codigo) {
  const k = TEXTO.codigo;
  const visible = codigo.slice(0, 3) + ' ' + codigo.slice(3);
  const cuerpo = banda_() + `
<tr><td class="pad" style="background:${C.panel};padding:28px 40px 32px;border-radius:0 0 6px 6px;font-family:${FUENTE.texto};font-size:16px;line-height:1.6;color:${C.tinta};">
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:23px;line-height:1.2;color:${C.cabeza};">${esc_(k.titulo)}</div>
<p style="margin:12px 0 18px;">${esc_(k.texto)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="background:${C.pagina};border-radius:6px;"><tr><td style="padding:14px 28px;font-family:${FUENTE.titulo};font-weight:800;font-size:40px;letter-spacing:0.12em;color:${C.cabeza};">${visible}</td></tr></table>
<p style="margin:18px 0 0;font-size:14px;">${esc_(k.pie)}</p>
</td></tr>` + pie_();
  return {
    asunto: k.asunto,
    html: documento_(k.asunto, cuerpo, visible),
    texto: k.titulo + '\n\n' + k.texto + '\n\n' + visible + '\n\n' + k.pie,
  };
}

function correoAviso_(r, dest) {
  const k = TEXTO.aviso;
  const filas = k.campos.map(([etiqueta, f]) => {
    const v = String(f(r));
    const valor = etiqueta === 'Enlace'
      ? `<a href="${esc_(v)}" style="color:${C.acento};">${esc_(v)}</a>`
      : esc_(v);
    return `<tr><td valign="top" style="padding:7px 16px 7px 0;width:150px;font-family:${FUENTE.texto};font-size:13px;font-weight:600;color:${C.cabeza};">${esc_(etiqueta)}</td>` +
      `<td valign="top" style="padding:7px 0;font-family:${FUENTE.texto};font-size:14px;line-height:1.5;color:${C.tinta};word-break:break-word;">${valor}</td></tr>`;
  }).join('');
  const boton = (texto, url, fondo) =>
    `<td style="background:${fondo};border-radius:999px;padding:11px 24px;border:1px solid ${C.cabeza};"><a href="${esc_(url)}" style="font-family:${FUENTE.texto};font-size:15px;font-weight:600;color:${C.cabeza};text-decoration:none;">${esc_(texto)}</a></td>`;
  const hoja = 'https://docs.google.com/spreadsheets/d/' + props_().getProperty('HOJA_ID') + '/edit';
  const cuerpo = banda_() + `
<tr><td class="pad" style="background:${C.panel};padding:26px 40px 30px;border-radius:0 0 6px 6px;">
${etiqueta_(k.antetitulo)}
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:23px;line-height:1.2;color:${C.cabeza};margin:8px 0 16px;">${esc_(r['Título'])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}</table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px;"><tr>
${boton(k.aceptar, enlaceDecision_(r['ID'], 'aceptar', dest), C.banda)}
<td style="padding-left:12px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${boton(k.descartar, enlaceDecision_(r['ID'], 'descartar', dest), C.panel)}</tr></table></td>
<td style="padding-left:20px;"><a href="${esc_(hoja)}" style="font-family:${FUENTE.texto};font-size:15px;font-weight:600;color:${C.acento};text-decoration:none;">${esc_(k.hoja)} →</a></td>
</tr></table>
<p style="margin:18px 0 0;font-family:${FUENTE.texto};font-size:13px;line-height:1.55;color:${C.tintaFuerte};">${esc_(k.nota)}</p>
</td></tr>`;
  const texto = k.antetitulo + '\n\n' + r['Título'] + '\n\n' +
    k.campos.map(([e, f]) => e + ': ' + f(r)).join('\n') + '\n\n' +
    k.aceptar + ': ' + enlaceDecision_(r['ID'], 'aceptar', dest) + '\n' +
    k.descartar + ': ' + enlaceDecision_(r['ID'], 'descartar', dest) + '\n' + k.hoja + ': ' + hoja;
  return { asunto: k.asunto(r), html: documento_(k.asunto(r), cuerpo, r['Título']), texto };
}

function correoAceptada_(r) {
  const k = TEXTO.aceptada;
  const cuerpo = banda_() + `
<tr><td class="pad" style="background:${C.panel};padding:28px 40px 32px;border-radius:0 0 6px 6px;font-family:${FUENTE.texto};font-size:16px;line-height:1.6;color:${C.tinta};">
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:23px;line-height:1.2;color:${C.cabeza};">${esc_(k.titulo)}</div>
<p style="margin:12px 0 0;">${esc_(k.texto(r))}</p>
<p style="margin:14px 0 0;">${esc_(k.pie)}</p>
</td></tr>` + pie_();
  return {
    asunto: k.asunto,
    html: documento_(k.asunto, cuerpo, k.texto(r)),
    texto: k.titulo + '\n\n' + k.texto(r) + '\n\n' + k.pie,
  };
}

// ---------- shared pieces ----------

function documento_(titulo, cuerpo, preencabezado) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc_(titulo)}</title>
${ENLACES_FUENTES}
<style>
  body { margin: 0; padding: 0; background: ${C.pagina}; }
  a { text-decoration: none; }
  @media (max-width: 620px) {
    .wrap { width: 100% !important; }
    .pad { padding-left: 20px !important; padding-right: 20px !important; }
    .band-name { font-size: 28px !important; }
    .seal { width: 72px !important; height: auto !important; }
    .thumb { width: 72px !important; }
    .thumb img { width: 72px !important; height: auto !important; }
    .date { width: 64px !important; }
  }
</style></head>
<body style="margin:0;padding:0;background:${C.pagina};">
<div style="display:none;max-height:0;overflow:hidden;">${esc_(preencabezado || '')}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.pagina};">
<tr><td align="center" style="padding:24px 0 40px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;">
${cuerpo}
</table></td></tr></table></body></html>`;
}

function banda_() {
  return `<tr><td class="pad" style="background:${C.banda};padding:22px 40px;border-radius:6px 6px 0 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="middle"><div style="font-family:${FUENTE.titulo};font-weight:800;font-size:20px;line-height:1.08;color:${C.cabeza};">Asociación de Jóvenes Lingüistas</div></td>
<td valign="top" align="right" width="56" style="width:56px;"><img src="${IMG}sello-blanco.png" width="56" alt="" style="display:block;width:56px;height:auto;border:0;"></td>
</tr></table></td></tr>`;
}

function pie_() {
  const iconos = TEXTO.redes.map(([n, alt, url]) =>
    `<a href="${url}" style="display:inline-block;margin-right:14px;"><img src="${IMG}${n}.png" width="22" height="22" alt="${alt}" style="display:block;border:0;"></a>`).join('');
  return `<tr><td style="padding:34px 0 0;"></td></tr>
<tr><td class="pad" style="background:${C.banda};padding:28px 40px 30px;border-radius:6px;">
<div style="font-family:${FUENTE.titulo};font-weight:800;font-size:19px;line-height:1.2;color:${C.cabeza};">Asociación de Jóvenes Lingüistas</div>
<div style="font-family:${FUENTE.texto};font-size:13px;line-height:1.55;color:${C.tintaFuerte};margin-top:8px;">${TEXTO.direccion.map(esc_).join('<br>')}</div>
<div style="margin-top:16px;">${iconos}</div>
</td></tr>`;
}

function etiqueta_(texto) {
  return `<span style="font-family:${FUENTE.texto};font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${C.cabeza};">${esc_(texto)}</span>`;
}

function esc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fechaLarga_(d) {
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre',
    'octubre', 'noviembre', 'diciembre'];
  const f = Utilities.formatDate(d, ZONA, 'd|M|yyyy').split('|');
  return Number(f[0]) + ' de ' + meses[Number(f[1]) - 1] + ' de ' + f[2];
}
