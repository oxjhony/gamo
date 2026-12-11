# gamiColor — Informe técnico de la Fase 5 (validación, optimización y compilación móvil)

Fecha: 2026-12-10.
Alcance: el proyecto completo tras las fases 1, 2 y 3. La **Fase 4 (gamificación: estrellas, logros, niveles, desbloqueo) no está implementada**; lo que depende de ella se indica como "no aplicable".

> Regla de este informe: solo figura como superada una prueba que se ejecutó y pasó. Lo que no se pudo ejecutar se indica como **no ejecutado**, con el motivo.

---

## 1. Resumen

| Comprobación | Resultado |
|---|---|
| Compilación web de producción (`ng build`) | ✅ Sin errores ni avisos |
| Análisis estático (`ng lint`) | ✅ Sin incidencias |
| Pruebas unitarias (Vitest) | ✅ 96/96 (14 archivos) |
| Pruebas E2E en Chrome con emulación táctil móvil (Playwright) | ✅ 31/31 (en la ejecución final) |
| APK de prueba (`assembleDebug`) | ✅ Generado e inspeccionado |
| APK y AAB de publicación (R8 activado) | ✅ Generados, tras corregir un fallo de R8 |
| Firma de publicación | ✅ Verificada con una clave de prueba desechable |
| Instalación y uso en un dispositivo o emulador Android | ❌ **No ejecutado**: no hay dispositivo conectado ni ningún AVD |
| Desbloqueo de dibujos | ➖ No aplicable: pertenece a la Fase 4, que no está implementada |

Se encontraron y corrigieron **6 problemas reales**: 3 de la app y 3 del proyecto Android (sección 3). Además, 2 pruebas nuevas fallaron por errores de las propias pruebas, que se corrigieron sin tocar la app (sección 4.4).

---

## 2. Entorno de pruebas

| Elemento | Versión |
|---|---|
| Sistema | Windows 10 Pro 10.0.19045 |
| Node.js | 24.23.0 (vía nvm) |
| Navegador de las E2E | Chrome instalado (`channel: 'chrome'`), 412×860, `deviceScaleFactor` 2, `isMobile`, `hasTouch` |
| JDK | Temurin 21.0.8 |
| Gradle / Android Gradle Plugin | 9.8.2 / 9.4.1 |
| Android SDK | compileSdk 37 (`android-37.0`), build-tools 36.0.0, minSdk 26, targetSdk 37 |

Las mediciones de rendimiento son de **Chrome en un PC con emulación móvil**, no de un teléfono real. Sirven para comparar y detectar regresiones, no como cifras de un dispositivo de gama media.

---

## 3. Problemas encontrados y correcciones

### 3.1 En la app

| # | Problema | Cómo se detectó | Corrección |
|---|---|---|---|
| A1 | **Pérdida del último cambio ante un cierre brusco.** El autoguardado espera 400 ms (debounce) y escribe en SQLite de forma asíncrona. Si la página se recarga o el sistema mata la app en ese intervalo, el cambio se pierde, aunque se fuerce el guardado al ocultarse la página. | E2E "cierre inesperado: recargar justo después de colorear" falló (la región volvió como pendiente). | **Diario de escritura anticipada** (`ProgressJournal`). Cada cambio se anota también, de forma síncrona, en `localStorage`. Sale del diario cuando SQLite confirma la escritura. Al abrir, lo que el diario tenga más reciente que la base de datos se recupera y se guarda en SQLite. Una entrada más antigua nunca pisa a una más nueva. Archivos: `domain/ports/progress-journal.port.ts`, `data/local-storage/local-storage-progress-journal.ts`, `core/persistence/coloring-persistence.service.ts`. 7 pruebas unitarias nuevas. |
| A2 | **El pellizco para alejar dejaba de funcionar.** Los controles de zoom de la Fase 3, en el centro del lateral derecho, capturaban el segundo dedo del pellizco. | E2E de la Fase 2 "zoom con dos dedos" falló (la escala se quedaba en 4). Una sonda confirmó que el dedo caía sobre `app-zoom-controls`. | Controles movidos a la esquina superior derecha, en horizontal, fuera de la zona natural del pellizco. |
| A3 | Avisos de presupuesto de estilos (`anyComponentStyle` > 2 kB) en tres componentes. | `ng build`. | Presupuesto ajustado a 4 kB (aviso) y 8 kB (error). Son hojas de 2,3–3,3 kB que se cargan con cada página (lazy): no es un problema de rendimiento. |

