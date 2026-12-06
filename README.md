# Pasito a pasito

Aplicación familiar para organizar tareas del día, reconocer el esfuerzo con estrellas y solicitar premios. Construida con Next.js, TypeScript, Tailwind CSS y Turso (libSQL).

## Desarrollo local

Requisitos: Node.js 20.9 o posterior y una base de datos de Turso.

1. Instala dependencias:

   ```bash
   npm install
   ```

2. Si aún no tienes `.env.local`, copia `.env.example` con ese nombre. No sobrescribas un `.env.local` que ya contenga tus credenciales. Configura estas variables:
   - `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`: credenciales de la base de datos Turso.
   - `SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres.
   - `HIJA_PASSWORD`, `MAMA_PASSWORD` y `PAPA_PASSWORD`: contraseñas distintas y difíciles de adivinar.

   Puedes generar un secreto de sesión con `openssl rand -base64 32` o, en PowerShell, `[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`.

3. Inicia la aplicación:

   ```bash
   npm run dev
   ```

La aplicación crea las tablas de Turso cuando se conecta por primera vez. Las tareas y los premios se crean desde el panel de padres.

## Despliegue en Vercel

Importa el repositorio en Vercel y agrega las seis variables de entorno anteriores para cada entorno que quieras habilitar. Después, despliega. No incluyas los valores secretos en el repositorio ni en variables `NEXT_PUBLIC_*`.

Las contraseñas se configuran como variables de entorno y las sesiones usan una cookie firmada, `httpOnly`, `sameSite` y `secure` en producción. La cuenta infantil puede solicitar revisiones y canjes; solo mamá o papá pueden aprobar puntos, aceptar canjes o modificar las listas.

## Funcionalidades actuales

- Acceso familiar con perfiles infantil, mamá y papá.
- Tareas diarias configurables por rutina, con aprobación parental de 1 a 5 estrellas.
- Tienda de premios en tres escalones (para hoy, esta semana y este mes), con una meta elegida por la niña y progreso visible.
- Feedback animado al enviar una tarea y sonido suave opcional, con control para silenciarlo.
- Solicitudes de canje aprobadas por los padres.
- Historial reciente de solicitudes y saldo calculado desde un registro de movimientos.

Las tareas pendientes no quitan puntos. Un canje descuenta estrellas únicamente cuando un padre lo aprueba.
