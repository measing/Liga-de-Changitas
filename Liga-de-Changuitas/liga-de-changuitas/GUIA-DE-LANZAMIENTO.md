# Liga de Changuitas | Preparación de lanzamiento

Este directorio contiene el código de la app. La compilación del lanzamiento genera **release-dist**, lista para la raíz de un dominio. GitHub Pages usa Firebase y cuentas reales. Compilar para un dominio propio no conecta un dominio ni cambia el plan de Firebase.

## Qué está listo en esta primera versión

- Acceso por correo y contraseña, verificación de correo al crear cuenta y video del logo antes de entrar.
- Una liga privada con invitaciones por código o enlace que vencen a las 48 horas. Un administrador puede armar equipos, registrar goles y cerrar partidos.
- Funciones de instalación, historial y goleadores, con el logo y el diseño de Liga de Changuitas.
- El lanzamiento no ofrece entrada como invitado, aunque antes se haya usado la demo en ese navegador.
- **Alcance:** una sola liga real en el piloto Spark, máximo 16 goles por partido. Varias ligas y votación del mejor jugador en línea no están en esta primera versión. No se diseñaron fotos nuevas de camisetas.

## El día del lanzamiento

1. **Elige el dominio y dónde alojarlo.** La opción recomendada es servir la app real en Firebase Hosting y conservar GitHub Pages como enlace provisional hasta el cambio. Usa la raíz del nombre elegido, por ejemplo, un subdominio de aplicación. Comprar el dominio no activa la app por sí solo.
2. **Autoriza el nombre de la web en Firebase Authentication.** En *Authentication → Settings → Authorized domains*, agrega el host exacto que usarán los jugadores; autoriza también el host de pruebas si vas a usarlo. Mantén el `authDomain` público de Firebase en la configuración de la app. No envíes contraseñas ni credenciales de administrador.
3. **Activa únicamente las reglas revisadas para el piloto.** Antes de publicar compáralas con las reglas vigentes y conserva una copia de respaldo. El proyecto es `liga-de-changuitas` y el documento privado `pilotConfig/access` necesita `enabled` (booleano) y `adminEmail` (correo verificado del administrador, exacto). Esto se configura en Firebase con permisos de administrador; nunca se sube el correo a GitHub. No se necesitan Cloud Functions ni un cambio de plan para este piloto.
4. **Sirve la carpeta compilada.** Desde esta carpeta, `npm ci` y `npm run build:release` la regeneran si tienes los seis valores web públicos en `.env.release.local` (plantilla: `.env.example`). El comando deja `release-dist` en esta misma carpeta, lista para usar con `firebase.release.json`. Tras aprobar la publicación, apunta solo Hosting a esa carpeta. No subas todo el código ni el ZIP al hosting como si fuera la web estática.
5. **Conecta el dominio en Hosting.** Agrega el dominio en la consola, copia solamente los registros DNS que te indique Firebase y espera que el certificado HTTPS esté activo. Si un dominio ya tiene correo, no elimines sus registros de correo. No compartas la invitación hasta verificar el acceso bajo el dominio definitivo.
6. **Prueba con dos cuentas.** La administradora inicia sesión, genera una invitación y registra un partido. En una ventana privada, un jugador crea su cuenta, confirma el correo, abre el enlace, ve el resultado y no puede editarlo. Comprueba la instalación en el celular. Un dispositivo que tenía instalada la demo puede necesitar instalar el icono nuevo desde el dominio definitivo.

## Si algo no funciona

- Mantén el enlace provisional de GitHub Pages mientras pruebas el dominio. No abras las reglas ni actives facturación para resolver un error de acceso. Para pausar el piloto, el administrador del proyecto puede cambiar `enabled` a `false` en el documento privado.
- El archivo `firebase.release.json` solo describe el Hosting; no despliega reglas ni aprovisiona usuarios por sí mismo.
- El aviso de no indexar sirve para buscadores; la privacidad real depende del correo verificado, la membresía y las reglas del piloto.

Referencias oficiales: [dominio en Firebase Hosting](https://firebase.google.com/docs/hosting/custom-domain?hl=es-419), [dominios autorizados de Firebase Auth](https://firebase.google.com/docs/auth/faq-and-troubleshooting), [reglas de Firestore](https://firebase.google.com/docs/firestore/security/get-started).
