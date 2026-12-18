# Liga privada piloto sin Blaze

Este piloto usa Firebase Authentication por correo verificado y Cloud Firestore directamente. Es una sola liga y no llama a Cloud Functions. Usa colecciones propias (`pilotConfig`, `pilotMembers`, `pilotInvites`, `pilotPlayers`, `pilotMatches`) sin migrar las ligas existentes. La versión pública en GitHub Pages usa este piloto con cuentas reales; la demo sin Firebase solo se usa localmente.

## Qué incluye

- Acceso con correo confirmado y video de bienvenida antes de abrir la liga.
- Un administrador asignado fuera de la app. El resto entra con un código o enlace privado de 48 horas. No se publica la lista de códigos ni el correo del administrador.
- Lista de jugadores, equipos de 5, 6 o 7 por lado, goles por jugador, resultado e historial. Solo el administrador puede editar los partidos. El piloto admite hasta 16 goles registrados por partido.
- No incluye varias ligas, votación pospartido en línea ni fotos de camisetas en el piloto.

## Probar sin servicios de producción

Desde esta carpeta, instala dependencias con `npm ci` y, para probar los scripts que usan el SDK de administración, también `npm ci --prefix functions`. Inicia Firebase Emulator Suite con:

```
npx firebase emulators:start --only auth,firestore --project demo-liga-changuitas
```

En la interfaz del emulador, crea el documento `pilotConfig/access` con `enabled` (booleano true) y `adminEmail` (string igual al correo local de prueba, por ejemplo `admin@example.test`). Usa una cuenta de prueba, nunca una cuenta personal ni un código real. No uses un proyecto de producción en el emulador.

En otra terminal PowerShell, activa las variables solo para esta sesión:

```powershell
$env:VITE_FIREBASE_EMULATORS='true'
$env:VITE_FIREBASE_PILOT='true'
npm run dev
```

Crea la cuenta ficticia de administrador, abre el enlace de verificación que entrega el emulador y pulsa «Ya confirmé». Crea un código de invitación. Prueba en una ventana privada con otra cuenta ficticia que pueda entrar por código pero no registrar goles ni modificar partidos. Prueba un código incorrecto y una cuenta sin verificar.

## Activación en otro dominio

Para ponerlo en línea se necesita la aprobación de publicación, contrastar las reglas probadas con las de producción, configurar el documento de acceso de forma privada con el correo verificado del administrador, y preparar una compilación separada que use `VITE_FIREBASE_PILOT=true` y la configuración web del proyecto. No subas el correo de administración, códigos, cuentas de prueba ni claves privadas al repositorio. No cambies el plan de Firebase ni publiques la pantalla de acceso real antes de comprobar el piloto.
