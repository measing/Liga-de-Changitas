# Verificación de la primera versión

- **Compilación:** TypeScript, ESLint y Vite pasaron. La compilación incluye el manifest, los tres íconos de PWA y el service worker.
- **Lógica:** seis pruebas de la demo y estadísticas, más cinco de las validaciones del backend, pasaron.
- **Seguridad e integración:** se verificaron autenticación y reglas en los emuladores de Auth y Firestore. Se ejecutó el handler real con tokens del emulador. Se comprobaron dos cuentas, membresías en varias ligas, revocación de invitaciones, aislamiento, roles, eventos concurrentes, cierre idempotente y correcciones. El entorno no permitió arrancar el transporte HTTP del emulador de Cloud Functions.
- **Navegador:** entré a la liga demo desde Mis ligas con una pulsación, repetí una formación 5 vs. 5, registré un gol con una pulsación, lo deshice, cerré 1–0 y confirmé el resultado en Historial y el cambio en el Ranking. Al recargar, la tarjeta mantuvo 4 partidos y 5 goles del jugador demo. La liga nueva conservó sus propios totales.
- **Por validar con tu Firebase:** inicio real con Google, recuperación de contraseña, transporte de Functions desde el frontend, vista en dos teléfonos, instalación Android/iPhone y tiempo de preparación con jugadores reales.

## Repetir la integración directa del backend

En un entorno que no permite el emulador HTTP de Functions, se puede ejecutar la misma prueba con Auth y Firestore locales. Esto no comprueba el transporte HTTP.

```sh
npx firebase emulators:exec --project demo-liga-changuitas --only auth,firestore "env CHANGUITAS_TEST_DIRECT=true node --test tests/backend.emulator.test.mjs"
```
