import { CDPSession, Page, expect, test } from '@playwright/test';
import {
  ALL_REGIONS,
  ArtworkMeta,
  canvasCenter,
  drag,
  metaOf,
  openArtwork,
  openCat,
  paintRegion,
  pinch,
  selectNumber,
  stageTransform,
  tapRegion,
  waitEditorReady,
  waitSaved,
} from './helpers';

/**
 * Pruebas de la Fase 5: navegación, integridad número-color de todo el catálogo, etiquetas
 * con zoom/desplazamiento/resolución, guardado, cierre inesperado, sin conexión, galería,
 * perfil, preferencias y mediciones de rendimiento.
 */

const ARTWORK_IDS = ['cat-01', 'escudo-01', 'escudo-foto-01'] as const;
const region = (page: Page, id: string) => page.locator(`[data-region="${id}"]`);
const numberIn = (meta: ArtworkMeta, regionId: string) => meta.regions.find((r) => r.id === regionId)!.number;

async function paint(page: Page, meta: ArtworkMeta, regionId: string): Promise<void> {
  await selectNumber(page, numberIn(meta, regionId));
  await tapRegion(page, regionId);
  await expect(region(page, regionId)).toHaveAttribute('data-completed', 'true');
}

interface LabelReport {
  checked: number;
  /** Etiquetas cuyo punto de anclaje no cae sobre su región (o cuyo toque no llega a la región). */
  misaligned: string[];
  /** Etiquetas cuyo texto visible se separa de su anclaje más de media letra. */
  offAnchor: string[];
  minScreenPx: number;
  maxScreenPx: number;
}

/**
 * Para cada número pendiente y visible: su punto de anclaje en pantalla debe caer sobre su región
 * (hit-testing real, que además demuestra que el texto no intercepta toques) y el texto dibujado
 * debe estar centrado en ese punto. Devuelve también el tamaño en pantalla de los números.
 */
function labelReport(page: Page): Promise<LabelReport> {
  return page.evaluate(() => {
    const vp = document.querySelector('[data-testid="canvas-viewport"]')!.getBoundingClientRect();
    const report = { checked: 0, misaligned: [] as string[], offAnchor: [] as string[], minScreenPx: Infinity, maxScreenPx: 0 };
    document.querySelectorAll<SVGTextElement>('app-editor .region-label:not(.is-completed)').forEach((label) => {
      const id = label.getAttribute('data-label-for')!;
      const m = label.getScreenCTM()!;
      const anchor = new DOMPoint(Number(label.getAttribute('x')), Number(label.getAttribute('y'))).matrixTransform(m);
      const px = Number(label.getAttribute('font-size')) * m.a;
      if (anchor.x < vp.left + 2 || anchor.x > vp.right - 2 || anchor.y < vp.top + 2 || anchor.y > vp.bottom - 2) {
        return; // Fuera de la vista tras el zoom o el desplazamiento.
      }
      const hit = document.elementFromPoint(anchor.x, anchor.y);
      if (hit?.closest('app-zoom-controls, .feedback')) {
        return; // Tapado por un control flotante, no por la etiqueta.
      }
      report.checked++;
      report.minScreenPx = Math.min(report.minScreenPx, px);
      report.maxScreenPx = Math.max(report.maxScreenPx, px);
      const hitRegion = hit?.closest('[data-region]')?.getAttribute('data-region');
      if (hitRegion !== id) {
        report.misaligned.push(`${id}→${hitRegion ?? hit?.tagName ?? 'nada'}`);
      }
      const box = label.getBoundingClientRect();
      const dx = Math.abs(box.left + box.width / 2 - anchor.x);
      const dy = Math.abs(box.top + box.height / 2 - anchor.y);
      if (dx > px * 0.5 || dy > px * 0.5) {
        report.offAnchor.push(`${id} (${dx.toFixed(1)}, ${dy.toFixed(1)})px`);
      }
    });
    return report;
  });
}

