# Cómo generar y descargar el APK de Corona de Ceniza en Android

Este proyecto ya está completamente preparado con **Capacitor** y **GitHub Actions** para compilar automáticamente un archivo `.apk` instalable en cualquier celular Android directamente en la nube de GitHub (sin necesidad de instalar Android Studio en tu computadora).

## Opción 1: Compilar y descargar el APK automáticamente desde GitHub (Recomendado)

1. **Sube este proyecto a GitHub** usando el botón **GitHub** de AI Studio.
2. En tu repositorio de GitHub, ve a la pestaña **Actions**.
   - Verás que el flujo **"Compilar APK Android (Corona de Ceniza)"** se ejecuta automáticamente tras subir los archivos a `main`.
   - También puedes ejecutarlo manualmente cuando quieras haciendo clic en **Run workflow** (con la casilla **"Publicar el APK en GitHub Releases"** marcada).
3. Espera unos 3–5 minutos a que aparezca el check verde ✅.
4. **Descarga el APK**:
   - Desde **Releases** (lado derecho del repositorio): abre la versión `v1.0.0` y descarga **`CoronaDeCeniza.apk`**.
   - O desde **Actions → entra al último build verde → sección Artifacts → `CoronaDeCeniza-Android-APK`**.

## Cómo instalar el APK en tu celular Android

1. Abre el archivo **`CoronaDeCeniza.apk`** descargado en tu teléfono.
2. Si Android muestra un aviso de seguridad, pulsa **Ajustes → Permitir instalar aplicaciones de esta fuente**.
3. Pulsa **Instalar** y abre **Corona de Ceniza**.

## Opción 2: Compartir el enlace de descarga público

Una vez que GitHub cree la **Release**, copia el enlace de `https://github.com/TU_USUARIO/TU_REPO/releases/latest` y compártelo con quien quieras para que puedan bajar el `.apk` directamente a sus celulares.

## Nota sobre compilación local (Opcional)

Si alguna vez deseas compilar el APK en tu propia PC con Node.js 22+, Java 21 y Android Studio:

```bash
npm install
npm run build
npm install --no-save @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7
npx cap add android
npx cap sync android
npx cap open android
```
