# Controles de correo y selección visual para solicitudes externas

## Objetivo

Reducir la escritura manual en el formulario público de solicitudes externas y
hacer que empresas, dominios y productos utilicen los controles visuales del
proyecto.

## Correo con dominio predefinido

Los correos empresariales y el correo del solicitante usarán una composición de
dos controles:

1. Campo para la parte local del correo, por ejemplo `daniel.espinoza`.
2. Dropdown para seleccionar el dominio autorizado, por ejemplo
   `@shadesdemexico.com`.

El formulario mostrará debajo sugerencias rápidas para los dominios autorizados.
Al seleccionar una sugerencia se actualizará el dominio activo. El correo
completo se mostrará como vista previa y se enviará al servidor con el formato
normalizado `usuario@dominio`.

También se aceptará pegar o escribir un correo completo para no bloquear casos
de uso existentes. Si no hay dominios configurados, el control conservará un
campo de correo completo como fallback.

## Productos

Los productos Firma y Perfil conservarán el componente visual de checkbox
existente del proyecto (`Checkbox`, con las clases `check` y `ck-10`):

- No se crearán tarjetas seleccionables nuevas.
- Se conservará la animación actual al marcar.
- Se mantendrán el foco de teclado, el área clicable del label y los estados
  marcado/desmarcado.
- Las etiquetas seguirán siendo **Firma** y **Perfil**.

## Dropdowns y empresas

El `<select>` nativo de empresa será reemplazado por el componente `Select` del
proyecto (`SelectTrigger`, `SelectValue`, `SelectContent` y `SelectItem`).
El selector de dominio usará el mismo componente para mantener consistencia
visual, foco accesible y soporte de teclado.

## Estado y validación

- Cambiar de empresa no debe borrar los datos de otros colaboradores.
- Cambiar el dominio debe actualizar únicamente el correo del campo activo.
- Un producto desmarcado no se enviará al servidor.
- El servidor continuará siendo la autoridad para validar dominios, empresas y
  productos; los controles del cliente solo mejoran la captura.
- Los estados de envío, éxito y error del modal existente se conservan.

## Verificación

- Probar composición de usuario y dominio para correo empresarial y solicitante.
- Probar sugerencias de dominio y pegado de correo completo.
- Probar que el checkbox existente conserva su marcado y animación.
- Probar que el selector de empresa ya no renderiza un `<select>` nativo.
- Ejecutar typecheck, ESLint, suite completa y build.
