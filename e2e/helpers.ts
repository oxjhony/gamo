import { CDPSession, Page, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface MetaRegion {
  id: string;
  number: number;
  colorId: string;
}
interface MetaColor {
  id: string;
  number: number;
  hex: string;
}

/** Metadatos reales del gato: fuente de verdad de números y colores para las pruebas. */
export const CAT_META = JSON.parse(
  readFileSync(resolve(__dirname, '../src/assets/artworks/cat-01/meta.json'), 'utf-8'),
) as { palette: { colors: MetaColor[] }; regions: MetaRegion[] };

export const COLORS = CAT_META.palette.colors;
export const REGIONS = CAT_META.regions;
export const ALL_REGIONS = REGIONS.map((r) => r.id);

export const numberOf = (regionId: string): number => REGIONS.find((r) => r.id === regionId)!.number;
export const hexOfNumber = (n: number): string => COLORS.find((c) => c.number === n)!.hex;
export const regionsWithNumber = (n: number): string[] => REGIONS.filter((r) => r.number === n).map((r) => r.id);

export async function selectNumber(page: Page, n: number): Promise<void> {
  const swatch = page.locator(`[data-testid="palette"] [data-number="${n}"]`);
  await swatch.click();
  await expect(swatch).toHaveAttribute('aria-checked', 'true');
}

/** Pinta una región correctamente: selecciona su número y la toca. */
export async function paintRegion(page: Page, regionId: string): Promise<void> {
  await selectNumber(page, numberOf(regionId));
  await tapRegion(page, regionId);
  await expect(page.locator(`[data-region="${regionId}"]`)).toHaveAttribute('data-completed', 'true');
}

export async function openCat(page: Page): Promise<void> {
  await page.goto('/home');
  // El gato aparece en varias secciones de Inicio (destacadas, recomendados…): cualquiera abre el editor.
  await page.getByTestId('artwork-cat-01').first().click();
  await waitEditorReady(page);
}

export interface ArtworkMeta {
  id: string;
  palette: { colors: MetaColor[] };
  regions: (MetaRegion & { name: string })[];
}

/** Metadatos reales de cualquier ilustración del catálogo. */
export function metaOf(artworkId: string): ArtworkMeta {
  return JSON.parse(
    readFileSync(resolve(__dirname, `../src/assets/artworks/${artworkId}/meta.json`), 'utf-8'),
  ) as ArtworkMeta;
}

/** Abre una ilustración directamente por su ruta y espera a que el editor esté listo. */
export async function openArtwork(page: Page, artworkId: string): Promise<ArtworkMeta> {
  const meta = metaOf(artworkId);
  await page.goto(`/editor/${artworkId}`);
  await waitEditorReady(page, meta.regions.length);
  return meta;
}

/** Espera a que el editor esté listo y a que termine la transición de página de Ionic. */
export async function waitEditorReady(page: Page, regionCount = 23): Promise<void> {
  await expect(page.locator('[data-region]')).toHaveCount(regionCount);
  // Espera a que el lienzo tenga tamaño (ResizeObserver aplicado).
  await expect(page.getByTestId('canvas-stage')).toHaveAttribute('style', /scale\(1\)/);
  // Durante la animación de entrada, la página anterior puede seguir encima del lienzo.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const editor = document.querySelector('app-editor');
        // Solo el outlet raíz: las pestañas tienen su propio outlet, oculto entero bajo el editor.
        const others = Array.from(document.querySelectorAll('ion-app > ion-router-outlet > .ion-page')).filter((p) => p !== editor);
        return (
          !!editor &&
          !editor.classList.contains('ion-page-invisible') &&
          getComputedStyle(editor).transform === 'none' &&
          others.every((p) => p.classList.contains('ion-page-hidden'))
        );
      }),
    )
    .toBe(true);
}

/**
 * Busca un punto de pantalla donde el navegador detecta la región indicada
 * (hit-testing real), lo más cerca posible de su centro visible.
 */
