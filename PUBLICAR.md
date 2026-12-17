# Publicacion con GitHub Pages

El codigo esta en `Liga-de-Changuitas/liga-de-changuitas`. El workflow de la raiz instala dependencias, compila esa carpeta y publica su salida `dist`.

1. En GitHub, abre **Settings > Pages > Build and deployment > Source** y elige **GitHub Actions**.
2. Desde **Actions > Publicar Liga de Changuitas**, ejecuta **Run workflow** en `main` si no se inicio automaticamente.
3. El enlace esperado es https://measing.github.io/Liga-de-Changitas/. Confirma el enlace publicado en **Settings > Pages**.

Inicialmente se muestra la demo. Solo cuando Firebase tenga Authentication, Firestore, sus reglas y la funcion `leagueAction` desplegados, agrega la configuracion web de Firebase como variables del repositorio (Settings > Secrets and variables > Actions > Variables) con los nombres de `.env.example` y vuelve a ejecutar el workflow. No agregues `.env.local`, cuentas de servicio ni otras credenciales privadas.