### 3.2 En el proyecto Android

| # | Problema | Cómo se detectó | Corrección |
|---|---|---|---|
| B1 | **`targetSdkVersion` no se aplicaba.** `variables.gradle` define 37, pero `app/build.gradle` no lo usaba, así que el APK heredaba targetSdk = minSdk = 26. Google Play lo rechazaría y Android aplicaría modos de compatibilidad antiguos. | Revisión de `build.gradle` (grep). | Se añadió `targetSdkVersion rootProject.ext.targetSdkVersion`. `aapt2 dump badging` confirma `targetSdkVersion:'37'`. |
| B2 | **El build de publicación fallaba en R8** (`minifyReleaseWithR8`): faltan clases de anotaciones (`com.google.errorprone.annotations.*`, `javax.annotation.*`) que usa Google Tink, dependencia transitiva del plugin SQLite. Bloqueaba el APK y el AAB de publicación. | `gradlew assembleRelease bundleRelease`. | Reglas `-dontwarn` en `proguard-rules.pro`. Son anotaciones que solo existen al compilar. SQLCipher y Capacitor ya traen sus propias reglas *keep*: se comprobó el `proguard.txt` del AAR de SQLCipher. |
| B3 | **Permisos innecesarios**: `USE_BIOMETRIC` y `USE_FINGERPRINT`, añadidos por `androidx.biometric` (vía el plugin SQLite) para bases cifradas con huella. gamiColor no usa cifrado (`no-encryption`) ni biometría. | `aapt2 dump badging`. | Eliminados con `tools:node="remove"` en el manifiesto. |

### 3.3 Mejoras de preparación (no eran fallos)

- **Iconos y pantalla de inicio con la identidad de gamiColor.** Antes eran los de la plantilla de Capacitor. Se generan de forma reproducible con `npm run android:assets` (`tools/android-assets/generate-android-assets.mjs`): icono clásico y redondo, icono adaptable (capa frontal + fondo degradado en XML) y *splash* para todas las densidades y orientaciones. En Android 12+ la pantalla de inicio usa `windowSplashScreen*` en `styles.xml`.
- **`sql-wasm.wasm` (650 kB) fuera del APK.** Solo lo usa la versión web; en Android se usa SQLite nativo (`ignoreAssetsPattern`). El APK de depuración pasó de 16,1 MB a 15,7 MB.
- **Firma de publicación opcional** mediante `android/keystore.properties`, ignorado por git (plantilla en `android/keystore.properties.example`).
- **Scripts npm**: `build:android`, `android:apk`, `android:aab`, `android:assets` y `android:open`. Usan `tools/android/gradlew.mjs`, que funciona en Windows, macOS y Linux.

---

## 4. Auditoría técnica

### 4.1 Revisión por área

