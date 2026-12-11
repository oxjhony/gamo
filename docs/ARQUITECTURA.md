# gamiColor — Documento técnico de arquitectura (Fase 1)

> Estado: propuesta previa a la implementación.
> Fecha: 2026-12-05.
> Alcance: aplicación móvil (Android/iOS) de coloreado por regiones SVG, offline-first.

---

## 0. Análisis de requisitos y punto de partida

**Estado del proyecto:** el directorio `gamiColor` está vacío. No hay versiones ni configuraciones heredadas que respetar, así que el proyecto se creará desde cero.

**Entorno detectado:**

| Herramienta | Versión | Observación |
|---|---|---|
| Node.js | 22.12.0 | Válida para Angular y Capacitor actuales (LTS). |
| npm | 10.8.2 | OK. |
| Ionic CLI (global) | 7.2.1 | Actualizada el 2026-12-05 desde la 5.4.16, que era anterior a Angular standalone y a Capacitor 5+ y generaba plantillas incompatibles. |

**Requisitos no funcionales que guían las decisiones:**

1. **Táctil primero.** Tocar una región debe responder en menos de 50 ms. El zoom y el desplazamiento deben ir a 60 fps en gama media.
2. **Offline total.** El catálogo base viene empaquetado en la app. La red solo sirve para packs opcionales en el futuro.
3. **Cero pérdida de progreso.** Guardado automático tolerante a cierres bruscos del sistema operativo.
4. **Escalable en contenido.** Añadir ilustraciones no debe requerir tocar código: basta con datos y assets.
5. **Motor desacoplado de la UI.** La lógica de coloreado se puede probar sin Angular ni DOM.

**Dos modos de juego** que el diseño soporta desde el inicio (aunque se implementen por fases):

- **Por números (*Color by Number*):** cada región tiene asignado un índice de paleta. Solo se rellena con el color correcto. El progreso es medible (regiones correctas / total).
- **Libre:** cualquier color en cualquier región. El progreso se mide por regiones rellenadas.

---

## 1. Arquitectura propuesta

Arquitectura por capas con **features aisladas** (*feature-sliced*), componentes standalone de Angular y estado reactivo con **Signals**.

```
┌──────────────────────────────────────────────────────────────────┐
│  PRESENTACIÓN  (Ionic + Angular standalone)                       │
│  features/home · catalog · editor · gallery · progress · settings │
│  Componentes "tontos" (UI) + páginas contenedoras delgadas        │
└───────────────▲──────────────────────────────────────────────────┘
                │ signals / métodos de fachada
┌───────────────┴──────────────────────────────────────────────────┐
│  APLICACIÓN  (servicios Angular: fachadas y stores)               │
│  EditorStore · CatalogService · GalleryService · ProgressService  │
│  AutosaveService · RewardService · PaletteService                 │
└───────────────▲─────────────────────────▲────────────────────────┘
                │ usa (TS puro)            │ usa (interfaces/puertos)
┌───────────────┴─────────────┐  ┌────────┴─────────────────────────┐
│  DOMINIO  (TypeScript puro, │  │  DATOS / INFRAESTRUCTURA          │
│  sin Angular ni DOM)        │  │  Repositorios (puertos)            │
│  ColoringEngine             │  │  ├─ SqliteDatabase + migraciones   │
│  CommandHistory (undo/redo) │  │  ├─ ArtworkAssetLoader (SVG/JSON)  │
│  ProgressCalculator         │  │  ├─ FileStorage (PNG exportados)   │
│  LevelRules / RewardRules   │  │  └─ Preferences (ajustes)          │
└─────────────────────────────┘  └──────────────────────────────────┘
                                          │
                                 Capacitor plugins (nativo)
```

**Principios:**

- **Regla de dependencias:** la presentación depende de la aplicación. La aplicación depende del dominio y de los *puertos* (interfaces) de datos. El dominio no depende de nadie.
- **Puertos y adaptadores:** los repositorios se definen como interfaces (`ProgressRepository`, etc.) con `InjectionToken`. Así, la implementación SQLite se puede sustituir por una en memoria para tests o por IndexedDB para la versión web.
- **Estado:** Signals de Angular (`signal`, `computed`). Sin NgRx: el estado global es pequeño y el estado pesado (el editor) es local a una sesión. Un *store* por feature basta.
- **Rendimiento del editor:** el SVG se monta una vez. Los cambios de color se aplican **imperativamente** sobre el nodo `<path>` afectado (vía un `SvgRenderer` dedicado), no re-renderizando plantillas Angular para miles de regiones.
- **Zoneless:** se activa la detección de cambios sin Zone.js (`provideZonelessChangeDetection`), viable porque todo el estado son signals. Así se evitan ciclos de detección en cada `pointermove` del zoom.

---

## 2. Estructura de carpetas

