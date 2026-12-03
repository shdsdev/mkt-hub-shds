# Marketing Hub

Marketing Hub es la plataforma interna de marketing de Shades de México. Sustituye varias
herramientas SaaS externas por un único monolito modular basado en Next.js, Supabase y Drizzle.

Incluye enlaces cortos, códigos QR, campañas UTM, campañas y envíos de impresión, analítica,
eventos presenciales, registros y check-in, sorteos, preguntas en vivo, integraciones y email
marketing.

## Arquitectura

- Next.js 16 con App Router, React 19 y TypeScript.
- Tailwind CSS y componentes derivados de shadcn/ui.
- Supabase para PostgreSQL, autenticación y Storage.
- Drizzle ORM y `drizzle-kit` para el esquema y las migraciones.
- Vitest, ESLint y Sentry opcional.

Los módulos están en `src/modules/`: `analytics`, `audit`, `auth`, `campaigns`, `email-marketing`,
`events`, `integrations`, `links`, `monitoring`, `notifications`, `qr`, `questions`, `raffles`,
`redirects`, `users` y `utm`. Cada módulo expone su API pública desde `index.ts`.

Documentación adicional:

- `docs/SPEC.md`: especificación funcional y técnica.
- `docs/ARCHITECTURE.md`: arquitectura y decisiones técnicas.
- `docs/DATABASE.md`: modelo de datos.
- `docs/ROADMAP.md`: fases del producto.
- `docs/supabase-security.md`: despliegue y seguridad de Supabase.

## Requisitos

| Herramienta | Versión / requisito |
|---|---|
| Node.js | 22.x |
| pnpm | 11.20.0 |
| Git | Para clonar el proyecto |
| Docker Desktop | Necesario para Supabase local y Docker |
| Supabase CLI | Solo para levantar Supabase local |

Comprueba las herramientas:

```bash
node --version
pnpm --version
docker --version
supabase --version
```

Si pnpm no está disponible:

```bash
corepack enable
corepack prepare pnpm@11.20.0 --activate
```

## Descargar e instalar

Con Git:

```bash
git clone <URL_DEL_REPOSITORIO> marketing-hub
cd marketing-hub
pnpm install --frozen-lockfile
```

También puedes descargar un ZIP, descomprimirlo y abrir una terminal en la carpeta que contiene
`package.json`. No copies `node_modules`, `.next`, `.env` ni las carpetas locales de Supabase entre
ordenadores.

## Configuración común

Copia la plantilla de variables:

```bash
cp .env.example .env
```

En PowerShell:

```powershell
Copy-Item .env.example .env
```

El archivo `.env` está ignorado por Git y no debe publicarse. Aunque Next.js admite `.env.local`,
los comandos de Drizzle y los scripts `tsx` cargan `.env`; por eso se recomienda mantener ahí las
variables necesarias.

Variables principales:

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión PostgreSQL directa; no uses el pooler transaccional para migraciones |
| `NEXT_PUBLIC_SUPABASE_URL` | URL de Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Operaciones administrativas; nunca se expone al cliente |
| `EVENTS_REMINDER_JOB_SECRET` | Protege el endpoint de recordatorios |
| `MARKETING_HUB_SERVER_TOKEN` | Autenticación de integraciones servidor-servidor |
| `RESEND_API_KEY` | Envío de correo |
| `RESEND_FROM` | Remitente autorizado en Resend |
| `TELEGRAM_BOT_TOKEN` | Integración con Telegram |
| `NEXT_PUBLIC_APP_ORIGIN` | URL de la app, por ejemplo `http://localhost:3000` |

Revisa `.env.example` y `src/lib/env.ts` para las variables opcionales de Google Analytics, Sentry,
webhooks de Resend y otros proveedores. Algunas funcionalidades requieren sus propias credenciales.

Las migraciones están en `drizzle/` y se aplican con:

```bash
pnpm db:migrate
```

`pnpm db:generate` solo debe usarse después de cambiar intencionadamente `src/db/schema.ts`; no es
necesario para instalar el proyecto desde cero.