| Área | Estado | Observaciones |
|---|---|---|
| Arquitectura | Correcta | Capas dominio, aplicación y datos con puertos (`ARTWORK_SOURCE`, `PROGRESS_REPOSITORY`, `PROGRESS_JOURNAL`, `SETTINGS_REPOSITORY`). El dominio no importa Angular. Única dependencia cruzada: `shared/ui/artwork-preview` reutiliza `features/editor/rendering/svg-renderer`. Es aceptable, pero conviene mover el renderizador a `shared/` si crece. |
| Componentes | Correcta | Standalone, `OnPush`, sin Zone.js. Componentes de presentación sin lógica de negocio (tarjeta, anillo, cabecera, estado vacío, paleta, barra de acciones, zoom). |
| Servicios y estado | Correcta | Signals. La sesión es una instancia por editor. `LibraryService` combina catálogo y progreso y descarta respuestas obsoletas cuando hay actualizaciones simultáneas. |
| Persistencia | Corregida (A1) | SQLite con migraciones versionadas (v1→v3) y escrituras en serie. Guardado forzado al pasar a segundo plano. Ahora también tiene el diario contra cierres bruscos. |
| Motor SVG | Correcta | El SVG se monta una vez y se actualizan solo los nodos que cambian. El hit-testing es nativo. Modo miniatura sin `data-region` ni números. |
| Paletas y correspondencia número-color | Correcta | El parser rechaza: números o colores repetidos, regiones cuyo número no coincide con el de su color, colores sin regiones, regiones ausentes en el SVG o sobrantes, y etiquetas fuera del viewBox. Las E2E lo verifican en **las 3 ilustraciones** (región por región y muestra por muestra). |
| Etiquetas numéricas | Correcta | Están dentro del propio SVG, así que nunca se desalinean. `pointer-events: none`. Tamaño en pantalla limitado a 30 px con zoom. Ver la observación O1. |
| Validación de colores | Correcta | Un color incorrecto no modifica la región, ni el progreso, ni el historial. Muestra un aviso con el número correcto. |
| Progreso por número y total | Correcta | Se calcula en el motor a partir del conjunto de regiones completadas. La biblioteca lo vuelve a validar contra la versión actual de cada ilustración. |
| Navegación | Correcta | Cuatro pestañas y el editor a pantalla completa. Los enlaces directos y las rutas desconocidas redirigen a Inicio. |
| Dependencias | Correcta | Versiones fijadas (sección 6). No hay dependencias sin uso. |

### 4.2 Código duplicado

- Los bloques de "cargando / error con reintentar" se repiten en las páginas de pestañas (Inicio, Categorías, Detalle, Galería, Perfil). Son plantillas cortas; podrían unificarse en un componente si se añaden más pantallas. **No se modificó** para no arriesgar funcionalidades sin necesidad.
- No se encontró lógica de negocio duplicada: las reglas de progreso viven solo en `ColoringEngine` y en `domain/library`.

### 4.3 Observaciones abiertas (no corregidas)

| # | Observación | Motivo / recomendación |
|---|---|---|
| O1 | Con la ilustración completa a la vista en un móvil de 412 px, los números de las regiones más pequeñas del gato (pupilas) miden 7,2 px en pantalla. | Es el tamaño que cabe dentro de la región. Con zoom se leen bien (se midieron entre 18,9 y 30 px). Agrandarlos taparía la región. Si se quiere, se puede fijar un mínimo y aceptar que el número desborde. |
| O2 | `ArtworkService` guarda en memoria cada ilustración cargada, y `LibraryService` carga todas (SVG incluido) para conocer su número de regiones. | Con 3 ilustraciones es despreciable (apertura de 83–111 ms). Con un catálogo grande: añadir `regionCount` a `catalog.json` desde el pipeline y limitar la caché (LRU). |
| O3 | Se mantiene el permiso `INTERNET`. | Capacitor lo usa para la recarga en vivo durante el desarrollo. La app no descarga nada. Se puede quitar de la versión de publicación si se desea. |
| O4 | El release usa R8 (minificación). | Compila, pero **no se ha ejecutado en un dispositivo**. Antes de publicar, hay que probar el APK de publicación en un teléfono (sección 4.4, pruebas no ejecutadas). |

### 4.4 Pruebas ejecutadas

#### Unitarias (Vitest) — `npx ng test --watch=false`

**Resultado: 14 archivos, 96 pruebas, 96 superadas.**

Incluyen el motor de coloreado, el historial, el parser (integridad de paletas), los colores, el visor y los gestos, el lienzo, la sesión del editor (incluido el guardado explícito y la preferencia de resaltado), la persistencia (debounce, escrituras simultáneas, errores y **diario de cierre brusco**), el diario en `localStorage` (diario dañado, entradas antiguas), la biblioteca (recientes, recomendados, galería, estadísticas), las preferencias y el formato de fechas.

