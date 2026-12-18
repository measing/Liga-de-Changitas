# Liga de Changuitas ⚽

**Tu fútbol, tus amigos, tus estadísticas.**

PWA para fútbol amateur entre amigos. Los equipos pueden cambiar en cada partido; el historial y las estadísticas personales se mantienen por liga. Incluye formatos 5 vs. 5, 6 vs. 6 y 7 vs. 7. No requiere cuenta para probar los datos ficticios.

## Versión para dominio propio

[Guía de lanzamiento sin Blaze](GUIA-DE-LANZAMIENTO.md): cuenta obligatoria, una liga privada y registro de partidos. [GitHub Pages](https://measing.github.io/Liga-de-Changitas/) usa Firebase real. La demo con datos ficticios solo está disponible en una compilación local sin Firebase. Las instrucciones de Cloud Functions más abajo son para el backend alternativo; no se necesitan para el piloto Spark.

## Probar sin Firebase

Requisitos: Node.js 22.12+ y npm. Usa una versión de Node compatible con tu versión de Firebase CLI.

```sh
npm ci
npm run dev
```

Abre la URL que indique Vite y elige **Probar demo**. “Fútbol de los panas” incluye 14 jugadores inventados y partidos de los tres formatos. La demo guarda en tu navegador y no escribe en Firebase ni sincroniza entre dispositivos. Para ver la instalación y el modo sin conexión de la interfaz, usa una compilación de producción:

```sh
npm run build
npm run preview
```

## Firebase local y pruebas

```sh
npm ci --prefix functions
npm test
npm run lint
npm run build
npx firebase emulators:start --project demo-liga-changuitas --only auth,firestore,functions
```

En una segunda terminal, activa únicamente `VITE_FIREBASE_EMULATORS=true` en `.env.local` y ejecuta `npm run dev`. Usa el proyecto de nombre `demo-liga-changuitas` para evitar escrituras accidentales a un proyecto real. La CLI puede requerir Java para el emulador de Firestore: [instalación oficial](https://firebase.google.com/docs/emulator-suite/install_and_configure?hl=es-419). El emulador simula las cuentas de Google y no requiere credenciales del proveedor. En el emulador las cuentas se pierden al salir si no exportas los datos. Agrega `--import=./.firebase/local --export-on-exit=./.firebase/local` para reaprovechar una exportación ya creada; la primera vez usa solo `--export-on-exit`.

## Conectar tu propio Firebase

1. En la [consola de Firebase](https://console.firebase.google.com/) crea un proyecto y registra una app **Web**. Copia la configuración de la app Web (no una cuenta de servicio).
2. En **Authentication → Sign-in method** activa **Correo electrónico/contraseña** y **Google**. Para Google, elige un correo de soporte. En **Authentication → Settings → Authorized domains**, autoriza los dominios que realmente usarás, incluido tu dominio de Vercel si publicas ahí; para pruebas con Firebase real, agrega `localhost` si no aparece.
3. Crea **Cloud Firestore** en modo producción. Selecciona una ubicación que sirva a tu grupo; la ubicación no se cambia después de crear la base. El callable está en `us-central1`; si cambias su región, cambia también el cliente en `src/service.ts`.
4. Copia `.env.example` a `.env.local` y llena las seis variables `VITE_FIREBASE_*` con el objeto de configuración de tu app Web. Quita `VITE_FIREBASE_EMULATORS` (o déjala en `false`). Estas variables se incluyen en el frontend: no pongas allí tokens privados, contraseñas ni archivos JSON de cuentas de servicio.
5. Instala dependencias con `npm ci` y `npm ci --prefix functions`. Usa tu sesión de Firebase CLI para desplegar reglas, índices y el callable:
   ```sh
   npx firebase login
   npx firebase deploy --project TU_PROJECT_ID --only firestore:rules,firestore:indexes,functions
   ```
   **El callable de producción requiere el plan de pago por uso Blaze.** La demo y los emuladores no lo requieren. Revisa cuotas y fija avisos de presupuesto antes de desplegar; un aviso no pone un tope al gasto. [Guía de Cloud Functions](https://firebase.google.com/docs/functions/get-started).
6. Verifica con dos cuentas diferentes: accede por invitación en la segunda, prueba el marcador en ambos dispositivos, cierra sesión y vuelve a entrar para comprobar **Mis ligas**. Verifica también que alguien que no pertenece a la liga no pueda abrir un enlace de resultados.

## GitHub, Vercel e instalación

- Descomprime el ZIP y abre la carpeta raíz (donde está `package.json`). Crea un repo nuevo en tu cuenta, inicializa Git localmente y sube el **código fuente**. No subas `.env.local`, `node_modules` ni registros de los emuladores.
  ```sh
  git init -b main
  git add .
  git commit -m "Primera versión de Liga de Changuitas"
  git remote add origin https://github.com/TU_USUARIO/liga-de-changuitas.git
  git push -u origin main
  ```
- En Vercel, importa el repo, selecciona **Vite**, usa instalación `npm ci`, compilación `npm run build` y salida `dist`. Define las variables `VITE_FIREBASE_*` de tu app Web y vuelve a desplegar si las cambias. Publica por separado las funciones y reglas con Firebase CLI. [Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite).
- En Firebase Hosting, una alternativa es `npm run build` y `npx firebase deploy --project TU_PROJECT_ID --only hosting`, después de desplegar el backend.
- En **Android**, abre el sitio por HTTPS y elige “Instalar app” cuando el navegador lo ofrezca. En **iPhone**, abre en Safari, toca **Compartir → Agregar a pantalla de inicio**. La instalación depende del navegador; la página web sigue disponible.
- El service worker guarda la interfaz y sus recursos estáticos, no la información privada de Firestore en un disco compartido. Si la conexión cae, no se simula un guardado en el servidor: reconecta, revisa el marcador y vuelve a intentar.

## Estructura y seguridad

- `src/App.tsx`, `src/styles.css`: pantallas y navegación.
- `src/brand.ts`, `public/icons/`, `vite.config.ts`: identidad, íconos, manifest y service worker.
- `src/service.ts`: autenticación, suscripciones en tiempo real y transporte de acciones.
- `src/demo.ts`, `src/model.ts`: demo aislada, entidades, marcador y estadísticas.
- `functions/`, `firestore.rules`, `firebase.json`: validación de permisos en servidor y emuladores.
- `tests/`: pruebas de estadísticas, demo y permisos.

La cuenta de Auth (UID) y el perfil deportivo (ID de jugador) son entidades distintas. Las membresías existen por liga y se enlazan a `users/{uid}/leagues/{liga}` para Mis ligas; se crean o retiran de forma atómica con el registro de miembro en la sala. Los roles no se cambian desde el cliente. Los enlaces incluyen un código revocable para **entrar**, o un enlace **privado** a un resultado, ranking o perfil; no mandan esos datos directamente por WhatsApp.

El marcador se deriva de goles válidos. Un autogol aporta al equipo beneficiado y no a la tabla de goleadores. Estadísticas: solo partidos finalizados y jugadores que participaron. En empate de una métrica del ranking, el orden usa goles, victorias y nombre. Se conserva el historial al retirar a un jugador. La vinculación de un invitado mantiene su historial; si la cuenta ya tiene otro historial en la misma liga, el servidor bloquea la fusión automática para evitar duplicar registros.

El primer piloto debe comprobar el flujo de 1 pulsación para entrar desde Mis ligas, gol de 1 pulsación, ranking accesible desde la liga y armado de equipos en menos de un minuto. Los tiempos y la comprensión inicial deben validarse con personas reales; las pruebas automatizadas no reemplazan esa revisión.
