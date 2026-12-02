# Solicitudes externas de firmas y perfiles

## Objetivo

Permitir que RH, administración o un colaborador solicite firmas electrónicas y/o imágenes de perfil mediante una liga externa, sin acceso al panel interno ni a los datos existentes de colaboradores.

La solicitud puede contener varios colaboradores, varias empresas por colaborador y productos distintos por empresa. La persona administradora revisa, corrige, aprueba parcialmente y genera los archivos usando exclusivamente las plantillas publicadas configuradas internamente.

## Alcance funcional

### Formulario externo

- Se accede mediante una liga pública o privada configurable.
- El solicitante captura y verifica su correo mediante código.
- Inicialmente se aceptan únicamente dominios autorizados de las empresas.
- La verificación de correo y la restricción por dominios son controles independientes y configurables.
- El solicitante puede agregar uno o varios colaboradores.
- Cada colaborador captura:
  - Nombre obligatorio, una sola vez.
  - Una o varias empresas.
  - Por empresa: correo y cargo obligatorios.
  - Por empresa: firma, perfil o ambos.
  - Teléfono y extensión opcionales.
- La misma persona puede solicitar productos para varias empresas.
- No se permite elegir diseños ni plantillas.
- El formulario nunca revela si un correo o nombre coincide con la base interna.

### Coincidencia y privacidad

- El correo por empresa es la clave principal para sugerir coincidencias.
- La coincidencia solo se muestra en el panel interno.
- Si existe una coincidencia, el administrador puede:
  - Vincular la línea con el colaborador existente.
  - Tratarla como una nueva persona.
  - Solicitar corrección.
- No se actualiza la base al recibir la solicitud.
- Nombre, correo y cargo propuestos se comparan con los valores actuales durante la revisión.
- No se requiere número de empleado en esta primera versión.

### Bandeja interna

La bandeja muestra solicitudes con estados generales:

- Pendiente de revisión.
- Requiere corrección.
- Parcialmente aprobada.
- Lista para generar.
- En generación.
- Generada.
- Rechazada.
- Completada.

Cada línea revisable es una combinación de colaborador y empresa. La aprobación puede ser parcial:

- Aprobar y generar una empresa.
- Dejar otra empresa pendiente.
- Rechazar una línea.
- Devolver una línea con una observación específica.

Una corrección por empresa no modifica las empresas ya aprobadas o generadas de la misma persona.

Al aprobar:

- Se actualizan los datos guardados del colaborador por empresa para futuras generaciones.
- Se crea el colaborador si el administrador confirma que es una persona nueva.
- Se conserva un historial de valores recibidos, valores aprobados y decisiones.

### Generación

- Se usan las plantillas publicadas internas correspondientes a la empresa y producto.
- El solicitante no puede elegir diseño.
- Se puede generar firma, perfil o ambos según las líneas aprobadas.
- Una generación parcial no bloquea las líneas pendientes, rechazadas o devueltas.
- Las líneas generadas no vuelven a editarse desde el enlace del solicitante.

### Entrega

Antes de enviar se selecciona:

- Descargar archivos.
- Enviar por correo.
- Descargar y enviar por correo.

Para el envío por correo se selecciona el destino:

- Solicitante.
- Colaboradores.
- Ambos.

Reglas:

- El solicitante recibe los archivos aprobados de esa solicitud.
- Cada colaborador recibe únicamente sus propios archivos y los de la empresa correspondiente.
- Las líneas pendientes, rechazadas o no generadas nunca se incluyen.
- La confirmación muestra destinatarios, empresas, productos y archivos antes del envío.
- El destino predeterminado será configurable.

### Seguimiento externo

- El solicitante recibe una liga privada de seguimiento.
- Para abrirla debe volver a verificar su correo con un código.
- Puede ver el estado de cada colaborador y empresa.
- Puede ver observaciones de corrección.
- Puede editar únicamente líneas devueltas para corrección.
- No puede ver coincidencias, valores actuales, notas internas, decisiones de vinculación ni otros colaboradores de la base.
- Al reenviar una corrección, la línea vuelve a revisión y se notifica al administrador.