#### E2E (Playwright, Chrome con emulación táctil) — `npx playwright test`

**Ejecución final: 31 pruebas, 31 superadas.** 15 pruebas venían de la Fase 2 (`e2e/coloring.spec.ts`) y 16 se añadieron en esta fase (`e2e/app.spec.ts`).

| Requisito de la fase | Prueba(s) | Resultado |
|---|---|---|
| Navegación entre pantallas | Pestañas Inicio, Categorías, Detalle, Editor, Volver, Galería y Perfil · categoría vacía y ruta desconocida · enlace directo y Volver | ✅ |
| Apertura de ilustraciones | Las 3 ilustraciones abren con todas sus regiones y números | ✅ |
| Selección de regiones | Selección individual de las 23 regiones del gato, sin afectar a las demás | ✅ |
| Correspondencia número-color | Integridad región por región y muestra por muestra en las 3 ilustraciones | ✅ |
| Relleno correcto y rechazo de colores incorrectos | Rechazo con aviso (gato y foto) · una región completada no cuenta dos veces · la foto se revela solo con el acierto | ✅ |
| Números visibles en regiones pendientes | Visibles y correctos en las 3 ilustraciones · se ocultan al completar | ✅ |
| Contadores por número y progreso total | Recalculados tras cada acierto, deshacer y restablecer · contador del número seleccionado | ✅ |
| Zoom y desplazamiento | Pellizco, arrastre, temblor del dedo, rueda (Fase 2) · botones acercar, alejar, límites y ajustar | ✅ (tras corregir A2) |
| Etiquetas: alineación, legibilidad y toques | Anclaje sobre su región (hit-testing real) y texto centrado en el anclaje: al abrir, con zoom máximo, tras desplazar, tras pellizcar, en tableta horizontal y en móvil pequeño · tamaño ≤ 30 px con zoom máximo · tocar sobre un número colorea su región | ✅ |
| Deshacer y rehacer | Deshacer, rehacer, borrar y restablecer respetan la regla número-color · deshacer también se guarda | ✅ |
| Guardado automático | Recuperación tras recargar · salir del editor justo después de colorear | ✅ |
| Guardado explícito: regiones, paleta y progreso por número | Botón Guardar: aviso y estado "Guardado"; tras recargar coinciden regiones, colores, paleta (número, color y pendientes), número seleccionado y progreso | ✅ (tras corregir la prueba, ver abajo) |
| Recuperación de partidas | Recargar justo después de colorear sin esperar el guardado · cerrar la pestaña justo después de colorear | ✅ (tras corregir A1) |
| Actualización del progreso | La galería pasa de Pendientes a Terminados · perfil (completados, en curso, regiones, progreso general) · categoría 1/1 | ✅ |
| Preferencias | Resaltado desactivado y tema oscuro se aplican y se conservan al recargar | ✅ |
| Sin conexión | Con el catálogo ya cargado y la red cortada: abrir otra ilustración, colorear, guardar y ver el progreso en Inicio | ✅ |
| Adaptación a resoluciones | 412×860, 1180×820 (tableta horizontal) y 360×740 | ✅ |
| Desbloqueo de dibujos | — | ➖ No aplicable (Fase 4) |

**Historial honesto de fallos durante la fase:**

1. Primera ejecución tras la Fase 3: 14/15. Falló "zoom con dos dedos" por el problema **A2**, corregido en la app.
2. Primera ejecución con las pruebas nuevas: 28/31.
   - "Cierre inesperado: recargar": problema real **A1**, corregido en la app.
   - "Botones de zoom": **error de la prueba**. Comprobaba si el botón estaba activo antes de que Angular repintara y acababa pulsando un botón que se desactivaba. Se corrigió la prueba para esperar a cada escala.
   - "Botón Guardar": **error de la prueba**. Elegía un número ya terminado; al reabrir, la app selecciona a propósito el siguiente pendiente (regla de la Fase 2). Se corrigió la prueba para elegir un número con regiones pendientes.
3. Ejecución final: **31/31**.