```
gamiColor/
├── capacitor.config.ts
├── ionic.config.json
├── angular.json
├── package.json
├── docs/
│   └── ARQUITECTURA.md
├── tools/                              # Pipeline de contenido (Node, fuera de la app)
│   ├── artwork-pipeline/
│   │   ├── build-artworks.ts           # Normaliza SVG → genera manifest + metadatos
│   │   ├── svgo.config.mjs
│   │   ├── label-placement.ts          # Calcula posición de números (polylabel)
│   │   └── validate-artwork.ts         # Valida IDs, regiones, paleta
│   └── raw-art/                        # SVG fuente de los ilustradores (no se empaqueta)
├── src/
│   ├── main.ts                         # bootstrapApplication + providers
│   ├── index.html
│   ├── global.scss
│   ├── theme/
│   │   └── variables.scss
│   ├── assets/
│   │   ├── artworks/
│   │   │   ├── catalog.json            # Manifest generado (categorías + índice de ilustraciones)
│   │   │   └── <artworkId>/
│   │   │       ├── art.svg             # SVG normalizado (regiones + capa de líneas)
│   │   │       ├── meta.json           # Paleta, regiones, etiquetas, dificultad
│   │   │       └── thumb.webp          # Miniatura en blanco y negro
│   │   ├── icons/
│   │   └── sounds/
│   └── app/
│       ├── app.component.ts
│       ├── app.routes.ts               # Rutas raíz con lazy loading por feature
│       ├── app.config.ts               # Providers globales (DB, repos, Ionic)
│       │
│       ├── core/                       # Singletons transversales
│       │   ├── bootstrap/
│       │   │   └── app-initializer.ts  # Abre DB, migra, precarga catálogo
│       │   ├── platform/
│       │   │   ├── app-lifecycle.service.ts   # pause/resume → flush autosave
│       │   │   └── haptics.service.ts
│       │   ├── logging/
│       │   │   └── logger.service.ts
│       │   └── error/
│       │       └── global-error-handler.ts
│       │
│       ├── domain/                     # TS puro: SIN imports de Angular/Ionic/DOM
│       │   ├── models/                 # Interfaces y tipos (ver sección 4)
│       │   │   ├── artwork.model.ts
│       │   │   ├── palette.model.ts
│       │   │   ├── coloring-session.model.ts
│       │   │   ├── progress.model.ts
│       │   │   └── reward.model.ts
│       │   ├── coloring-engine/
│       │   │   ├── coloring-engine.ts          # Reglas de rellenado y validación
│       │   │   ├── fill-state.ts               # Estructura inmutable de rellenos
│       │   │   └── coloring-engine.spec.ts
│       │   ├── history/
│       │   │   ├── command.ts                  # Interfaz Command
│       │   │   ├── fill-command.ts
│       │   │   ├── batch-fill-command.ts       # p. ej. "rellenar todas las del color N"
│       │   │   └── command-history.ts          # Pilas undo/redo con límite
│       │   ├── progress/
│       │   │   ├── progress-calculator.ts
│       │   │   ├── level-rules.ts              # XP → nivel
│       │   │   └── reward-rules.ts             # Evaluación de logros
│       │   └── ports/                          # Interfaces de repositorios
│       │       ├── artwork-catalog.port.ts
│       │       ├── session.repository.ts
│       │       ├── progress.repository.ts
│       │       ├── gallery.repository.ts
│       │       └── settings.repository.ts
│       │
│       ├── data/                       # Adaptadores de infraestructura
│       │   ├── sqlite/
│       │   │   ├── sqlite-database.service.ts  # Conexión, transacciones, cola de escritura
│       │   │   ├── migrations/
│       │   │   │   ├── index.ts
│       │   │   │   ├── 001-initial.ts
│       │   │   │   └── 002-....ts
│       │   │   └── repositories/
│       │   │       ├── sqlite-session.repository.ts
│       │   │       ├── sqlite-progress.repository.ts
│       │   │       └── sqlite-gallery.repository.ts
│       │   ├── assets/
│       │   │   ├── asset-artwork-catalog.ts    # Lee catalog.json / meta.json / art.svg
│       │   │   └── svg-cache.service.ts        # LRU de SVG parseados
│       │   ├── files/
│       │   │   └── file-storage.service.ts     # PNG exportados (Filesystem)
│       │   ├── preferences/
│       │   │   └── preferences-settings.repository.ts
│       │   └── in-memory/                       # Implementaciones para tests
│       │
│       ├── shared/                     # UI reutilizable sin lógica de negocio
│       │   ├── components/
│       │   │   ├── artwork-card/
│       │   │   ├── progress-ring/
│       │   │   ├── empty-state/
│       │   │   └── level-badge/
│       │   ├── directives/
│       │   ├── pipes/
│       │   └── utils/
│       │
│       └── features/
│           ├── home/
│           │   ├── home.page.ts
│           │   └── home.routes.ts
│           ├── catalog/
│           │   ├── catalog.routes.ts
│           │   ├── pages/
│           │   │   ├── categories.page.ts
│           │   │   └── category-detail.page.ts
│           │   └── services/
│           │       └── catalog.service.ts
│           ├── editor/
│           │   ├── editor.routes.ts
│           │   ├── pages/
│           │   │   └── editor.page.ts             # Contenedor delgado: compone y conecta
│           │   ├── components/
│           │   │   ├── coloring-canvas/           # Host del SVG + gestos
│           │   │   ├── palette-bar/               # Paleta horizontal con progreso por color
│           │   │   ├── editor-toolbar/            # Undo/redo, pista, zoom-fit
│           │   │   └── completion-modal/
│           │   ├── rendering/
│           │   │   ├── svg-renderer.ts            # Aplica fills al DOM SVG (imperativo)
│           │   │   ├── number-labels-layer.ts     # Capa de números según zoom
│           │   │   └── highlight-layer.ts         # Resalta regiones del color activo
│           │   ├── gestures/
│           │   │   ├── viewport-controller.ts     # Matriz de transformación (pan/zoom)
│           │   │   └── tap-detector.ts            # Distingue tap vs. arrastre
│           │   └── state/
│           │       ├── editor.store.ts            # Signals de sesión, orquesta engine + history
│           │       └── autosave.service.ts
│           ├── gallery/
│           │   ├── gallery.routes.ts
│           │   ├── pages/
│           │   │   ├── gallery.page.ts
│           │   │   └── artwork-viewer.page.ts
│           │   └── services/
│           │       ├── gallery.service.ts
│           │       └── artwork-export.service.ts  # SVG → PNG (canvas) + compartir
│           ├── progress/
│           │   ├── progress.routes.ts
│           │   ├── pages/
│           │   │   └── achievements.page.ts
│           │   └── services/
│           │       ├── progress.service.ts
│           │       └── reward.service.ts
│           └── settings/
│               └── settings.page.ts
├── android/                            # Generado por Capacitor
└── ios/                                # Generado por Capacitor
```

**Reglas de importación** (se refuerzan con ESLint `no-restricted-imports` o `eslint-plugin-boundaries`):

- `domain/**` no importa `@angular/*`, `@ionic/*`, `@capacitor/*` ni `data/**`.
- `features/A/**` no importa `features/B/**`. Lo compartido sube a `shared/` o `core/`.
- `data/**` implementa los puertos de `domain/ports`. La UI nunca importa `data/**` directamente.

---

## 3. Descripción de módulos