/**
 * Pulsa "Acercar" hasta el máximo (×1,5 cada vez, tope ×8). Espera a cada escala antes de volver a
 * pulsar: leer si el botón está activo antes de que se repinte provocaría un clic sobre un botón
 * que se desactiva justo después.
 */
async function zoomToMax(page: Page): Promise<void> {
  let scale = (await stageTransform(page)).scale;
  while (scale < 8) {
    const next = Math.min(8, scale * 1.5);
    await page.getByTestId('zoom-in').click();
    await expect.poll(async () => (await stageTransform(page)).scale).toBeCloseTo(next, 5);
    scale = next;
  }
  await expect(page.getByTestId('zoom-in')).toBeDisabled();
}

async function expectLabelsAligned(page: Page, stage: string): Promise<LabelReport> {
  let report!: LabelReport;
  await expect
    .poll(
      async () => {
        report = await labelReport(page);
        return { misaligned: report.misaligned, offAnchor: report.offAnchor, someChecked: report.checked > 0 };
      },
      { message: `Etiquetas alineadas (${stage})` },
    )
    .toEqual({ misaligned: [], offAnchor: [], someChecked: true });
  return report;
}

test.describe('Navegación', () => {
  test('las pestañas llevan a Inicio, Categorías, Galería y Perfil, y el editor vuelve a donde se abrió', async ({ page }) => {
    await page.goto('/home');
    await expect(page.getByTestId('home-featured')).toBeVisible();
    await expect(page.getByTestId('home-recommended').getByTestId('artwork-cat-01')).toBeVisible();

    await page.getByTestId('tab-categories').click();
    await expect(page).toHaveURL(/\/categories$/);
    await expect(page.getByTestId('categories').locator('a')).toHaveCount(7);
    await expect(page.getByTestId('category-paisajes')).toContainText('Próximamente');

    await page.getByTestId('category-animales').click();
    await expect(page).toHaveURL(/\/categories\/animales$/);
    await page.getByTestId('category-artworks-animales').getByTestId('artwork-cat-01').click();
    await waitEditorReady(page);
    await page.locator('app-editor ion-back-button').click();
    await expect(page).toHaveURL(/\/categories\/animales$/);
    await expect(page.getByTestId('category-artworks-animales')).toBeVisible();

    await page.getByTestId('tab-gallery').click();
    await expect(page).toHaveURL(/\/gallery$/);
    await expect(page.getByTestId('gallery-segment')).toBeVisible();

    await page.getByTestId('tab-profile').click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByTestId('profile-overview')).toBeVisible();

    await page.getByTestId('tab-home').click();
    await expect(page).toHaveURL(/\/home$/);
  });

  test('una categoría sin dibujos muestra "Próximamente" y una ruta desconocida vuelve a Inicio', async ({ page }) => {
    await page.goto('/categories/fantasia');
    await expect(page.getByText('Todavía no hay dibujos en esta categoría')).toBeVisible();
    await page.goto('/no-existe');
    await expect(page).toHaveURL(/\/home$/);
  });

  test('al abrir el editor por enlace directo, "Volver" lleva a Inicio', async ({ page }) => {
    await openArtwork(page, 'escudo-01');
    await page.locator('app-editor ion-back-button').click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByTestId('home-featured')).toBeVisible();
  });
});