#### Mediciones de rendimiento (Chrome con emulación móvil, no en un teléfono)

| Medida | Resultado |
|---|---|
| Tiempo desde tocar la tarjeta hasta el editor listo (regiones y números colocados) | gato 111 ms (23 regiones) · escudo 83 ms (17) · escudo-foto 91 ms (28) |
| Latencia del toque (levantar el dedo → región coloreada en el DOM) | mediana 17,0 ms, máximo 18,2 ms (n = 8). Objetivo de la Fase 1: < 50 ms |
| Memoria al entrar y salir del editor (escudo-foto) | 15 ciclos con GC forzado: el heap crece cada vez menos (+0,40 → +0,03 MB) y se estabiliza en ~12,8 MB. Nodos (2568) y listeners (104) constantes desde el segundo ciclo. **No hay fuga.** |
| Tamaño web inicial | 811 kB sin comprimir (~172 kB transferidos). El editor (43 kB) y cada pantalla se cargan bajo demanda. |

#### Android

| Prueba | Resultado |
|---|---|
| `npm run android:apk` (build web + `cap sync` + `assembleDebug`) | ✅ `app-debug.apk`, 15,7 MB |
| Inspección del APK (`aapt2 dump badging`) | ✅ `com.gamicolor.app`, versionCode 1, versionName 1.0, targetSdk 37. Permisos finales: `INTERNET`, `VIBRATE` y el permiso interno `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` de AndroidX. Catálogo, ilustraciones e `index.html` empaquetados. |
| `assembleRelease` + `bundleRelease` (R8) | ✅ tras corregir **B2**: APK 11,1 MB y AAB 8,1 MB |
| Firma de publicación con una clave de prueba | ✅ `jarsigner -verify` → "jar verified" (AAB) · `apksigner verify` → firmante "CN=Prueba gamiColor" (APK). La clave y los artefactos firmados se eliminaron después. |
| Instalar y usar el APK en un teléfono o emulador | ❌ **No ejecutado.** No hay dispositivo conectado (`adb devices` vacío), no hay AVD y el SDK no tiene `cmdline-tools` para crear uno. |

**Pruebas pendientes en un dispositivo real** (no ejecutadas):

1. Instalar `app-debug.apk`. Comprobar el arranque, la pantalla de inicio, el icono adaptable y la vibración.
2. Colorear y cerrar la app desde "Recientes", o matarla con `adb shell am kill com.gamicolor.app`, y reabrirla: el progreso debe seguir.
3. Modo avión desde el primer arranque: todo debe funcionar.
4. Rotación y tableta.
5. Repetir los puntos 1–3 con el APK de publicación (R8).

---

## 5. Comportamiento sin conexión y ante cierres

- **Sin conexión.** En Android, Capacitor sirve la app desde los assets del APK. El catálogo, las ilustraciones y la base de datos son locales; no hay llamadas de red. En la web (sin service worker), la prueba cubre el caso "app ya cargada, red cortada".
- **Cierre inesperado.** Hay tres defensas:
  1. Guardado forzado al pasar a segundo plano (`pause`, `appStateChange`, `visibilitychange`, `pagehide`).
  2. Escrituras SQLite en transacción.
  3. Diario síncrono (A1) que cubre el intervalo del debounce. La recuperación está probada en web (recarga y cierre de pestaña) y con pruebas unitarias; **no se ha probado matando el proceso en Android** (ver pruebas pendientes).

---

## 6. Dependencias utilizadas

**Ejecución:** `@angular/*` 22.3.0 · `@ionic/angular` ^9.0.0 (instalado 9.0.15) · `ionicons` ^8.1.0 · `@capacitor/core` y `@capacitor/android` 9.1.0 · `@capacitor/app` 9.0.2 · `@capacitor/haptics` 9.0.0 · `@capacitor/keyboard` 9.0.0 · `@capacitor/status-bar` 9.0.2 · `@capacitor-community/sqlite` ~8.1.1 (SQLCipher 4.17.0 en Android; jeep-sqlite + `sql.js` 1.12.0 en web) · `rxjs` ~7.8.0 · `tslib` ^2.3.0.