| Módulo | Responsabilidad | No hace |
|---|---|---|
| **core/bootstrap** | Arranque: abre SQLite, ejecuta migraciones, carga `catalog.json`, hidrata ajustes. Se ejecuta con `provideAppInitializer`. | Lógica de negocio. |
| **core/platform** | Escucha `App.appStateChange` y `pause` de Capacitor y emite eventos para forzar el guardado. Encapsula `Haptics`. | Conocer el editor. |
| **domain/coloring-engine** | Fuente de verdad de *qué* está coloreado: aplica un relleno si las reglas del modo lo permiten, calcula si la obra está completa y devuelve un nuevo `FillState` inmutable. | Tocar el DOM ni persistir. |
| **domain/history** | Patrón *Command*: `execute()/undo()` sobre el `FillState`. Pilas con límite (p. ej. 200) y fusión de comandos consecutivos opcional. | Saber de la UI. |
| **domain/progress** | Funciones puras: XP por obra, niveles, condiciones de logros. | Persistir. |
| **domain/ports** | Contratos de acceso a datos. | — |
| **data/sqlite** | Conexión única, migraciones versionadas, transacciones y **cola de escritura serializada** (SQLite no tolera bien escrituras concurrentes desde JS). | Reglas de juego. |
| **data/assets** | Carga `catalog.json`, `meta.json` y `art.svg` (con `fetch` sobre assets locales) y cachea los SVG parseados (LRU). | Modificar SVG. |
| **data/files** | Guarda y lee los PNG de la galería en `Directory.Data`. | Renderizar. |
| **features/catalog** | Lista categorías e ilustraciones combinando el manifest con el estado del usuario (no empezado / en curso % / terminado). | Cargar SVG completos. |
| **features/editor** | Experiencia de coloreado: canvas, gestos, paleta, toolbar, autosave, modal de fin. | Calcular XP (delega en `ProgressService`). |
| **editor/rendering** | `SvgRenderer`: recibe *diffs* del store (`regionId → color`) y actualiza `fill` en los `<path>`. Gestiona la capa de números y el resaltado. | Decidir si un relleno es válido. |
| **editor/gestures** | `ViewportController`: matriz `scale/translate` con límites, inercia opcional y *zoom-to-fit*. `TapDetector`: un tap válido es < 10 px de desplazamiento y < 250 ms, con un solo puntero. | Saber de regiones. |
| **editor/state** | `EditorStore`: punto de orquestación. Recibe `tapRegion(id)`, consulta el engine, ejecuta el comando, emite el diff al renderer, marca el estado como sucio para el autosave y dispara la finalización. | Acceso directo a SQLite. |
| **features/gallery** | Obras terminadas: lista, visor, exportar PNG, compartir, reiniciar o recolorear. | — |
| **features/progress** | `ProgressService` (XP, nivel, rachas) y `RewardService` (desbloqueos: paletas, ilustraciones, insignias). Expone signals para la UI. | — |
| **features/settings** | Sonido, vibración, mostrar números, resaltado del color activo, tema. | — |
| **shared** | Componentes visuales puros (`input()`/`output()`), pipes y utilidades. | Inyectar servicios de dominio. |

### Relaciones principales

```
EditorPage ──► EditorStore ──► ColoringEngine (dominio)
                   │       └─► CommandHistory (dominio)
                   ├─► SvgRenderer / ViewportController (UI imperativa)
                   ├─► AutosaveService ──► SessionRepository (puerto) ──► SqliteSessionRepository
                   └─► ProgressService ──► ProgressRepository ──► SqliteProgressRepository
                                   └─► RewardService ──► RewardRules (dominio)
CatalogService ──► ArtworkCatalogPort ──► AssetArtworkCatalog
              └─► SessionRepository (para mostrar % de avance)
GalleryService ──► GalleryRepository + ArtworkExportService ──► FileStorage
```

---

## 4. Modelos e interfaces

### 4.1 Ilustraciones y catálogo

```ts
// domain/models/artwork.model.ts
export type ArtworkId = string;   // slug estable: 'fox-forest-01'
export type RegionId = string;    // id del <path> en el SVG: 'r-0042'
export type CategoryId = string;

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface Category {
  id: CategoryId;
  nameKey: string;            // clave i18n
  icon: string;
  order: number;
}

/** Entrada ligera del catálogo (catalog.json): no incluye regiones. */
export interface ArtworkSummary {
  id: ArtworkId;
  categoryId: CategoryId;
  titleKey: string;
  difficulty: Difficulty;
  regionCount: number;
  thumbnail: string;          // ruta relativa a assets
  unlock: UnlockRequirement;  // ver reward.model
  version: number;            // permite migrar progreso si el SVG cambia
  tags?: string[];
}

/** Metadatos completos de una ilustración (meta.json). */
export interface ArtworkDefinition extends ArtworkSummary {
  viewBox: { width: number; height: number };
  palette: PaletteEntry[];
  regions: RegionDefinition[];
  svgPath: string;            // assets/artworks/<id>/art.svg
}

export interface RegionDefinition {
  id: RegionId;
  /** Índice en la paleta (modo por números). */
  colorIndex: number;
  /** Punto óptimo para el número (pole of inaccessibility), en coordenadas del viewBox. */
  label: { x: number; y: number; size: number };
  /** Área aproximada: decide a qué zoom se muestra el número. */
  area: number;
}

export interface CatalogManifest {
  schemaVersion: number;
  categories: Category[];
  artworks: ArtworkSummary[];
}
```

### 4.2 Colores

```ts
// domain/models/palette.model.ts
export type HexColor = `#${string}`;

export interface PaletteEntry {
  index: number;      // 1..N, número visible al usuario
  color: HexColor;
  nameKey?: string;
}

/** Paletas libres para el modo libre (desbloqueables). */
export interface FreePalette {
  id: string;
  nameKey: string;
  colors: HexColor[];
  unlock: UnlockRequirement;
}
```

### 4.3 Sesión de coloreado y motor

```ts
// domain/models/coloring-session.model.ts
export type ColoringMode = 'by-number' | 'free';

/** Relleno de una región. En by-number se guarda el índice; en free, el color. */
export type FillValue =
  | { kind: 'index'; index: number }
  | { kind: 'color'; color: HexColor };

/** Estado inmutable de los rellenos. */
export type FillState = ReadonlyMap<RegionId, FillValue>;

export interface ColoringSession {
  artworkId: ArtworkId;
  artworkVersion: number;
  mode: ColoringMode;
  fills: FillState;
  status: 'in-progress' | 'completed';
  startedAt: number;     // epoch ms
  updatedAt: number;
  completedAt?: number;
  elapsedMs: number;     // tiempo activo de coloreado
  hintsUsed: number;
}

export interface FillDiff {
  regionId: RegionId;
  before: FillValue | null;
  after: FillValue | null;
}

export type FillRejection = 'wrong-color' | 'already-filled' | 'unknown-region';

export type FillResult =
  | { ok: true; state: FillState; diffs: FillDiff[]; completed: boolean }
  | { ok: false; reason: FillRejection };
```

```ts
// domain/coloring-engine/coloring-engine.ts (contrato)
export interface ColoringEngine {
  fill(state: FillState, regionId: RegionId, value: FillValue): FillResult;
  isComplete(state: FillState): boolean;
  regionsForColor(index: number): readonly RegionId[];
  remainingForColor(state: FillState, index: number): number;
  progress(state: FillState): number; // 0..1
}
```

### 4.4 Historial (undo/redo)

```ts
// domain/history/command.ts
export interface Command {
  readonly label: string;
  execute(state: FillState): { state: FillState; diffs: FillDiff[] };
  undo(state: FillState): { state: FillState; diffs: FillDiff[] };
}

export interface CommandHistory {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  push(cmd: Command): void;   // vacía la pila de redo
  undo(): Command | undefined;
  redo(): Command | undefined;
  clear(): void;
}
```

El historial **no se persiste** en la primera versión: al reabrir una obra se empieza con un historial vacío. Esto evita inflar la base de datos. Se podría persistir más adelante si se pide.

### 4.5 Progreso, niveles y recompensas

```ts
// domain/models/progress.model.ts
export interface PlayerProfile {
  xp: number;
  level: number;
  totalCompleted: number;
  currentStreakDays: number;
  bestStreakDays: number;
  lastPlayedDate: string;   // 'YYYY-MM-DD' local
}