## Escenario A: usar el mismo Supabase

Esta ruta conserva usuarios, datos, archivos de Storage y configuración existentes.

### Supabase remoto

1. Obtén desde el panel de Supabase la URL, anon key, service-role key y conexión directa PostgreSQL.
2. Configura esos valores en `.env` del nuevo ordenador.
3. Instala dependencias con `pnpm install --frozen-lockfile`.
4. Verifica que `DATABASE_URL` apunta al proyecto correcto.
5. Aplica solo las migraciones pendientes:

   ```bash
   pnpm db:migrate
   ```

6. Arranca la app:

   ```bash
   pnpm dev
   ```

No ejecutes `pnpm db:seed`: crea otro ADMIN y otra organización. Usa las credenciales de los
usuarios ya existentes.

> `pnpm db:migrate` modifica la base de datos compartida. Haz backup y verifica la URL antes de
> ejecutarlo en producción.

### Supabase local del ordenador original

Un Supabase local vive dentro de Docker en su ordenador y no se comparte automáticamente. Para usar
los mismos datos en otro ordenador debes exportar/restaurar PostgreSQL, copiar los objetos de
Storage y revisar Auth; o convertir el entorno en un proyecto Supabase remoto.

## Escenario B: instalación independiente

Esta ruta crea una base de datos, usuarios y Storage separados.

### B1. Supabase local

Con Docker Desktop abierto:

```bash
supabase start
supabase status
```

El proyecto configura estos puertos locales:

- API de Supabase: `http://127.0.0.1:55421`
- PostgreSQL directo: `127.0.0.1:55422`

`supabase status` muestra la anon key y la service-role key. Configura `.env` así, sustituyendo las
claves:

```dotenv
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:55422/postgres"
NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:55421"
NEXT_PUBLIC_SUPABASE_ANON_KEY="<anon-key>"
SUPABASE_SERVICE_ROLE_KEY="<service-role-key>"
NEXT_PUBLIC_APP_ORIGIN="http://localhost:3000"
```

Añade también los secretos requeridos: `EVENTS_REMINDER_JOB_SECRET`, `MARKETING_HUB_SERVER_TOKEN`,
`RESEND_API_KEY`, `RESEND_FROM` y `TELEGRAM_BOT_TOKEN`. Para desarrollo pueden ser valores de
prueba; nunca uses claves reales en Git.

Aplica el esquema y crea el primer administrador:

```bash
pnpm db:migrate
pnpm db:seed -- --email admin@example.com --password "una-contraseña-de-al-menos-12-caracteres" --org "Mi organización"
```

El seed crea un usuario confirmado en Supabase Auth, una organización y un perfil `ADMIN`. Solo se
ejecuta una vez por instalación.

### B2. Proyecto Supabase remoto nuevo

1. Crea manualmente un proyecto nuevo en <https://supabase.com>.
2. Configura en `.env` sus credenciales de API y la conexión directa PostgreSQL.
3. Instala dependencias:

   ```bash
   pnpm install --frozen-lockfile
   ```

4. Aplica las migraciones:

   ```bash
   pnpm db:migrate
   ```

5. Crea el primer administrador con `pnpm db:seed -- --email ... --password ... --org ...`.
6. Revisa Auth, Storage, URLs de redirección y proveedor de email en el panel de Supabase.

Para Drizzle utiliza la conexión directa, no el pooler transaccional.

## Migrar datos a una instalación nueva

Las migraciones crean estructura, índices y políticas; no copian datos, usuarios de Auth ni objetos
de Storage.

1. Haz un backup PostgreSQL del proyecto origen.
2. Crea el destino y ejecuta primero `pnpm db:migrate`.
3. Restaura los datos de negocio validando dependencias y versión de PostgreSQL.
4. Migra usuarios mediante las herramientas oficiales de Supabase; no copies contraseñas ni tokens
   manualmente.