## Configuración

La configuración debe permitir activar o desactivar de forma independiente:

- Solicitudes externas.
- Verificación por código.
- Restricción a dominios autorizados.
- Liga de seguimiento para solicitantes.
- Avisos por correo al administrador.
- Avisos por correo al solicitante.
- Avisos por correo a colaboradores.
- Destino predeterminado de entrega: solicitante, colaboradores o ambos.
- Productos disponibles para solicitar: firma, perfil o ambos.

Valores iniciales:

- Verificación por código: activada.
- Dominios autorizados: activada.
- Avisos en panel: siempre activos.
- Avisos por correo al administrador: activados.
- Liga de seguimiento: activada.
- Destino predeterminado: solicitante.

Los avisos al administrador se envían una vez por solicitud nueva o corrección reenviada, no por cada colaborador.

## Seguridad y límites

- Todas las solicitudes pertenecen a una organización.
- La liga no expone identificadores internos ni datos actuales de colaboradores.
- Los tokens de formulario y seguimiento deben ser aleatorios, revocables y con expiración configurable.
- El código de verificación debe tener expiración, límite de intentos y protección contra abuso.
- Debe existir rate limiting para creación de solicitudes, envío de códigos y reenvíos.
- El servidor valida nuevamente empresas, productos, campos y permisos; no confía en el formulario.
- Los archivos generados mantienen el acceso privado existente.
- Las operaciones internas requieren autenticación y autorización administrativa.
- Debe conservarse auditoría de creación, revisión, vinculación, actualización, generación, rechazo, corrección y envío.

## Modelo conceptual

- `ExternalRequest`: solicitud, organización, solicitante verificado, token de seguimiento, estado y timestamps.
- `ExternalRequestPerson`: persona capturada dentro de la solicitud.
- `ExternalRequestCompany`: relación persona-empresa, correo, cargo, datos opcionales, productos solicitados y estado.
- `ExternalRequestDecision`: historial de revisión, administrador, acción, observación y snapshot de datos.
- `ExternalRequestDelivery`: intento de descarga o envío, destino, archivos incluidos y resultado.

La relación con un colaborador existente será opcional y solo visible internamente. La aprobación debe registrar el identificador vinculado o la confirmación de alta nueva.

## Flujo principal

1. El solicitante abre la liga.
2. Captura su correo y solicita código.
3. Verifica el correo.
4. Agrega personas, empresas, datos y productos.
5. Envía la solicitud.
6. El sistema valida los datos y crea la bandeja interna.
7. El administrador revisa coincidencias y cambios propuestos.
8. Aprueba, rechaza o devuelve líneas individualmente.
9. El solicitante corrige únicamente las líneas devueltas.
10. El administrador genera las líneas aprobadas.
11. Selecciona descarga, envío o ambos; y el destino.
12. El sistema confirma y registra la entrega.
13. El solicitante consulta el avance desde su liga privada.

## Errores y casos límite

- Correo duplicado dentro de una misma solicitud: mostrar advertencia y permitir resolver antes de enviar.
- Correo coincidente con varios colaboradores: no vincular automáticamente; exigir selección administrativa.
- Empresa sin plantilla publicada para un producto: la línea queda bloqueada con explicación.
- Datos incompletos: no se crea la solicitud hasta corregirlos.
- Una persona sin coincidencia puede convertirse en alta nueva solo después de confirmación administrativa.
- Reenvío de corrección no debe duplicar la solicitud ni las líneas.
- Reintentos de generación y envío deben ser idempotentes.
- Si una entrega parcial falla, conservar el resultado por destinatario y permitir reintentar sin duplicar lo exitoso.

## Fuera de alcance inicial

- Número de empleado obligatorio.
- Selección de diseños por parte del solicitante.
- Carga de fotografía personal.
- Integración con un directorio externo de RH.
- Automatización de aprobación sin revisión administrativa.
