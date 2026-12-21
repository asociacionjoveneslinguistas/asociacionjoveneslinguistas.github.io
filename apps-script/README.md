# Difusión: script de Google Apps Script

Este script atiende la página «Difusión» de la web (`/difusion/`). Recibe las propuestas que alguien quiere que la AJL difunda, comprueba la dirección de quien las envía con un código de seis cifras, guarda cada propuesta en una hoja de cálculo y el cartel en una carpeta de Drive, avisa por correo a las direcciones de la pestaña «Destinatarios» y registra quién acepta o descarta cada propuesta.

La web solo guarda la dirección del script (`accion` en `data/difusion.yaml`). Todo lo demás vive en la cuenta de Google que es propietaria del script.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `Codigo.gs` | Atención a la web (`doPost`): código, propuesta, decisión de la Junta, enlaces firmados, límites |
| `Correos.gs` | Textos de los correos automáticos (objeto `TEXTO`) y su diseño |
| `Configurar.gs` | Puesta en marcha: hoja, pestañas, carpeta, clave; correo de prueba |
| `Boletin.gs` | Boletín con Brevo: alta con doble confirmación, menú «Preparar boletín», plantilla del número |
| `appsscript.json` | Manifiesto: zona horaria, permisos, acceso de la aplicación web |

Los textos de los correos están en `TEXTO` (`Correos.gs`) y los del boletín en `BOLETIN` (`Boletin.gs`); los de las páginas «Difusión» y de decisión, en `data/difusion.yaml`, que también se edita desde Pages CMS. Para cambiar una frase basta con editarla en el editor de Apps Script y publicar una versión nueva de la implementación (véase «Cambiar el código»).

## Cómo funciona

1. Quien envía rellena el formulario y pulsa «Enviar». La página manda solo la dirección; el script genera un código, guarda su huella durante 15 minutos y lo envía por correo.
2. La persona escribe el código. La página manda la propuesta completa y el archivo; el script comprueba el código (cinco intentos como máximo), comprueba que el archivo es PDF, JPG o PNG por sus primeros bytes y que no pasa de 10 MB, guarda el archivo en la carpeta y añade una fila a «Propuestas».
3. Cada dirección de «Destinatarios» recibe un aviso con la propuesta, el archivo adjunto y los botones «Aceptar» y «Descartar». Cada botón abre la página `/difusion/decision/` de la web, que muestra la propuesta y pide confirmar; solo al pulsar «Confirmar» cambia la fila. Así, los filtros de correo que abren los enlaces por su cuenta no deciden nada. Esa página forma parte de la web porque las páginas de Apps Script fallan en los navegadores con varias cuentas de Google iniciadas.
4. La hoja anota el estado, la dirección que decidió y la fecha. Si se acepta, quien envió la propuesta recibe un correo; si se descarta, no recibe nada.

Límites: tres códigos por dirección y hora, 60 códigos al día en total, 50 altas en el boletín al día. Los enlaces de los avisos llevan una firma calculada con la clave guardada en las propiedades del script; un enlace alterado no sirve.

## La hoja

- «Propuestas»: una fila por propuesta. El script rellena las columnas de la propuesta y el estado inicial («Pendiente»). La Junta rellena «Responsable», «Fecha de publicación», «Redes», «Boletín» y «Texto para el boletín». El estado pasa a «Programada» o «Publicada» a mano cuando corresponda.
- «Destinatarios»: una dirección por fila en la columna A. Se cambia al renovarse la Junta.
- Conservación: la página «Difusión» indica que los datos se guardan durante un año. Una vez al año, la Junta borra las filas de «Propuestas» de más de un año y sus archivos de la carpeta de Drive.
- «Número»: datos del próximo boletín (número, fecha, asunto, texto de apertura y noticias de la AJL). El asunto, si se deja vacío, es «Boletín de la AJL n.º» seguido del número.

## Boletín

El boletín se envía con Brevo, desde la cuenta de Brevo de la asociación. La dirección del remitente es `boletin@asociacionjoveneslinguistas.org`; las respuestas van al correo de la AJL. El dominio está autenticado en Brevo con registros DNS en Porkbun, de modo que esa dirección no necesita buzón.

Altas: el recuadro «Boletín» de la página «Difusión» y la casilla del formulario llaman al script, que pide a Brevo el correo de doble confirmación. La persona entra en la lista solo cuando pulsa el botón de ese correo. Brevo guarda la fecha de la confirmación; cada número lleva el enlace para darse de baja.