export interface XpEvent {
  type: 'region-filled' | 'artwork-completed' | 'daily-streak' | 'achievement';
  amount: number;
  at: number;
}

// domain/models/reward.model.ts
export type UnlockRequirement =
  | { type: 'free' }
  | { type: 'level'; level: number }
  | { type: 'achievement'; achievementId: string }
  | { type: 'completed-in-category'; categoryId: CategoryId; count: number };

export interface AchievementDefinition {
  id: string;
  titleKey: string;
  descriptionKey: string;
  icon: string;
  condition: AchievementCondition;
  reward?: RewardGrant;
}

export type AchievementCondition =
  | { type: 'complete-count'; count: number }
  | { type: 'complete-category'; categoryId: CategoryId; count: number }
  | { type: 'streak'; days: number }
  | { type: 'no-hints-completion' };

export type RewardGrant =
  | { type: 'xp'; amount: number }
  | { type: 'palette'; paletteId: string }
  | { type: 'artwork'; artworkId: ArtworkId }
  | { type: 'hints'; amount: number };

export interface UnlockedAchievement {
  achievementId: string;
  unlockedAt: number;
}
```

### 4.6 Galería y puertos

```ts
export interface GalleryItem {
  artworkId: ArtworkId;
  completedAt: number;
  imagePath: string;   // ruta Filesystem del PNG
  width: number;
  height: number;
}

// domain/ports/*.ts
export interface ArtworkCatalogPort {
  getManifest(): Promise<CatalogManifest>;
  getDefinition(id: ArtworkId): Promise<ArtworkDefinition>;
  getSvgMarkup(id: ArtworkId): Promise<string>;
}

export interface SessionRepository {
  get(id: ArtworkId): Promise<ColoringSession | null>;
  save(session: ColoringSession): Promise<void>;
  listSummaries(): Promise<Array<Pick<ColoringSession,
    'artworkId' | 'status' | 'updatedAt'> & { progress: number }>>;
  delete(id: ArtworkId): Promise<void>;
}

export interface ProgressRepository {
  getProfile(): Promise<PlayerProfile>;
  saveProfile(p: PlayerProfile): Promise<void>;
  getUnlockedAchievements(): Promise<UnlockedAchievement[]>;
  unlockAchievement(a: UnlockedAchievement): Promise<void>;
}

export interface GalleryRepository {
  list(): Promise<GalleryItem[]>;
  upsert(item: GalleryItem): Promise<void>;
  remove(id: ArtworkId): Promise<void>;
}

export interface SettingsRepository {
  get<K extends keyof AppSettings>(key: K): Promise<AppSettings[K]>;
  set<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void>;
}

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  showNumbers: boolean;
  highlightActiveColor: boolean;
  theme: 'system' | 'light' | 'dark';
  locale: string;
}
```

---

## 5. Flujo de funcionamiento

### 5.1 Arranque

```
App start
 └─ AppInitializer
     ├─ SqliteDatabase.open() → runMigrations()
     ├─ SettingsRepository.loadAll()
     ├─ ArtworkCatalogPort.getManifest()  (catalog.json, ~KB)
     └─ ProgressService.hydrate()  (perfil + logros)
 └─ SplashScreen.hide() → Home
```

### 5.2 Catálogo → Editor

```
CategoriesPage ─► CategoryDetailPage
   CatalogService combina:
     manifest.artworks  +  SessionRepository.listSummaries()  +  RewardService.isUnlocked()
   → ArtworkCard (miniatura, % progreso, candado)
Tap en tarjeta → router.navigate(['/editor', artworkId])
```

### 5.3 Sesión de coloreado

```
EditorPage (ruta /editor/:id)
 1. EditorStore.load(id)
      ├─ catalog.getDefinition(id)            (meta.json)
      ├─ catalog.getSvgMarkup(id)             (art.svg, cacheado)
      ├─ sessionRepo.get(id) ?? newSession
      └─ engine = new ColoringEngine(definition, mode)
 2. ColoringCanvas monta el SVG UNA vez (innerHTML saneado → nodo raíz)
      └─ SvgRenderer.applyAll(fills)          (estado inicial)
 3. Bucle de interacción:
      pointerdown/move/up ─► ViewportController (pan/pinch → transform CSS)
                           └► TapDetector ─ tap ─► event.target.closest('[data-region]')
                                                 └► EditorStore.tapRegion(regionId)
      EditorStore.tapRegion:
        result = engine.fill(state, regionId, activeValue)
        ├─ !ok  → feedback (vibración corta, destello en la paleta)
        └─ ok   → history.push(FillCommand)
                  state.set(result.state)
                  renderer.apply(result.diffs)          (solo los paths cambiados)
                  autosave.markDirty()
                  if completed → finishArtwork()
 4. Undo/Redo: history.undo() → renderer.apply(diffs) → autosave.markDirty()
 5. Salida o pausa: autosave.flush()
```

### 5.4 Finalización

```
finishArtwork()
 ├─ session.status = 'completed'; sessionRepo.save()
 ├─ ArtworkExportService.renderPng(svg, fills) → FileStorage.write()
 ├─ galleryRepo.upsert(item)
 ├─ ProgressService.onArtworkCompleted(session) → XP, nivel, racha
 │     └─ RewardService.evaluate() → nuevos logros y desbloqueos
 └─ CompletionModal (animación + recompensas obtenidas)
```

### 5.5 Guardado automático

- `markDirty()` programa un guardado con **debounce de 1,5 s** y un **máximo de 10 s** entre guardados durante el coloreado continuo.
- `flush()` inmediato en: salir del editor (`ionViewWillLeave`), `App` en pausa o segundo plano, y al completar la obra.
- Las escrituras pasan por la cola serializada de `SqliteDatabase`, así que nunca hay dos `save` concurrentes.
- Se guarda la **sesión completa** de una obra en una sola fila (UPSERT). La operación es atómica y no deja estados intermedios corruptos.

---

## 6. Estrategia para gestionar los archivos SVG

### 6.1 Formato canónico de una ilustración

Cada `art.svg` normalizado debe cumplir lo siguiente:

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <g id="regions">
    <path id="r-0001" data-region="r-0001" d="..." />
    <path id="r-0002" data-region="r-0002" d="..." />
    ...
  </g>
  <g id="lines" pointer-events="none">
    <!-- trazos negros del contorno, encima de las regiones -->
  </g>
</svg>
```

- **Regiones:** un `<path>` cerrado por región, sin `fill` en línea (lo pone el renderer). Cada uno lleva `data-region` con un ID estable.
- **Capa de líneas separada** y encima, con `pointer-events="none"` para que el tap atraviese hasta la región.
- **Sin** `<script>`, `<foreignObject>`, `<image>` externos, filtros pesados (`feGaussianBlur`), máscaras complejas ni texto (los números los genera la app).
- Las coordenadas están en `viewBox` fijo, sin `transform` anidados (se aplanan en el pipeline).