test.describe('Integridad número-color en todo el catálogo', () => {
  for (const id of ARTWORK_IDS) {
    test(`${id}: cada región muestra su número, la paleta coincide con los metadatos y el progreso parte de 0`, async ({ page }) => {
      const meta = await openArtwork(page, id);
      // Paleta: número y color de cada muestra = metadatos.
      const swatches = page.locator('[data-testid="palette"] [data-number]');
      await expect(swatches).toHaveCount(meta.palette.colors.length);
      for (const c of meta.palette.colors) {
        const regionsOfColor = meta.regions.filter((r) => r.colorId === c.id).length;
        const swatch = page.locator(`[data-testid="palette"] [data-number="${c.number}"]`);
        await expect(swatch).toHaveAttribute('data-color-id', c.id);
        await expect(swatch).toHaveAttribute('data-remaining', String(regionsOfColor));
        const bg = await swatch.locator('.chip').evaluate((el) => getComputedStyle(el).backgroundColor);
        const hex = c.hex.toLowerCase();
        const rgb = `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
        expect(bg, `color de la muestra ${c.number}`).toBe(rgb);
      }
      // Cada región: número visible = el de los metadatos, y número = número de su color.
      for (const r of meta.regions) {
        const color = meta.palette.colors.find((c) => c.id === r.colorId)!;
        expect(r.number, `región ${r.id}`).toBe(color.number);
        const label = page.locator(`[data-label-for="${r.id}"]`);
        await expect(label).toHaveText(String(r.number));
        await expect(label).not.toHaveClass(/is-completed/);
      }
      await expect(page.getByTestId('progress')).toHaveText(`0/${meta.regions.length} · 0%`);
      // Ninguna etiqueta tapa su región: se comprueba con hit-testing real.
      await expectLabelsAligned(page, `${id} al abrir`);
    });
  }

  test('foto (escudo-foto-01): acierto revela la foto en la región; fallo no cambia nada', async ({ page }) => {
    const meta = await openArtwork(page, 'escudo-foto-01');
    const target = meta.regions[0];
    const wrong = meta.palette.colors.find((c) => c.number !== target.number)!;

    await selectNumber(page, wrong.number);
    await tapRegion(page, target.id);
    await expect(page.getByTestId('hint')).toHaveAttribute('data-required-number', String(target.number));
    await expect(region(page, target.id)).toHaveAttribute('data-completed', 'false');
    await expect(page.locator('app-editor clipPath > *')).toHaveCount(0);
    await expect(page.getByTestId('progress')).toHaveText(`0/${meta.regions.length} · 0%`);

    await paint(page, meta, target.id);
    await expect(page.locator('app-editor clipPath > *')).toHaveCount(1);
    await expect(page.locator(`[data-label-for="${target.id}"]`)).toBeHidden();
    const remaining = meta.regions.filter((r) => r.colorId === target.colorId).length - 1;
    await expect(page.locator(`[data-testid="palette"] [data-number="${target.number}"]`)).toHaveAttribute(
      'data-remaining',
      String(remaining),
    );
    await expect(page.getByTestId('selected-color')).toHaveAttribute('data-remaining', String(remaining));
  });
});

test.describe('Zoom y etiquetas numéricas', () => {
  test('botones de zoom: acercar, alejar, límites y ajustar', async ({ page }) => {
    await openCat(page);
    await expect(page.getByTestId('zoom-out')).toBeDisabled();
    await page.getByTestId('zoom-in').click();
    await expect.poll(async () => (await stageTransform(page)).scale).toBeCloseTo(1.5, 5);
    await expect(page.getByTestId('zoom-level')).toHaveText('150%');
    await zoomToMax(page);
    await expect.poll(async () => (await stageTransform(page)).scale).toBe(8);
    await expect(page.getByTestId('zoom-in')).toBeDisabled();
    await page.getByTestId('zoom-out').click();
    await expect.poll(async () => (await stageTransform(page)).scale).toBeCloseTo(8 / 1.5, 5);
    await page.getByTestId('fit').click();
    await expect.poll(async () => (await stageTransform(page)).scale).toBe(1);
    await expect(page.getByTestId('zoom-level')).toHaveText('100%');
  });

  test('las etiquetas siguen alineadas, legibles y sin bloquear toques con zoom, desplazamiento y cambio de resolución', async ({ page }) => {
    await openCat(page);
    const atFit = await expectLabelsAligned(page, 'ajustada');

    // Zoom con botones hasta el máximo: los números no crecen por encima de 30 px.
    await zoomToMax(page);
    const atMax = await expectLabelsAligned(page, 'zoom máximo');
    expect(atMax.maxScreenPx).toBeLessThanOrEqual(30.5);

    // Desplazamiento con un dedo.
    const c = await canvasCenter(page);
    await drag(page, c, { x: c.x - 120, y: c.y - 160 });
    await expectLabelsAligned(page, 'tras desplazar');

    // Pellizco para alejar y otro para acercar.
    await pinch(page, await canvasCenter(page), 300, 120);
    await expectLabelsAligned(page, 'tras pellizco');

    // Cambio de resolución (tableta horizontal) y rotación a vertical estrecha.
    await page.setViewportSize({ width: 1180, height: 820 });
    await expectLabelsAligned(page, 'tableta horizontal');
    await page.setViewportSize({ width: 360, height: 740 });
    const small = await expectLabelsAligned(page, 'móvil pequeño');

    // Tocar justo sobre un número colorea su región: la etiqueta no bloquea el toque.
    await page.getByTestId('fit').click();
    const tail = await page.locator('[data-label-for="tail"]').evaluate((label) => {
      const m = (label as SVGTextElement).getScreenCTM()!;
      return new DOMPoint(Number(label.getAttribute('x')), Number(label.getAttribute('y'))).matrixTransform(m);
    });
    await selectNumber(page, 4);
    await page.touchscreen.tap(tail.x, tail.y);
    await expect(region(page, 'tail')).toHaveAttribute('data-completed', 'true');

    console.log(
      `[etiquetas] ajustada: ${atFit.checked} visibles, ${atFit.minScreenPx.toFixed(1)}–${atFit.maxScreenPx.toFixed(1)} px · ` +
        `zoom máx.: ${atMax.minScreenPx.toFixed(1)}–${atMax.maxScreenPx.toFixed(1)} px · ` +
        `360×740: ${small.minScreenPx.toFixed(1)}–${small.maxScreenPx.toFixed(1)} px`,
    );
  });
});

test.describe('Guardado y recuperación', () => {
  test('el botón Guardar confirma y conserva regiones, paleta, número seleccionado y progreso por número', async ({ page }) => {
    const meta = await openArtwork(page, 'escudo-01');
    const painted = meta.regions.slice(0, 4);
    for (const r of painted) {
      await paint(page, meta, r.id);
    }
    // Último número de la paleta que aún tiene regiones pendientes. (Si estuviera terminado, al reabrir
    // se seleccionaría a propósito el siguiente pendiente: regla de la Fase 2.)
    const pendingColor = [...meta.palette.colors]
      .reverse()
      .find((c) => meta.regions.some((r) => r.colorId === c.id && !painted.includes(r)))!;
    await selectNumber(page, pendingColor.number);
    await page.getByTestId('save').click();
    await expect(page.getByText('Progreso guardado')).toBeVisible();
    await waitSaved(page);

    const snapshot = () =>
      page.evaluate(() => ({
        regions: Object.fromEntries(
          Array.from(document.querySelectorAll('[data-region]')).map((el) => [
            el.getAttribute('data-region'),
            `${el.getAttribute('data-completed')}|${el.getAttribute('fill')}`,
          ]),
        ),
        palette: Array.from(document.querySelectorAll('[data-testid="palette"] [data-number]')).map(
          (el) =>
            `${el.getAttribute('data-number')}|${el.getAttribute('data-color-id')}|${el.getAttribute('data-remaining')}|${el.getAttribute('aria-checked')}`,
        ),
        progress: document.querySelector('[data-testid="progress"]')?.textContent?.trim(),
        selected: document.querySelector('[data-testid="selected-color"]')?.getAttribute('data-remaining'),
      }));
    const before = await snapshot();
    expect(before.progress).toBe(`4/${meta.regions.length} · ${Math.round((4 / meta.regions.length) * 100)}%`);

    await page.reload();
    await waitEditorReady(page, meta.regions.length);
    await expect.poll(snapshot).toEqual(before);
  });

  test('cierre inesperado: recargar justo después de colorear, sin esperar el guardado automático', async ({ page }) => {
    await openCat(page);
    await paintRegion(page, 'head');
    await page.reload(); // Sin waitSaved: depende del guardado forzado al ocultarse la página.
    await waitEditorReady(page);
    await expect(region(page, 'head')).toHaveAttribute('data-completed', 'true');
  });

  test('cierre inesperado: cerrar la pestaña justo después de colorear', async ({ page, context }) => {
    await openCat(page);
    await paintRegion(page, 'body');
    await page.close();
    const again = await context.newPage();
    await again.goto('/editor/cat-01');
    await waitEditorReady(again);
    await expect(again.locator('[data-region="body"]')).toHaveAttribute('data-completed', 'true');
  });
});

test.describe('Galería, perfil y progreso', () => {
  test('galería y perfil reflejan el progreso real; al terminar un dibujo pasa a "Terminados"', async ({ page }) => {
    await openCat(page);
    await paintRegion(page, 'head');
    await paintRegion(page, 'body');
    await page.locator('app-editor ion-back-button').click();

    await page.getByTestId('tab-gallery').click();
    const pending = page.getByTestId('gallery-pending').getByTestId('artwork-cat-01');
    await expect(pending.getByTestId('artwork-progress')).toHaveText(/2\/23 regiones · 9%/);
    await expect(pending).toContainText('Editado Hoy');

    await page.getByTestId('tab-profile').click();
    await expect(page.getByTestId('stat-regions')).toContainText('2');
    await expect(page.getByTestId('stat-in-progress')).toContainText('1');

    // Termina el gato (23 regiones).
    await page.goto('/editor/cat-01');
    await waitEditorReady(page);
    for (const id of ALL_REGIONS.filter((r) => r !== 'head' && r !== 'body')) {
      await paintRegion(page, id);
    }
    await expect(page.getByTestId('completed')).toBeVisible();
    await waitSaved(page);

    await page.goto('/gallery');
    await page.getByTestId('gallery-tab-completed').click();
    await expect(page.getByTestId('gallery-completed').getByTestId('artwork-cat-01')).toContainText('23/23 regiones · 100%');

    const total = ARTWORK_IDS.reduce((sum, id) => sum + metaOf(id).regions.length, 0);
    await page.getByTestId('tab-profile').click();
    await expect(page.getByTestId('stat-completed')).toContainText('1');
    await expect(page.getByTestId('profile-overview')).toContainText(`23 de ${total} regiones`);
    await expect(page.getByTestId('overall-progress')).toContainText(`${Math.round((23 / total) * 100)}`);

    await page.getByTestId('tab-categories').click();
    await expect(page.getByTestId('category-animales')).toContainText('1/1');
  });
});

test.describe('Preferencias', () => {
  test('desactivar el resaltado y elegir tema oscuro se aplica y se conserva al reiniciar', async ({ page }) => {
    await page.goto('/profile');
    const highlight = page.getByTestId('pref-highlight');
    await expect(highlight).toHaveClass(/toggle-checked/);
    await highlight.click();
    await expect(highlight).not.toHaveClass(/toggle-checked/);
    await page.getByTestId('pref-theme').locator('ion-segment-button[value="dark"]').click();
    await expect(page.locator('html')).toHaveClass(/ion-palette-dark/);

    await page.reload();
    await expect(page.getByTestId('pref-highlight')).not.toHaveClass(/toggle-checked/);
    await expect(page.locator('html')).toHaveClass(/ion-palette-dark/);

    await page.goto('/editor/cat-01');
    await waitEditorReady(page);
    await expect(page.getByTestId('highlight')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('app-editor .region.is-highlighted')).toHaveCount(0);
  });
});

test.describe('Sin conexión', () => {
  test('con el catálogo ya cargado, sin red se abre otra ilustración, se colorea y se guarda', async ({ page, context }) => {
    await page.goto('/home');
    await expect(page.getByTestId('home-recommended').getByTestId('artwork-escudo-01')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await context.setOffline(true);
    try {
      await page.getByTestId('home-recommended').getByTestId('artwork-escudo-01').click();
      const meta = metaOf('escudo-01');
      await waitEditorReady(page, meta.regions.length);
      await paint(page, meta, meta.regions[0].id);
      await page.getByTestId('save').click();
      await expect(page.getByText('Progreso guardado')).toBeVisible();
      await page.locator('app-editor ion-back-button').click();
      await expect(page.getByTestId('home-recent').getByTestId('artwork-escudo-01').getByTestId('artwork-progress')).toHaveText(
        new RegExp(`1/${meta.regions.length}`),
      );
    } finally {
      await context.setOffline(false);
    }
  });
});

test.describe('Rendimiento (mediciones en Chrome con emulación móvil)', () => {
  async function heapMb(cdp: CDPSession): Promise<{ heap: number; nodes: number }> {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const get = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
    return { heap: get('JSHeapUsedSize') / 1024 / 1024, nodes: get('Nodes') };
  }

  test('apertura de cada ilustración, latencia del toque y memoria al entrar y salir del editor', async ({ page }) => {
    test.setTimeout(120_000);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');

    // Tiempo hasta que el editor está listo (regiones y números colocados), por ilustración.
    const openTimes: string[] = [];
    for (const id of ARTWORK_IDS) {
      const meta = metaOf(id);
      await page.goto('/home');
      await expect(page.getByTestId('home-featured')).toBeVisible();
      const card = page.getByTestId(`artwork-${id}`).first();
      await card.scrollIntoViewIfNeeded();
      const start = Date.now();
      await card.click();
      await expect(page.locator('app-editor .region-label')).toHaveCount(meta.regions.length);
      openTimes.push(`${id}: ${Date.now() - start} ms (${meta.regions.length} regiones)`);
    }

    // Latencia: desde que se levanta el dedo hasta que la región cambia en el DOM.
    await page.goto('/editor/cat-01');
    await waitEditorReady(page);
    await page.evaluate(() => {
      const w = window as unknown as { __lat: number[] };
      w.__lat = [];
      let up = 0;
      document.addEventListener('pointerup', () => (up = performance.now()), true);
      new MutationObserver((muts) => {
        for (const m of muts) {
          if ((m.target as Element).getAttribute('data-completed') === 'true' && up) {
            w.__lat.push(performance.now() - up);
            up = 0;
          }
        }
      }).observe(document.querySelector('app-editor .cc-stage')!, { subtree: true, attributes: true, attributeFilter: ['data-completed'] });
    });
    for (const id of ['head', 'body', 'tail', 'collar', 'sun', 'ground', 'nose', 'bell']) {
      await paintRegion(page, id);
    }
    const latencies = await page.evaluate(() => (window as unknown as { __lat: number[] }).__lat);
    expect(latencies.length).toBe(8);
    const sorted = [...latencies].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    expect(Math.max(...latencies)).toBeLessThan(50);

    // Memoria: entrar y salir del editor 6 veces no debe acumular memoria ni nodos.
    await page.goto('/home');
    await expect(page.getByTestId('home-featured')).toBeVisible();
    const rounds: { heap: number; nodes: number }[] = [];
    for (let i = 0; i < 6; i++) {
      await page.getByTestId('home-featured').getByTestId('artwork-escudo-foto-01').click();
      await waitEditorReady(page, metaOf('escudo-foto-01').regions.length);
      await page.locator('app-editor ion-back-button').click();
      await expect(page.locator('app-editor')).toHaveCount(0);
      rounds.push(await heapMb(cdp));
    }
    const growth = rounds[rounds.length - 1].heap - rounds[1].heap;
    expect(growth).toBeLessThan(3);
    expect(rounds[rounds.length - 1].nodes - rounds[1].nodes).toBeLessThan(500);

    console.log(`[rendimiento] apertura → ${openTimes.join(' · ')}`);
    console.log(
      `[rendimiento] toque→relleno: mediana ${median.toFixed(1)} ms, máx. ${Math.max(...latencies).toFixed(1)} ms (n=${latencies.length})`,
    );
    console.log(
      `[rendimiento] memoria tras cada salida del editor (MB / nodos): ${rounds.map((r) => `${r.heap.toFixed(1)}/${r.nodes}`).join(', ')}`,
    );
  });
});