Para preparar un número:

1. En «Propuestas», marcar «Boletín» en las filas que deben salir. Si hace falta, escribir «Texto para el boletín» (si no, sale la descripción) y elegir otra fecha para el talón con «Fecha en el boletín» y «Etiqueta de la fecha» (Fecha, Inicio o Plazo). Sin esas dos columnas, el talón muestra la fecha límite con la etiqueta «Plazo».
2. En «Número», revisar la fecha, el asunto, la apertura y las noticias.
3. Menú «Difusión», «Preparar boletín». El script reúne las filas marcadas que aún no han salido en ningún número, cuyo plazo no ha pasado y que no están descartadas; las ordena por secciones y por fecha; crea el número como borrador en Brevo; envía una vista previa a quien lo ejecuta; escribe el número en «Número de boletín» de esas filas y suma uno en «Número».
4. En Brevo, «Campañas», abrir el borrador, revisarlo y enviarlo o programarlo.

Los carteles de las propuestas que salen en el boletín pasan a ser visibles para quien tenga el enlace, porque el correo los carga desde Drive.

El plan gratuito de Brevo admite 300 correos al día: con más suscriptores, el envío termina al día siguiente.

## Puesta en marcha

1. En Google Drive, con la cuenta que será propietaria, crear una hoja de cálculo llamada «AJL Difusión» y abrir «Extensiones», «Apps Script». Si el navegador tiene varias cuentas abiertas, conviene hacerlo en una ventana con solo esa cuenta.
2. En «Configuración del proyecto», marcar «Mostrar el archivo de manifiesto "appsscript.json"».
3. Crear los archivos `Codigo`, `Correos`, `Configurar` y `Boletin`. Pegar en cada uno el contenido del archivo de esta carpeta que lleva su nombre; lo mismo con `appsscript.json`.
4. Ejecutar `configurar` desde el editor y aceptar los permisos. Google avisa de que la aplicación no está verificada: es el script propio de la cuenta («Configuración avanzada», «Ir a AJL Difusión»). El registro muestra la dirección de la hoja y de la carpeta.
5. Escribir las direcciones en la pestaña «Destinatarios».
6. «Implementar», «Nueva implementación», tipo «Aplicación web»: ejecutar como «Yo», acceso «Cualquier usuario». Copiar la dirección que termina en `/exec`.
7. (Solo para pruebas con una copia local de la web.) En «Configuración del proyecto», «Propiedades del script», la propiedad `URL_DECISION` cambia la dirección de la página de decisión, por ejemplo `http://127.0.0.1:1313/difusion/decision/`. Sin ella, los botones llevan a la web publicada.
8. Ejecutar `probarCorreos`: llegan a la cuenta propietaria el correo del código, el aviso y el de aceptación.
9. En Brevo: autenticar el dominio («Remitentes, dominios e IP dedicadas»), crear una clave de API («SMTP y API») y desactivar el bloqueo de IP no autorizadas («Seguridad», «IP autorizadas»), porque Google cambia la IP desde la que llama el script.
10. Añadir la clave en las propiedades del script como `BOLETIN_CLAVE` y ejecutar `configurarBoletin`: crea en Brevo la lista «Boletín AJL» y la plantilla del correo de confirmación.
11. Poner la dirección `/exec` en `accion` de `data/difusion.yaml` y publicar la web.

## Cambiar el código

Tras editar un archivo: «Implementar», «Gestionar implementaciones», editar la implementación existente y elegir «Nueva versión». Así la dirección `/exec` no cambia y la web sigue funcionando. Una implementación nueva daría otra dirección.

## Traspaso a otra cuenta

El script, la hoja y la carpeta pertenecen a la cuenta que los creó. Para pasarlos a otra cuenta:

1. Copiar la hoja y la carpeta en la cuenta nueva.
2. Crear el proyecto con los mismos archivos (pasos 1 a 3 de la «Puesta en marcha»).
3. Antes de ejecutar `configurar`, escribir en las propiedades del script `HOJA_ID` y `CARPETA_ID` con los identificadores de las copias.
4. Seguir con los pasos 4 a 11 y cambiar `accion` en la web.

Los botones de los avisos ya enviados dejan de funcionar con la dirección nueva; las propuestas pendientes se deciden en la hoja.