5. Copia buckets y objetos de Storage y comprueba sus políticas.
6. Actualiza URLs, secretos, webhooks y cron jobs.
7. Ejecuta las pruebas y un smoke test antes de permitir tráfico real.

No restaures un dump completo sin revisar roles, historial de migraciones y políticas RLS.

## Ejecutar la aplicación

Desarrollo:

```bash
pnpm dev
```

Abre <http://localhost:3000>.

Producción local:

```bash
pnpm build
pnpm start
```

| Comando | Propósito |
|---|---|
| `pnpm dev` | Servidor de desarrollo |
| `pnpm build` | Build de producción |
| `pnpm start` | Ejecutar el build |
| `pnpm lint` | ESLint y límites entre módulos |
| `pnpm typecheck` | TypeScript sin emitir archivos |
| `pnpm test` | Vitest |
| `pnpm check` | lint + typecheck + tests + build |
| `pnpm db:generate` | Generar migración desde el esquema |
| `pnpm db:migrate` | Aplicar migraciones |
| `pnpm db:studio` | Abrir Drizzle Studio |
| `pnpm db:seed -- ...` | Crear el primer ADMIN |

## Docker

```bash
docker compose up --build
```

El servicio usa `.env` y expone `3000`. `NEXT_PUBLIC_SUPABASE_URL` y
`NEXT_PUBLIC_SUPABASE_ANON_KEY` se inyectan durante el build porque Next.js los incorpora al bundle
del cliente.

Si Docker conecta a un Supabase local del equipo anfitrión, usa `host.docker.internal` en
`DATABASE_URL` en lugar de `127.0.0.1`. Para Supabase remoto no hace falta ese cambio.

## Workers y tareas programadas

El worker de email procesa campañas programadas y requiere una campaña:

```bash
EMAIL_CAMPAIGN_WORKER_CAMPAIGN_ID="<campaign-id>" EMAIL_CAMPAIGN_WORKER_INTERVAL_MS=60000 pnpm email:worker
```

En PowerShell:

```powershell
$env:EMAIL_CAMPAIGN_WORKER_CAMPAIGN_ID = "<campaign-id>"
$env:EMAIL_CAMPAIGN_WORKER_INTERVAL_MS = "60000"
pnpm email:worker
```

Los endpoints de jobs y recordatorios deben invocarse con `Authorization: Bearer <secreto>` desde
un cron externo o el scheduler del hosting. No los expongas sin autenticación.

## Verificación

Después de instalar o actualizar:

```bash
pnpm check
```

Checklist funcional:

- La app abre en `http://localhost:3000`.
- El login funciona con el ADMIN.
- El panel protegido es accesible.
- Las migraciones se aplicaron a la base correcta.
- Email y Storage funcionan si están habilitados.
- Las claves privadas no aparecen en el navegador, Git ni logs.

## Solución de problemas

### `Missing required environment variable`

Revisa `.env`, la ortografía de la variable y reinicia Next.js. Ejecuta los scripts desde la raíz.

### Error de conexión o autenticación PostgreSQL

Comprueba `DATABASE_URL`, el puerto y que usas conexión directa. Supabase local usa `55422`.

### Docker no conecta con Supabase local

Usa `host.docker.internal` en `DATABASE_URL` dentro de Docker.

### El login no funciona

En una instalación independiente ejecuta el seed. En una instalación compartida usa usuarios
existentes y revisa las URLs permitidas en Auth.

### Migraciones aplicadas sobre la base equivocada

Detén el proceso, revisa `DATABASE_URL`, identifica el proyecto y restaura un backup si corresponde.
No borres ni edites el historial de `drizzle` para ocultar el problema.

## Seguridad

- Nunca publiques `.env`, `SUPABASE_SERVICE_ROLE_KEY`, claves de Resend, tokens de Telegram ni
  secretos de jobs.
- Ejecuta migraciones de producción con backup y conexión verificada.
- Revisa `docs/supabase-security.md` antes de desplegar cambios de RLS.
- Las variables `NEXT_PUBLIC_*` son visibles en el navegador; no contienen secretos.
