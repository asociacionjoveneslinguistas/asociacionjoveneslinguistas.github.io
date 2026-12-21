// One-off setup, run from the editor by the account that owns the script (README.md, «Puesta en marcha»).

function configurar() {
  noDesdeLaWeb_();
  const p = props_();
  if (!p.getProperty('CLAVE')) {
    const k = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('CLAVE', k.replace(/-/g, ''));
  }
  let libro;
  if (p.getProperty('HOJA_ID')) {
    libro = SpreadsheetApp.openById(p.getProperty('HOJA_ID'));
  } else {
    libro = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.create('AJL Difusión');
    p.setProperty('HOJA_ID', libro.getId());
  }
  prepararPropuestas_(libro);
  prepararDestinatarios_(libro);
  prepararNumero_(libro);
  const sobrante = libro.getSheetByName('Hoja 1') || libro.getSheetByName('Sheet1');
  if (sobrante && libro.getSheets().length > 1) libro.deleteSheet(sobrante);

  if (!p.getProperty('CARPETA_ID')) {
    const carpeta = DriveApp.createFolder('AJL Difusión: archivos');
    p.setProperty('CARPETA_ID', carpeta.getId());
  }
  console.log('Hoja: ' + libro.getUrl());
  console.log('Carpeta: ' + DriveApp.getFolderById(p.getProperty('CARPETA_ID')).getUrl());
  console.log('Cupo de correo restante hoy: ' + MailApp.getRemainingDailyQuota());
}

// Sends the three automatic emails to the person running it, with a sample submission.
function probarCorreos() {
  noDesdeLaWeb_();
  const yo = Session.getEffectiveUser().getEmail();
  const r = {
    'ID': '2026-000', 'Nombre': 'Prueba', 'Correo': yo, 'Institución': '', 'Tipo': 'Seminario, curso o taller',
    'Título': 'Propuesta de prueba', 'Fecha límite': new Date(), 'Fechas de celebración': '',
    'Enlace': WEB + '/difusion/', 'Descripción': '', 'Quiere boletín': 'No', archivoInfo: '',
  };
  enviarCorreo_(yo, correoCodigo_('482913'));
  enviarCorreo_(yo, correoAviso_(r, yo));
  enviarCorreo_(yo, correoAceptada_(r));
}

function prepararPropuestas_(libro) {
  const h = libro.getSheetByName(HOJA.propuestas) || libro.insertSheet(HOJA.propuestas, 0);
  h.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]).setFontWeight('bold');
  h.setFrozenRows(1);
  h.setFrozenColumns(1);
  const filas = h.getMaxRows() - 1;
  h.getRange(2, COL['ID'], filas, 1).setNumberFormat('@');
  h.getRange(2, COL['Recibido'], filas, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  h.getRange(2, COL['Fecha límite'], filas, 1).setNumberFormat('dd/mm/yyyy');
  h.getRange(2, COL['Decidido el'], filas, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  h.getRange(2, COL['Fecha de publicación'], filas, 1).setNumberFormat('dd/mm/yyyy');
  h.getRange(2, COL['Fecha en el boletín'], filas, 1).setNumberFormat('dd/mm/yyyy');
  h.getRange(2, COL['Etiqueta de la fecha'], filas, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(ETIQUETAS_FECHA, true).setAllowInvalid(false).build());
  h.getRange(2, COL['Estado'], filas, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(ESTADOS, true).setAllowInvalid(false).build());
  // Checkbox rule without values: insertCheckboxes() would write FALSE in every row, and appendRow would
  // then add each new submission below the last of them.
  const boletin = h.getRange(2, COL['Boletín'], filas, 1);
  boletin.setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
  const ids = h.getRange(2, COL['ID'], filas, 1).getValues();
  boletin.setValues(boletin.getValues().map((v, i) => [ids[i][0] ? v[0] : '']));
  h.getRange(2, COL['Descripción'], filas, 1).setWrap(true);
  h.getRange(2, COL['Texto para el boletín'], filas, 1).setWrap(true);
}

function prepararDestinatarios_(libro) {
  const h = libro.getSheetByName(HOJA.destinatarios) || libro.insertSheet(HOJA.destinatarios);
  if (!h.getRange(1, 1).getValue()) {
    h.getRange(1, 1, 1, 2).setValues([['Correo', 'Nota']]).setFontWeight('bold');
    h.setFrozenRows(1);
  }
}

function prepararNumero_(libro) {
  const h = libro.getSheetByName(HOJA.numero) || libro.insertSheet(HOJA.numero);
  if (!h.getRange(1, 1).getValue()) {
    h.getRange(1, 1, 5, 2).setValues([
      ['Número', 1],
      ['Fecha', ''],
      ['Asunto', ''],
      ['Apertura', ''],
      ['Noticias de la AJL', ''],
    ]);
    h.getRange(1, 1, 5, 1).setFontWeight('bold');
    h.getRange(2, 2).setNumberFormat('dd/mm/yyyy');
    h.getRange(1, 2, 5, 1).setWrap(true);
    h.setColumnWidth(2, 520);
  }
  h.setColumnWidth(1, 170);
}

// In the web app the script runs as its owner for an anonymous visitor; from the Sheet or the editor it
// runs as the person using it. Only the second case passes.
function noDesdeLaWeb_() {
  const activo = Session.getActiveUser().getEmail();
  if (!activo || activo !== Session.getEffectiveUser().getEmail()) throw new Error('Solo desde la hoja o el editor.');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Difusión')
    .addItem('Preparar boletín', 'prepararBoletin')
    .addToUi();
}