### 6.2 Pipeline de contenido (`tools/artwork-pipeline`)

Se ejecuta en desarrollo o CI, no en el dispositivo:

1. **Entrada:** SVG del ilustrador (Illustrator, Inkscape o Affinity) con capas nombradas `regions` y `lines`, y el color objetivo como `fill` en cada región.
2. **SVGO** con una configuración controlada: aplanar transformaciones, reducir la precisión a 1–2 decimales y conservar `id` y `data-*`.
3. **Asignar IDs** estables (`r-0001`, …) y extraer el `fill` original. Los colores se agrupan (con distancia ΔE para fusionar colores casi idénticos) para construir la **paleta numerada**.
4. **Calcular etiquetas:** para cada región se obtiene el *pole of inaccessibility* (`polylabel`) sobre el polígono aproximado (`svg-path-properties` o *flatten* de curvas), junto con su área y el tamaño de fuente.
5. **Eliminar los `fill`** del SVG de salida (queda en blanco) y escribir `meta.json`.
6. **Generar la miniatura** `thumb.webp` (`sharp` o `resvg-js`).
7. **Validar:** IDs únicos, ninguna región sin color, número de regiones ≤ límite por dificultad, tamaño del archivo dentro del presupuesto.
8. **Regenerar `catalog.json`.**

**Presupuestos orientativos:** las obras fáciles tienen ≤ 150 regiones, las expertas ≤ 1500, y cada SVG pesa ≤ 400 KB sin comprimir. Por encima de esos valores hay que medir en dispositivos de gama baja.

### 6.3 Renderizado en el dispositivo

- **SVG inline en el DOM** (no `<img>` ni `<object>`): se necesita acceso por nodo para el `fill` y el hit-testing nativo. El navegador resuelve qué región se tocó con `event.target`, sin geometría propia.
- **Montaje único:** el markup se inserta una vez tras **sanearlo** (DOMParser y eliminación de cualquier elemento o atributo fuera de una lista blanca). Esto protege también ante futuros packs descargados.
- **Mapa `RegionId → SVGPathElement`** construido al montar. Los diffs se aplican en O(1) con `el.setAttribute('fill', …)`, agrupados en un `requestAnimationFrame`.
- **Delegación de eventos:** un único listener de puntero en el contenedor, nunca uno por `<path>`.
- **Pan y zoom** con `transform: matrix(...)` sobre un `<div>` contenedor (o `<g>`) usando `will-change: transform`. Durante el gesto **no** se re-rasterizan los números. Al terminar se actualiza la visibilidad de etiquetas según la escala.
- **Números:** capa `<g id="labels">` generada desde `meta.json`. Solo se muestran las etiquetas cuyo `area × scale²` supera un umbral, lo que mantiene bajo el número de nodos de texto visibles.
- **Resaltado del color activo:** las regiones del color seleccionado aún sin rellenar se marcan con un patrón o un tono gris. Se hace cambiando una clase CSS en el grupo, no tocando cada nodo.
- **Exportación a PNG:** se serializa el SVG con los fills, se carga en `Image` y se dibuja en un `<canvas>` (o `OffscreenCanvas`) a resolución fija (p. ej. 2048 px). El resultado (`toBlob`) se guarda con Filesystem.

### 6.4 Distribución

- **Fase inicial:** todas las obras empaquetadas en `src/assets/artworks` (offline garantizado).
- **Futuro (packs descargables):** el mismo formato, descargado a `Directory.Data/artworks/<id>/` y registrado en una tabla `installed_packs`. `ArtworkCatalogPort` combina ambas fuentes de forma transparente. Este es el motivo de que el catálogo esté detrás de un puerto.
- **Versionado:** si una obra cambia de `version` y las regiones cambiaron, se migran los rellenos por `RegionId` coincidente y se descartan los IDs inexistentes.

---

## 7. Estrategia de persistencia

### 7.1 Tecnología por tipo de dato

| Dato | Almacén | Motivo |
|---|---|---|
| Sesiones, progreso, logros, galería (metadatos) | **SQLite** (`@capacitor-community/sqlite`) | Volumen creciente, consultas (listar en curso, filtrar), transacciones y durabilidad nativa. |
| PNG de obras terminadas | **Filesystem** (`@capacitor/filesystem`, `Directory.Data`) | Los binarios no deben ir dentro de SQLite. |
| Ajustes simples | **Preferences** (`@capacitor/preferences`) | Clave-valor ligero, lectura rápida en el arranque. |
| Desarrollo en navegador | `jeep-sqlite` (SQLite WASM + IndexedDB) | Permite `ionic serve` con el mismo código de repositorio. |

> Se descarta `localStorage` y `@ionic/storage` como almacén principal. En iOS, WebKit puede purgar los datos web bajo presión de almacenamiento, y no ofrecen transacciones.

### 7.2 Esquema inicial (migración 001)

```sql
CREATE TABLE schema_version (version INTEGER NOT NULL);

CREATE TABLE coloring_session (
  artwork_id       TEXT PRIMARY KEY,
  artwork_version  INTEGER NOT NULL,
  mode             TEXT NOT NULL CHECK (mode IN ('by-number','free')),
  status           TEXT NOT NULL CHECK (status IN ('in-progress','completed')),
  fills_json       TEXT NOT NULL,        -- {"r-0001":3,"r-0002":"#ff0000",...} compacto
  progress         REAL NOT NULL,        -- 0..1, desnormalizado para listar rápido
  elapsed_ms       INTEGER NOT NULL DEFAULT 0,
  hints_used       INTEGER NOT NULL DEFAULT 0,
  started_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL,
  completed_at     INTEGER
);
CREATE INDEX idx_session_status ON coloring_session(status, updated_at DESC);

CREATE TABLE player_profile (
  id                  INTEGER PRIMARY KEY CHECK (id = 1),
  xp                  INTEGER NOT NULL DEFAULT 0,
  level               INTEGER NOT NULL DEFAULT 1,
  total_completed     INTEGER NOT NULL DEFAULT 0,
  current_streak      INTEGER NOT NULL DEFAULT 0,
  best_streak         INTEGER NOT NULL DEFAULT 0,
  last_played_date    TEXT
);

CREATE TABLE achievement_unlocked (
  achievement_id  TEXT PRIMARY KEY,
  unlocked_at     INTEGER NOT NULL
);

CREATE TABLE unlocked_item (
  item_type   TEXT NOT NULL,      -- 'palette' | 'artwork'
  item_id     TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (item_type, item_id)
);

CREATE TABLE gallery_item (
  artwork_id    TEXT PRIMARY KEY REFERENCES coloring_session(artwork_id) ON DELETE CASCADE,
  image_path    TEXT NOT NULL,
  width         INTEGER NOT NULL,
  height        INTEGER NOT NULL,
  completed_at  INTEGER NOT NULL
);

CREATE TABLE xp_log (            -- auditoría y posible sincronización futura
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  type    TEXT NOT NULL,
  amount  INTEGER NOT NULL,
  at      INTEGER NOT NULL
);
```