export async function regionPoint(page: Page, regionId: string): Promise<{ x: number; y: number }> {
  let point: { x: number; y: number } | null = null;
  // Reintenta brevemente: tras un gesto o una transición el layout puede tardar un frame.
  for (let attempt = 0; attempt < 10 && !point; attempt++) {
    if (attempt > 0) {
      await page.waitForTimeout(100);
    }
    point = await findRegionPoint(page, regionId);
  }
  if (!point) {
    throw new Error(`No hay ningún punto visible y seguro para tocar la región "${regionId}"`);
  }
  return point;
}

function findRegionPoint(page: Page, regionId: string): Promise<{ x: number; y: number } | null> {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-region="${id}"]`);
    const viewport = document.querySelector('[data-testid="canvas-viewport"]');
    if (!el || !viewport) {
      return null;
    }
    const box = el.getBoundingClientRect();
    const vb = viewport.getBoundingClientRect();
    const left = Math.max(box.left, vb.left + 1);
    const right = Math.min(box.right, vb.right - 1);
    const top = Math.max(box.top, vb.top + 1);
    const bottom = Math.min(box.bottom, vb.bottom - 1);
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const candidates: { x: number; y: number; d: number }[] = [];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps; j++) {
        const x = left + ((right - left) * i) / steps;
        const y = top + ((bottom - top) * j) / steps;
        candidates.push({ x, y, d: Math.hypot(x - cx, y - cy) });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    // Exige que el punto y su vecindad (±3px) caigan en la región: el toque no queda en un borde.
    const hits = (x: number, y: number) => document.elementFromPoint(x, y)?.closest('[data-region]') === el;
    const found = candidates.find(
      (c) => hits(c.x, c.y) && hits(c.x + 3, c.y) && hits(c.x - 3, c.y) && hits(c.x, c.y + 3) && hits(c.x, c.y - 3),
    );
    return found ? { x: found.x, y: found.y } : null;
  }, regionId);
}

export async function tapRegion(page: Page, regionId: string): Promise<void> {
  const { x, y } = await regionPoint(page, regionId);
  await page.touchscreen.tap(x, y);
}

export async function fills(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const out: Record<string, string> = {};
    document.querySelectorAll('[data-region]').forEach((el) => {
      out[el.getAttribute('data-region')!] = el.getAttribute('fill') ?? '';
    });
    return out;
  });
}

export async function stageTransform(page: Page): Promise<{ scale: number; x: number; y: number }> {
  const style = (await page.getByTestId('canvas-stage').getAttribute('style')) ?? '';
  const m = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\) scale\(([\d.e-]+)\)/.exec(style);
  if (!m) {
    throw new Error(`Transformación inesperada: ${style}`);
  }
  return { x: Number(m[1]), y: Number(m[2]), scale: Number(m[3]) };
}

export async function canvasCenter(page: Page): Promise<{ x: number; y: number }> {
  const box = (await page.getByTestId('canvas-viewport').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

type TouchPoint = { x: number; y: number; id: number };

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', points: TouchPoint[]): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id, radiusX: 2, radiusY: 2, force: 1 })),
  });
}

/** Pellizco real con dos dedos (eventos táctiles de Chrome vía CDP). */
export async function pinch(page: Page, center: { x: number; y: number }, fromGap: number, toGap: number, steps = 12): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const at = (gap: number): TouchPoint[] => [
    { id: 1, x: center.x - gap / 2, y: center.y },
    { id: 2, x: center.x + gap / 2, y: center.y },
  ];
  await touch(cdp, 'touchStart', at(fromGap));
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', at(fromGap + ((toGap - fromGap) * i) / steps));
  }
  await touch(cdp, 'touchEnd', []);
  await cdp.detach();
}

/** Arrastre real con un dedo. */
export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 10): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, 'touchStart', [{ id: 1, ...from }]);
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', [{ id: 1, x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]);
  }
  await touch(cdp, 'touchEnd', []);
  await cdp.detach();
}

export async function waitSaved(page: Page): Promise<void> {
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-status', 'saved');
}
