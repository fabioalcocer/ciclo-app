# Ciclo

Calendario personal para registrar membresías, renovaciones y pagos. La app usa Next.js y guarda el historial en Turso.

## Inicio local

1. Usa Node.js 24 e instala las dependencias con `npm ci`.
2. Crea un archivo `.env` a partir de `.env.example` si aún no lo tienes. Completa `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` con las credenciales de tu base de datos.
3. Ejecuta `npm run dev` y abre [Ciclo](http://127.0.0.1:3000).

La app crea sus tablas de membresías y pagos al conectarse. Arranca sin datos de ejemplo y muestra las fechas con la zona horaria `America/La_Paz`.

## Uso

- Agrega una membresía desde el botón principal o desde un día del calendario. Registra la fecha de inicio y confirma la primera renovación, o indica cuándo termina si es de pago único.
- Usa **Mes** o **Semana** para cambiar la vista. El número de cada día abre su agenda, y el espacio de la celda permite agregar una membresía con la fecha precargada.
- En **Membresías** puedes buscar y filtrar por estado. Abre una membresía para editarla, registrar un pago, revertirlo o desactivarla con una fecha de finalización.
- Una renovación se marca como pendiente al llegar su fecha. Registrar el pago conserva la fecha del ciclo y la fecha en que lo registraste. Desactivar la membresía detiene las renovaciones desde la fecha elegida y conserva el historial.

## Repositorio

`.env` y los archivos generados están excluidos de Git. `.env.example` se puede versionar. Los comandos de la app escuchan en `127.0.0.1` para uso personal local.
