# Latam Net Staff Bot

Bot independiente en Node.js/Discord.js para turnos internos y detección de miembros que entran al servidor del equipo de staff. Este repositorio es separado del bot Latam Bot en Python.

## Qué hace

Al entrar una cuenta al servidor configurado en `GUILD_ID`, compara esa misma cuenta con el servidor principal `MAIN_GUILD_ID` y manda un DM a `STAFF_ALERT_USER_ID`:

- **Staff reconocido:** indica que entró personal y muestra el rango reconocido más alto.
- **Sin rango/permisos reconocidos o no pertenece al servidor principal:** marca el ingreso como posible intruso y muestra su rango principal más alto si tiene uno.
- **No se pudo verificar:** avisa que la revisión falló, sin asegurar que sea intruso.

Los roles de pertenencia general (Equipo de Staff, Equipo de Tickets y Entrevistador) no cuentan por sí solos como rango de staff. La lista de rangos que sí cuentan está en `ROLES_QUE_CUENTAN_COMO_STAFF` dentro de `index.js`.

## Archivos

- `index.js`: bot Discord.js y lógica de turnos/avisos.
- `package.json`: dependencias y scripts npm.
- `.env.example`: nombres de variables de entorno de ejemplo; no contiene token.
- `.gitignore`: excluye secretos, dependencias y datos locales.
- `Procfile`: arranque como worker en plataformas compatibles.
- `.github/workflows/validate.yml`: verifica sintaxis JavaScript en cada push/PR.

## Herramientas incluidas

- Plantilla para crear los roles y canales privados del equipo (`/crear-plantilla`).
- Turnos con botones, tiempo acumulado, expediente, ranking y presencia del bot: muestra solo “Activos” si hay al menos una persona en turno y cambia a “Fuera de turno” cuando ya no queda nadie. Se actualiza al entrar o salir; no muestra nombres ni contadores.
- Gestión interna del staff: strikes, retiro de strikes, ausencias con registro/listado/cierre, reuniones y asignación de roles con control de jerarquía.
- Moderación: advertencias persistentes, consulta/retiro de advertencias, timeout/quitar timeout, expulsión, ban/desban y limpieza de hasta 100 mensajes recientes.
- Canales: bloquear/desbloquear escritura, slowmode y anuncios internos.
- Información de miembros y canal configurable para auditar acciones de moderación.
- Alerta por DM al destinatario configurado al ingresar una cuenta al servidor de staff, con rango principal detectado y señal de posible intruso si no tiene rango/permisos reconocidos.
- Comandos y botones de turnos restringidos al equipo interno; acciones peligrosas siguen limitadas por permisos de Discord y jerarquía.

`/borrar-todo` ya venía en el archivo original y puede borrar canales y roles administrables del servidor; está reservado al ID de `OWNER_ID`. Úsalo con mucho cuidado.

## Requisitos y configuración

- Node.js 20 o más reciente.
- Aplicación/bot creado en Discord Developer Portal.
- Activar **Server Members Intent** en la sección Bot del Developer Portal.
- Agregar esta aplicación a ambos servidores: servidor de staff y Latam Net El Principal. En la invitación, incluye los scopes `bot` y `applications.commands`; permisos sugeridos: Ver canales, Enviar mensajes, Insertar enlaces, Administrar roles/canales, Gestionar mensajes, Moderar miembros, Expulsar miembros y Banear miembros.
- Permitir que el bot vea/consulte miembros en ambos servidores; la persona destinataria debe aceptar DMs.

Copia `.env.example` a `.env` en desarrollo local. En Railway u otro host, crea las variables en su panel; no subas `.env` ni compartas el token.

Variables necesarias:

- `TOKEN`: token del bot de Discord.
- `GUILD_ID`: ID del servidor del equipo de staff; usa `1584298986142179350`.
- `OWNER_ID`: ID de Discord del propietario autorizado para los comandos protegidos existentes.

Variables opcionales con valores predeterminados:

- `MAIN_GUILD_ID`: `1556031497495122050`.
- `STAFF_ALERT_USER_ID`: `1326657614464946280`.

## Instalar y ejecutar

```sh
npm install
npm run check
npm start
```

`data.json` guarda turnos, minutos, strikes, advertencias, ausencias y configuración de logs localmente. En hosting efímero configura almacenamiento persistente para ese archivo si necesitas conservar esos datos después de reinicios.

## Despliegue en Railway

Crea un servicio worker separado conectado a este repositorio, configura las variables de entorno indicadas (`TOKEN`, `GUILD_ID`, `OWNER_ID`) y usa `npm start`. No reutilices el token de otro bot salvo que deliberadamente sea la misma aplicación de Discord.