**Desarrollo:** `@angular/cli` y `@angular/build` 22.3.0 · `typescript` ~6.0.0 · `vitest` ^5.1.0 + `jsdom` ^31.0.0 · `@playwright/test` ~1.65.2 · `eslint` ^10.10.0 + `angular-eslint` 22.8.0 + `typescript-eslint` ^8.61.0 · `@capacitor/cli` 9.1.0.

No se añadió ninguna dependencia en esta fase.

---

## 7. Instrucciones para ejecutar el proyecto

Requisitos: Node ≥ 22.22.3 o ≥ 24.15 (Angular 22). En este equipo, si `node -v` muestra 22.12, usa la 24 instalada con nvm (`nvm use 24.23.0` en una terminal de administrador).

```bash
npm ci                    # dependencias
npm start                 # app en http://localhost:4200
npm run test:ci           # pruebas unitarias
npm run lint              # análisis estático
npm run e2e               # pruebas E2E (levanta ng serve en el puerto 4300; usa Chrome instalado)
```

---

## 8. Instrucciones para compilar Android

Requisitos: JDK 21, Android SDK con la plataforma 37 y build-tools ≥ 36 (`ANDROID_HOME` definido) y Node como en la sección 7.

### 8.1 APK de prueba (depuración)

```bash
npm run android:apk
# → android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Para abrir el proyecto en Android Studio: `npm run android:open`.
Si cambia el logotipo, regenera los iconos y el splash: `npm run android:assets`.

### 8.2 Android App Bundle (AAB) para Google Play

1. **Crear la clave de subida** (una sola vez; guárdala fuera del repositorio y con copia de seguridad):
   ```bash
   keytool -genkeypair -v -keystore android/gamicolor-release.jks -alias gamicolor \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. **Configurar la firma**: copia `android/keystore.properties.example` como `android/keystore.properties` y rellena las contraseñas. Ese archivo y los `.jks` están en `.gitignore`. Sin él, el release se genera sin firmar.
3. **Subir la versión** en `android/app/build.gradle`: `versionCode` (entero que crece en cada publicación) y `versionName`.
4. **Generar el AAB**:
   ```bash
   npm run android:aab
   # → android/app/build/outputs/bundle/release/app-release.aab
   ```
5. **Verificar la firma**: `jarsigner -verify android/app/build/outputs/bundle/release/app-release.aab` debe responder "jar verified".
6. Subirlo a Google Play Console. Se recomienda **Play App Signing**: Google guarda la clave de firma de la app y tú solo la de subida. El AAB permite que Play entregue a cada teléfono solo su arquitectura de `libsqlcipher.so` (~2 MB en lugar de ~7,6 MB para las cuatro).

APK de publicación firmado (para distribuir fuera de Play): `node tools/android/gradlew.mjs assembleRelease` → `android/app/build/outputs/apk/release/app-release.apk`.

---

## 9. Archivos de esta fase

- **App:** `domain/ports/progress-journal.port.ts`, `data/local-storage/local-storage-progress-journal.ts` (+ spec), `core/persistence/coloring-persistence.service.ts` (+ spec), `core/persistence/persistence.tokens.ts`, `app.config.ts`, `data/in-memory/in-memory.repositories.ts`, `features/editor/components/zoom-controls/zoom-controls.component.ts`, `features/editor/pages/editor.page.scss`, `angular.json`.
- **Pruebas:** `e2e/app.spec.ts` (nuevo) y `e2e/helpers.ts` (`openArtwork`, `metaOf`, `waitEditorReady` genérico).
- **Android:** `app/build.gradle` (targetSdk, assets, firma), `app/proguard-rules.pro`, `app/src/main/AndroidManifest.xml`, `res/**` (iconos, splash, estilos), `keystore.properties.example`, `.gitignore`.
- **Herramientas:** `tools/android-assets/generate-android-assets.mjs`, `tools/android/gradlew.mjs`, scripts en `package.json`.