### 7.3 Decisiones clave

- **Rellenos como JSON en una fila** en lugar de una tabla `fill(region_id, …)`. Una obra de 1500 regiones serían 1500 filas por guardado. Con JSON, cada guardado es un único UPSERT de pocos KB, atómico y rápido. No se necesitan consultas por región.
- **Migraciones versionadas en código** (`migrations/NNN-*.ts`), aplicadas dentro de una transacción al arrancar. Nunca se edita una migración ya publicada.
- **Cola de escritura serializada** en `SqliteDatabase` (una cadena de promesas) que evita errores `database is locked`.
- **WAL y `PRAGMA foreign_keys=ON`** al abrir la conexión.
- **Copias de seguridad:** el directorio de datos entra en el backup del sistema (iCloud o Android Auto Backup) por defecto. Se documenta en `capacitor.config` y en el manifiesto. A futuro, exportar e importar el progreso como JSON.

---

## 8. Dependencias necesarias

> Versiones orientativas: se fijarán con las últimas estables compatibles **en el momento de crear el proyecto** y se registrarán en `package.json` con `~` (solo parches). Antes de subir una versión mayor de Capacitor se comprobará la compatibilidad del plugin SQLite, que suele publicarse con algo de retraso.

### Base

| Paquete | Uso |
|---|---|
| `@angular/*` (≥ 20, standalone, signals, zoneless) | Framework. |
| `@ionic/angular` (8.x) | Componentes UI y navegación móvil. |
| `ionicons` | Iconografía. |
| `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/ios` (≥ 7) | Runtime nativo. |
| `typescript` (la versión que exija Angular) | — |

### Plugins Capacitor

| Paquete | Uso |
|---|---|
| `@capacitor-community/sqlite` | Persistencia principal. |
| `jeep-sqlite` (solo web/dev) | SQLite en el navegador. |
| `@capacitor/preferences` | Ajustes. |
| `@capacitor/filesystem` | PNG de la galería y packs futuros. |
| `@capacitor/app` | Ciclo de vida (pausa → guardado). |
| `@capacitor/haptics` | Feedback táctil. |
| `@capacitor/share` | Compartir obra terminada. |
| `@capacitor/splash-screen`, `@capacitor/status-bar` | Pulido nativo. |
| `@capacitor/screen-orientation` (opcional) | Bloquear la orientación en el editor si se decide. |

### Utilidades de app (mínimas)

| Paquete | Uso | Alternativa |
|---|---|---|
| — (implementación propia) | Pan y pinch-zoom con Pointer Events | `@panzoom/panzoom` si la propia no alcanza la calidad deseada. Se prefiere la propia por el control fino de tap frente a arrastre y de límites. |
| `@ngx-translate/core` o i18n nativo de Angular | Textos multilenguaje | — |

### Herramientas de desarrollo y pipeline

| Paquete | Uso |
|---|---|
| `svgo` | Optimización y normalización de SVG. |
| `polylabel` | Posición de los números. |
| `svg-path-properties` / `svgpath` | Aplanar curvas y transformaciones, calcular áreas. |
| `sharp` o `@resvg/resvg-js` | Miniaturas. |
| `culori` | Agrupación de colores por ΔE. |
| `tsx` | Ejecutar scripts TS del pipeline. |
| `eslint` + `angular-eslint` + `eslint-plugin-boundaries` | Reglas de capas. |
| `jest` o `vitest` | Tests del dominio (TS puro, rápidos). |
| `@playwright/test` (opcional) | E2E sobre `ionic serve`. |

**Global:** actualizar la CLI con `npm i -g @ionic/cli` (de 5.4.16 a 7.x).

---

## 9. Riesgos técnicos

| # | Riesgo | Impacto | Mitigación |
|---|---|---|---|
| R1 | **Rendimiento del SVG con muchas regiones** en Android de gama baja (WebView): jank al hacer zoom y memoria alta. | Alto | Presupuesto de regiones y KB por obra; transform CSS en el contenedor con `will-change`; ningún binding Angular por región; etiquetas virtualizadas por zoom; benchmark temprano (Fase 2) en un dispositivo real de gama baja. Plan B: rasterizar las líneas a una imagen y dejar el SVG solo para las regiones, o ir a Canvas con hit-testing por *ID map* (offscreen canvas con un color por región). La interfaz `SvgRenderer` permite este cambio sin tocar el store. |
| R2 | **Conflicto entre tap y gesto:** rellenos accidentales al hacer pan o pinch. | Alto (UX) | `TapDetector` con umbrales de distancia y tiempo; se cancela el tap si aparece un segundo puntero; `touch-action: none` en el canvas. |
| R3 | **Regiones diminutas** imposibles de tocar. | Medio | Validación de área mínima en el pipeline; zoom automático sugerido; pista que centra la región pendiente; opcionalmente, al tocar cerca se elige la región del color activo más próxima. |
| R4 | **Pérdida de progreso** si el sistema mata la app. | Alto | Guardado con debounce y flush en `pause`; UPSERT atómico; WAL. |
| R5 | **Compatibilidad del plugin SQLite** con la versión mayor de Capacitor y la configuración web (`jeep-sqlite` y la copia de `sql-wasm.wasm`). | Medio | Fijar versiones; puerto `SessionRepository` con una implementación alternativa sobre IndexedDB si hiciera falta; documentar el setup web. |
| R6 | **Calidad heterogénea de los SVG** de los ilustradores: huecos entre regiones, transforms anidados, regiones abiertas. | Alto (contenido) | Pipeline con validación estricta y guía para ilustradores; el *stroke* de la capa de líneas cubre los huecos de antialiasing. |
| R7 | **Exportación a PNG** lenta o con memoria alta en obras grandes. | Medio | Resolución acotada; ejecutar tras cerrar el modal o en idle; `OffscreenCanvas` donde exista. |
| R8 | **Seguridad** del SVG con `innerHTML` (packs futuros). | Medio | Saneado por lista blanca antes de insertar; CSP; los packs remotos se firman o se verifican por hash. |
| R9 | **Crecimiento del alcance** (gamificación, tienda, sincronización en la nube). | Medio | Puertos y `xp_log` preparados, pero solo se implementa lo de la fase en curso. |
| R10 | **Diferencias entre WebViews** (WKWebView frente a Chrome WebView): eventos de puntero y rendimiento de `setAttribute` en SVG. | Medio | Probar en ambos desde la Fase 2; usar solo Pointer Events. |

---

## 10. Plan de implementación por fases

Cada fase termina con algo ejecutable en un dispositivo real.

### Fase 1 — Arquitectura *(este documento)*
- Análisis, arquitectura, modelos y riesgos.

