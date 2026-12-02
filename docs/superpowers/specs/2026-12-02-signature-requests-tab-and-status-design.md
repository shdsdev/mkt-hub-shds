# Pestaña de solicitudes y estados visuales de firmas

## Objetivo

Hacer accesible la bandeja de solicitudes externas desde la navegación principal
de **Utilidades / Generador de firmas** y mejorar la lectura de estados y
acciones en español.

## Navegación

La navegación de firmas tendrá este orden:

1. Colaboradores
2. Solicitudes
3. Plantillas
4. Generaciones
5. Historial
6. Configuración

La pestaña **Solicitudes** apuntará a
`/utilities/signatures/requests`. La pestaña activa se determinará mediante la
ruta actual, igual que las demás pestañas existentes.

## Estados y textos

Los estados técnicos se presentarán con etiquetas en español:

- `pending` → **Pendiente**
- `approved` → **Aprobada**
- `rejected` → **Rechazada**
- `correction_required` → **Corrección solicitada**
- `generating` → **Generando**
- `generated` → **Generada**
- `failed` → **Fallida**

El producto `signature` se mostrará como **Firma** y `profile` como **Perfil**.

## Estilo y acciones

- El badge **Aprobada** usará el color semántico verde, con fondo y borde
  visibles tanto en tema claro como oscuro.
- La acción se mostrará como **Generar archivo**.
- El botón tendrá fondo verde, texto con contraste suficiente, tamaño visible,
  foco de teclado y estados de carga/deshabilitado claros.
- Una línea aprobada conservará únicamente la acción de generación; no volverá a
  mostrar acciones de aprobación, rechazo o corrección.

## Verificación

- Añadir pruebas para la pestaña **Solicitudes**, etiquetas traducidas, badge
  verde y botón visible.
- Ejecutar pruebas focalizadas, typecheck, ESLint, suite completa y build.
