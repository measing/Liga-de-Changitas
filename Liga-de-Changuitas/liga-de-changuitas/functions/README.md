# Backend de Liga de Changuitas

La PWA no escribe directamente a Firestore. La función callable `leagueAction` de Firebase, región `us-central1`, recibe `{ action, ...datos }` y toma el UID de la autenticación verificada, nunca del cliente. Las reglas de Firestore solo permiten lecturas por membresía. Los permisos no dependen de que la web oculte botones.

## Datos y permisos

| Ruta | Datos y lectura |
| --- | --- |
| `users/{uid}` | Perfil personal, lectura solo del titular. El correo y la contraseña nunca se guardan en Firestore. |
| `users/{uid}/leagues/{leagueId}` | Índice de «Mis ligas» por cuenta, solo visible para su titular. Se escribe o quita en la misma transacción que la membresía. |
| `rooms/{leagueId}` | Nombre, escudo, descripción y estado del partido, solo visible a integrantes. No se puede enumerar el conjunto de ligas. |
| `rooms/{leagueId}/members/{uid}` | Rol y perfil deportivo vinculado. El administrador puede ver el listado; un integrante no administrador solo puede leer su propio documento. |
| `rooms/{leagueId}/{players,matches,seasons}/…` | Perfil deportivo e historial privado, sin correos, direcciones personales ni contraseñas. |
| `rooms/{leagueId}/matches/{matchId}/events/{eventId}` | Eventos de gol válidos o deshechos; identificadores de operación hacen seguro reintentar el mismo evento. |
| `rooms/{leagueId}/matches/{matchId}/audit/{auditId}` | Auditoría de correcciones posteriores al cierre, visible solo a administradores. |
| `invitations/{sha256(código)}` | Solo servidor. Códigos de 144 bits aleatorios, revocables y válidos por siete días. |

Un **jugador** puede leer datos en su liga. Un **anotador** autorizado también puede iniciar el partido, anotar, deshacer el último gol y finalizarlo. Un **administrador** puede además crear y revocar invitaciones, editar roles y jugadores, crear temporadas y corregir goles en partidos terminados, con auditoría. No se puede quitar al último administrador. Un anotador cuenta como jugador únicamente si se lo incluye explícitamente en una formación.

Compartir una invitación otorga acceso a quien reciba el código y se autentique. Compártelo solo con el grupo y revócalo si se reenvía por error. Revocar impide nuevas incorporaciones; para quitar el acceso a alguien que ya entró, retira su membresía y revoca los códigos que esa persona conozca para evitar que vuelva a usarlos. Compartir un enlace de resultados, ranking o perfil no otorga membresía.

## Partidos y estadísticas

El servidor valida formatos 5/6/7, equipos de tamaño exacto, jugadores activos sin duplicados y temporadas de la propia liga. Solo hay un partido vivo por liga. El marcador se deriva de la lista de eventos válidos: autogoles y goles sin asignar suman al equipo, pero no al ranking personal. El cierre es idempotente. Las estadísticas se calculan desde partidos finales, sin contadores acumulados que puedan duplicarse. Los eventos eliminados se conservan con `active:false` para que un reintento no restaure goles deshechos.

Vincular un invitado mantiene su identificador deportivo y sus partidos. Si la cuenta ya jugó con otro perfil, se bloquea la vinculación para no mezclar ni perder estadísticas; en esta versión no hay fusión automática de dos historiales. Salir o retirar la cuenta desactiva el jugador para futuras formaciones sin borrar los registros previos.

Esta versión lee las partidas de la liga para calcular rankings; conviene agregar paginación y resúmenes si los grupos crecen mucho. No envíes datos sensibles en nombres, escudos o canchas; todos los integrantes pueden ver el contenido deportivo de su liga.

## Pruebas

Desde la raíz del proyecto, con Node.js 22 y Java instalado:

```sh
npm ci
npm --prefix functions ci
npm --prefix functions run check
npm --prefix functions test
npx firebase emulators:exec --project demo-liga-changuitas --only auth,firestore,functions "node --test tests/backend.emulator.test.mjs"
```

Si el entorno bloquea los sockets Unix del emulador de Functions, puedes comprobar el mismo handler y la verificación de Auth (sin pasar por su transporte HTTP):

```sh
npx firebase emulators:exec --project demo-liga-changuitas --only auth,firestore "CHANGUITAS_TEST_DIRECT=true node --test tests/backend.emulator.test.mjs"
```

El ID `demo-liga-changuitas` fuerza un proyecto de demostración local; no uses un proyecto real para estas pruebas. Auth escucha en 9099, Firestore en 8080 y Functions en 5001. Para activar estas conexiones en la PWA, configura `VITE_FIREBASE_EMULATORS=true` durante el desarrollo, levanta los emuladores y ejecuta `npm run dev`.

## Publicación del backend

Habilita Auth (correo/contraseña y Google) y Cloud Firestore en tu proyecto y confirma las reglas antes de compartir el enlace. Para publicar Functions v2 Firebase requiere el plan **Blaze** (facturación habilitada). El emulador no lo requiere. No confundir facturación habilitada con un compromiso de gasto cero; revisa cuotas y alertas de presupuesto. La función está limitada a cinco instancias.

```sh
npx firebase login
npx firebase deploy --project TU_PROJECT_ID --only firestore:rules,firestore:indexes,functions
```

El frontend puede hospedarse aparte en Vercel con las variables `VITE_FIREBASE_…` y el dominio agregado en Authentication, o en Firebase Hosting tras `npm run build`. No se necesitan cuentas de servicio ni claves administrativas en el ZIP, GitHub o Vercel.