### Fase 2 — Esqueleto y prueba de concepto del motor *(valida R1 y R2)*
- Actualizar la Ionic CLI; `ionic start` (Angular standalone, Capacitor); añadir Android e iOS.
- Estructura de carpetas y reglas ESLint de capas.
- `domain/coloring-engine` y `domain/history` con tests unitarios.
- Editor mínimo: cargar **un** SVG fijo, tap → relleno, paleta simple, undo y redo.
- `ViewportController` con pan y pinch y `TapDetector`.
- **Benchmark** en un Android de gama baja con obras de 150, 600 y 1500 regiones. **Puerta de decisión:** se mantiene SVG inline o se activa el plan B del renderer.

### Fase 3 — Pipeline de contenido y catálogo
- `tools/artwork-pipeline` completo (SVGO, IDs, paleta, polylabel, miniaturas, validación).
- 10–15 obras de prueba en 3–4 categorías.
- `AssetArtworkCatalog`, `CatalogService`, páginas de Home, Categorías y Detalle de categoría.
- Modo por números completo: etiquetas por zoom, resaltado del color activo y progreso por color en la paleta.

### Fase 4 — Persistencia y guardado automático
- `SqliteDatabase` con migraciones, cola de escritura y `jeep-sqlite` para web.
- Repositorios de sesión y ajustes; `AutosaveService` con flush en el ciclo de vida.
- El catálogo muestra el % de avance; se reanudan las obras en curso.
- Tests de integración de los repositorios (implementación en memoria frente a SQLite).

### Fase 5 — Finalización y galería
- Detección de obra completada, `CompletionModal` y animación.
- `ArtworkExportService` (SVG → PNG), `FileStorage` y `GalleryRepository`.
- Página de galería, visor, compartir y reiniciar obra.

### Fase 6 — Progreso, niveles y recompensas
- `ProgressService` (XP, niveles, rachas diarias) y `RewardService` (logros, desbloqueos).
- Contenido bloqueado en el catálogo; pantalla de logros.
- Modo libre con paletas desbloqueables.

### Fase 7 — Pulido y preparación de lanzamiento
- Sonido y vibración, ajustes, tema oscuro e i18n (es/en).
- Pistas (centrar la siguiente región pendiente).
- Accesibilidad: tamaños táctiles, contraste de números y paletas aptas para daltonismo.
- Iconos, splash y configuración de builds de release (firmado, ProGuard o R8, versión).
- Pruebas en dispositivos reales, perfiles de memoria y revisión de los riesgos R1–R10.

### Futuro (fuera del alcance actual)
- Packs descargables (puerto del catálogo ya preparado).
- Sincronización en la nube y cuenta de usuario (`xp_log` y sesiones con `updated_at`).
- Obra diaria, eventos y monetización.

---

## Anexo A — Convenciones

- Componentes standalone con `ChangeDetectionStrategy.OnPush`, `input()`/`output()` y signals.
- Páginas delgadas: solo componen componentes y delegan en stores o servicios.
- Nombres de archivo en kebab-case; un modelo por archivo en `domain/models`.
- Toda dependencia de Capacitor se envuelve en un servicio de `core/` o `data/` (nunca se importa en componentes), lo que facilita los mocks y la ejecución en web.
- Tests: el dominio cubierto al 90 % o más; los repositorios con tests de integración; el editor con pruebas manuales guiadas y E2E de humo.

---

## Anexo B — Estado tras la Fase 2 (motor de coloreado)

### Versiones fijadas al crear el proyecto

| Paquete | Versión | Nota |
|---|---|---|
| Node.js (desarrollo) | 24.23.0 LTS | Angular 22 exige Node ≥ 22.22.3 o ≥ 24.15. |
| Angular | 22.3.0 | Standalone y zoneless (sin zone.js). |
| Ionic (`@ionic/angular`) | 9.0.x | En Ionic 9, `@ionic/angular` ya es la entrada standalone. |
| Capacitor | 9.1.0 | Proyecto Android generado en `android/`. |
| `@capacitor-community/sqlite` | ~8.1.1 | Declara `@capacitor/core >= 8`. |
| `sql.js` | **1.12.0 (exacta)** | Ver la decisión D1. |
| Vitest / jsdom | 5.x / 31.x | Pruebas unitarias (`npm run test:ci`). |
| `@playwright/test` | ~1.65.2 | E2E sobre el Chrome instalado (`npm run e2e`). |

### Decisiones tomadas durante la implementación

- **D1. sql.js fijado a 1.12.0.** `jeep-sqlite` 2.8.0 (SQLite web) incluye el código JS de sql.js ya compilado, de una versión que espera 34 imports en el `.wasm`. Con `^1.11.0`, npm resolvía sql.js 1.17.0, cuyo `.wasm` pide 40 imports, y SQLite abortaba en web. Se fija sql.js 1.12.0 como dependencia directa y se fuerza la misma versión en `jeep-sqlite` con `overrides` (`"$sql.js"`). `angular.json` copia `node_modules/sql.js/dist/sql-wasm.wasm` a `assets/`. **Al actualizar `jeep-sqlite`, hay que revisar esta versión.**
- **D2. Coloreado por números (corrección de la Fase 2).** Cada ilustración define su paleta numerada (`palette.colors[]` con `id`, `number`, `name`, `hex`). Cada región guarda explícitamente su `number` y su `colorId`, y nunca se infieren del color visual. El motor solo completa una región si el color seleccionado es el de su número. Un color incorrecto no la modifica ni cuenta para el progreso; la UI lo indica con un parpadeo, una vibración breve y el aviso «X necesita el N», con un botón para seleccionar ese número. El progreso se guarda como lista de regiones completadas más el número seleccionado. Se eliminaron los colores personalizados, porque la paleta es fija para cada ilustración.
- **D2b. Etiquetas numéricas.** Van en una capa `<g class="region-labels" pointer-events="none">` añadida al final del SVG, independiente de rellenos y contornos. La posición sale de `labelPosition` en los metadatos. Si falta o queda fuera de la parte visible de la región (comprobado con `isPointInFill` y las regiones superiores), se calcula el punto visible más alejado de los bordes. Al completar una región, su número se oculta.
- **D2c. Herramientas.** El borrador devuelve una región completada a pendiente (se puede deshacer). El resaltado marca en gris las regiones pendientes del número seleccionado y se puede desactivar. Al terminar un número se selecciona automáticamente el siguiente pendiente.
- **D3. Regiones con apilado.** La ilustración de prueba usa formas que se superponen (los ojos sobre la cabeza, por ejemplo), y el hit-testing nativo respeta el orden de apilado. El pipeline de la Fase 3 puede generar regiones sin solapamiento, pero el motor funciona con ambos casos.
- **D4. Historial no persistente.** Al reabrir una ilustración se recuperan las regiones completadas y el número seleccionado, pero el historial empieza vacío.
- **D6. Migración 2.** Sustituye las tablas del coloreado libre (`coloring_session`, `custom_color`) por `coloring_progress`. El progreso anterior no era compatible con la regla número-color y se descarta.
- **D5. Base de datos lazy.** SQLite se abre en el primer uso, con un límite de espera de 15 s. Si falla, la app arranca igual, el catálogo se muestra y el editor indica «Error al guardar».

### Mapa de responsabilidades implementado

| Responsabilidad pedida | Implementación |
|---|---|
| Gestión de ilustraciones | `core/artwork/artwork.service.ts` + `artwork-parser.ts` (validación y saneado) + `data/assets/asset-artwork-source.ts` |
| Selección de regiones | `features/editor/services/region-selection.service.ts` (hit-testing nativo sobre el SVG) |
| Gestión de colores | `features/editor/services/palette.service.ts` (paleta numerada de la ilustración y número seleccionado) |
| Historial | `domain/history/command-history.ts` + `features/editor/services/history.service.ts` |
| Persistencia | `core/persistence/coloring-persistence.service.ts` (guardado automático) + `data/sqlite/*` + `core/platform/app-lifecycle.service.ts` |
| Motor (reglas) | `domain/coloring-engine/coloring-engine.ts` (TS puro) |
| Orquestación | `features/editor/services/coloring-session.service.ts` |
| Lienzo | `features/editor/components/coloring-canvas/*` + `gestures/*` (TS puro) + `rendering/svg-renderer.ts` |

### Pruebas

Se reescribieron para el modo por números. **Tras la corrección todavía no se han ejecutado**: por indicación expresa, solo se comprobaron los tipos con `tsc --noEmit` y el linter.

- **Unitarias:**
  - Motor: regla número-color, rechazo de colores incorrectos, no volver a contar regiones, pendientes por número, progreso, borrar, restablecer y restaurar.
  - Parser: paleta numerada, números o colores duplicados, colores inexistentes, número que no coincide con su color, etiquetas fuera del viewBox.
  - Sesión: integración con la ilustración real.
  - Lienzo en DOM: capa de números, ocultación al completar, resaltado.
  - Gestos y guardado automático.
- **E2E:**
  - Correspondencia número-color de la paleta.
  - Número dentro de la parte visible de cada región (hit-test real).
  - Relleno solo con el número correcto.
  - Rechazo con indicación del número necesario.
  - Resaltado y contadores por número; progreso total.
  - Zoom, desplazamiento y tolerancia al temblor.
  - Deshacer, rehacer, borrador y restablecer.
  - Cambio de resolución.
  - Recuperación de colores, números, contadores y número seleccionado tras recargar.

---

## Anexo C — Estado tras la Fase 3 (interfaz y experiencia de usuario)

**Navegación.** `features/shell/tabs.page.ts` define la barra inferior con cuatro pestañas: Inicio (`/home`), Categorías (`/categories` y `/categories/:id`), Galería (`/gallery`) y Perfil (`/profile`). El editor (`/editor/:artworkId`) queda fuera de las pestañas y ocupa toda la pantalla.

**Datos reales, sin simulaciones.**

| Pieza | Capa | Función |
|---|---|---|
| `domain/library/library.ts` | Dominio | Estado de cada dibujo (nuevo, en curso o terminado), recientes, recomendados, galería, estadísticas y resumen por categoría. Funciones puras con pruebas. |
| `core/library/library.service.ts` | Aplicación | Une el catálogo (`ArtworkService`) con el progreso guardado (`ColoringPersistenceService`). Valida el progreso con `ColoringEngine`, así que solo cuentan las regiones que existen en la versión actual. |
| `domain/preferences` + `core/preferences` | Dominio / Aplicación | Preferencias: resaltado por defecto, vibración y tema. Se guardan en SQLite (tabla `app_setting`, migración v3). |
| `core/platform/theme.service.ts` | Plataforma | Aplica el tema sistema, claro u oscuro con la clase `.ion-palette-dark`. |

**Catálogo.** `catalog.json` (schemaVersion 2) declara las 7 categorías (Animales, Personajes, Naturaleza, Fantasía, Vehículos, Objetos y Paisajes). Cada ilustración indica su `category` y, si procede, `featured`. Una categoría sin ilustraciones se muestra como "Próximamente". El icono y el color de cada categoría son presentación y están en `shared/ui/category-visuals.ts`.

**Recomendaciones.** Se recomiendan los dibujos aún no abiertos. Primero van los de las categorías en las que el usuario más ha coloreado; a igualdad, los de menos regiones, que son más sencillos para empezar.

**Componentes reutilizables (`shared/ui`).** `artwork-card` (variantes tile, hero y row), `artwork-preview`, `progress-ring`, `section-header`, `empty-state` y `app-logo`. `artwork-preview` reutiliza `SvgRenderer` en modo `preview`: las miniaturas muestran el progreso real, con las regiones completadas coloreadas o la foto revelada. Ese modo no crea números, ni regiones enfocables, ni `data-region`, ni la clase `artwork-svg`, así que no interfiere con el lienzo del editor.

**Editor.** Tiene un panel inferior con el número seleccionado y sus regiones pendientes (`selected-color`), la paleta numerada y la barra de acciones: deshacer, rehacer, resaltar, borrar, restablecer y guardar. El botón Guardar fuerza la escritura y avisa del resultado. Los controles de zoom flotan sobre el lienzo (acercar, alejar y ajustar, con el nivel en %).

**Etiquetas durante el zoom.** Los números forman parte del propio SVG, así que nunca se desalinean de sus regiones. Al terminar cada gesto, `SvgRenderer.setLabelScale` limita su tamaño en pantalla a 30 px (`MAX_LABEL_SCREEN_PX`) reduciéndolos alrededor de su mismo anclaje. Durante el gesto escalan con el escenario y no hay trabajo por frame.

**Cambios compatibles con la Fase 2.** Los recortes de foto usan ids únicos (`photo-reveal-<id>-<n>`) porque ahora puede haber varias copias de una ilustración en el DOM. El motor, el historial, la persistencia del progreso y el pipeline de imágenes divididas en regiones (`tools/photo-artwork`) no cambian.

---

## Anexo D — Fase 5 (validación y compilación móvil)

El informe completo está en [INFORME_FASE5.md](INFORME_FASE5.md): pruebas ejecutadas y resultados, problemas corregidos e instrucciones de compilación de Android (APK y AAB). Cambios de arquitectura de esta fase:

- **Diario de progreso (`PROGRESS_JOURNAL`)**: cada cambio se anota de forma síncrona en `localStorage` antes del guardado asíncrono en SQLite, y se recupera al abrir si es más reciente. Cubre los cierres bruscos durante el debounce de 400 ms.
- Los controles de zoom están en la esquina superior derecha, porque en el lateral capturaban el segundo dedo del pellizco.
