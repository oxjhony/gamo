import { expect, test } from '@playwright/test';
import {
  ALL_REGIONS,
  canvasCenter,
  drag,
  fills,
  openCat,
  pinch,
  regionPoint,
  selectColor,
  stageTransform,
  tapRegion,
  waitEditorReady,
  waitSaved,
} from './helpers';

const PALETTE = ['#f4a261', '#e76f51', '#ffd166', '#8ecae6', '#219ebc', '#06d6a0', '#2a9d8f', '#8d6e63', '#ff8fab', '#9b5de5', '#bdbdbd', '#2b2b2b'];

test.describe('Motor de coloreado SVG', () => {
  test.beforeEach(async ({ page }) => {
    page.on('pageerror', (e) => console.log('[pageerror]', e.message));
    await openCat(page);
  });

  test('selección individual: cada una de las 23 regiones se colorea sin alterar las demás', async ({ page }) => {
    const expected: Record<string, string> = Object.fromEntries(ALL_REGIONS.map((id) => [id, '#ffffff']));
    expect(await fills(page)).toEqual(expected);

    for (const [i, id] of ALL_REGIONS.entries()) {
      const color = PALETTE[i % PALETTE.length];
      await selectColor(page, color);
      await tapRegion(page, id);
      expected[id] = color;
      await expect.poll(() => fills(page), { message: `tras tocar "${id}"` }).toEqual(expected);
    }
    await expect(page.getByTestId('progress')).toHaveText('23/23');
  });

  test('cambio de color de una región ya coloreada', async ({ page }) => {
    await selectColor(page, '#e76f51');
    await tapRegion(page, 'head');
    await expect(page.locator('[data-region="head"]')).toHaveAttribute('fill', '#e76f51');
    await selectColor(page, '#219ebc');
    await tapRegion(page, 'head');
    await expect(page.locator('[data-region="head"]')).toHaveAttribute('fill', '#219ebc');
    await expect(page.getByTestId('progress')).toHaveText('1/23');
  });

  test('zoom con dos dedos: amplía sin colorear y luego se toca con precisión una región pequeña', async ({ page }) => {
    const before = await fills(page);
    const center = await regionPoint(page, 'eye-left');
    await pinch(page, center, 60, 240);

    const t = await stageTransform(page);
    expect(t.scale).toBeGreaterThan(3);
    expect(await fills(page)).toEqual(before); // El pellizco no coloreó nada.

    // A esta escala la pupila (12×22 unidades) es fácil de tocar y no debe afectar al ojo.
    await selectColor(page, '#2b2b2b');
    await tapRegion(page, 'pupil-left');
    await expect(page.locator('[data-region="pupil-left"]')).toHaveAttribute('fill', '#2b2b2b');
    await expect(page.locator('[data-region="eye-left"]')).toHaveAttribute('fill', '#ffffff');

    // Pellizco inverso: vuelve a la vista completa (escala mínima 1).
    await pinch(page, await canvasCenter(page), 300, 20);
    expect((await stageTransform(page)).scale).toBe(1);
  });

  test('desplazamiento con un dedo: mueve el lienzo y no colorea', async ({ page }) => {
    await page.getByTestId('zoom-in').click();
    await page.getByTestId('zoom-in').click();
    const t0 = await stageTransform(page);
    expect(t0.scale).toBeCloseTo(2.25, 5);

    const before = await fills(page);
    const c = await canvasCenter(page);
    await drag(page, c, { x: c.x + 80, y: c.y + 60 });
    const t1 = await stageTransform(page);
    expect(t1.x - t0.x).toBeCloseTo(80, 0);
    expect(t1.y - t0.y).toBeCloseTo(60, 0);
    expect(await fills(page)).toEqual(before);

    // El botón de ajuste vuelve a la vista completa.
    await page.getByTestId('fit').click();
    expect(await stageTransform(page)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  test('un toque con un leve temblor del dedo sigue coloreando', async ({ page }) => {
    const p = await regionPoint(page, 'body');
    await drag(page, p, { x: p.x + 4, y: p.y + 3 }, 3);
    await expect(page.locator('[data-region="body"]')).toHaveAttribute('fill', '#f4a261');
  });

  test('deshacer, rehacer y restablecer', async ({ page }) => {
    const undo = page.getByTestId('undo');
    const redo = page.getByTestId('redo');
    await expect(undo).toHaveAttribute('disabled', '');

    await selectColor(page, '#ffd166');
    await tapRegion(page, 'sun');
    await selectColor(page, '#06d6a0');
    await tapRegion(page, 'ground');
    await tapRegion(page, 'sun'); // recolorea el sol

    const sun = page.locator('[data-region="sun"]');
    const ground = page.locator('[data-region="ground"]');
    await expect(sun).toHaveAttribute('fill', '#06d6a0');

    await undo.click();
    await expect(sun).toHaveAttribute('fill', '#ffd166');
    await undo.click();
    await expect(ground).toHaveAttribute('fill', '#ffffff');
    await redo.click();
    await expect(ground).toHaveAttribute('fill', '#06d6a0');
    await redo.click();
    await expect(sun).toHaveAttribute('fill', '#06d6a0');
    await expect(redo).toHaveAttribute('disabled', '');

    await page.getByTestId('reset').click();
    await page.locator('ion-alert button', { hasText: 'Restablecer' }).click();
    await expect(page.getByTestId('progress')).toHaveText('0/23');
    expect(Object.values(await fills(page)).every((c) => c === '#ffffff')).toBe(true);

    // El restablecimiento también se puede deshacer.
    await undo.click();
    await expect(sun).toHaveAttribute('fill', '#06d6a0');
    await expect(ground).toHaveAttribute('fill', '#06d6a0');
  });

  test('añadir un color nuevo a la paleta', async ({ page }) => {
    await page.getByTestId('color-picker').fill('#123abc');
    await expect(page.locator('[data-testid="palette"] [data-color="#123abc"]')).toHaveAttribute('aria-checked', 'true');
    await tapRegion(page, 'collar');
    await expect(page.locator('[data-region="collar"]')).toHaveAttribute('fill', '#123abc');
    await waitSaved(page);

    // El color personalizado persiste.
    await page.reload();
    await expect(page.locator('[data-testid="palette"] [data-color="#123abc"]')).toBeVisible();
  });

  test('se adapta a otra resolución (tableta horizontal) y sigue siendo precisa', async ({ page }) => {
    await page.setViewportSize({ width: 1180, height: 820 });
    await expect
      .poll(async () => {
        const svg = (await page.locator('svg.artwork-svg').boundingBox())!;
        const vp = (await page.getByTestId('canvas-viewport').boundingBox())!;
        return Math.abs(svg.width - vp.width) < 1 && Math.abs(svg.height - vp.height) < 1;
      })
      .toBe(true);
    await selectColor(page, '#9b5de5');
    await tapRegion(page, 'bell');
    await expect(page.locator('[data-region="bell"]')).toHaveAttribute('fill', '#9b5de5');
    await expect(page.locator('[data-region="collar"]')).toHaveAttribute('fill', '#ffffff');
  });
});

test.describe('Persistencia (SQLite)', () => {
  test('guarda el progreso y lo recupera al recargar la app', async ({ page }) => {
    await openCat(page);
    await selectColor(page, '#e76f51');
    await tapRegion(page, 'head');
    await selectColor(page, '#8ecae6');
    await tapRegion(page, 'background');
    await tapRegion(page, 'tail');
    await waitSaved(page);
    const saved = await fills(page);

    // Recarga completa: equivale a cerrar y volver a abrir la app.
    await page.reload();
    await waitEditorReady(page);
    await expect.poll(() => fills(page)).toEqual(saved);
    await expect(page.getByTestId('progress')).toHaveText('3/23');
  });

  test('no pierde lo último coloreado al salir inmediatamente del editor', async ({ page }) => {
    await openCat(page);
    await selectColor(page, '#ff8fab');
    await tapRegion(page, 'nose');
    // Sin esperar al guardado automático: salir de inmediato.
    await page.locator('ion-back-button').click();
    await expect(page.getByTestId('artwork-cat-01').getByTestId('artwork-progress')).toHaveText(/1\/23/);

    await page.reload();
    await expect(page.getByTestId('artwork-cat-01').getByTestId('artwork-progress')).toHaveText(/1\/23/);
    await page.getByTestId('artwork-cat-01').click();
    await expect(page.locator('[data-region="nose"]')).toHaveAttribute('fill', '#ff8fab');
  });

  test('deshacer y restablecer también se guardan', async ({ page }) => {
    await openCat(page);
    await tapRegion(page, 'head');
    await tapRegion(page, 'body');
    await page.getByTestId('undo').click();
    await waitSaved(page);
    await page.reload();
    await expect(page.locator('[data-region="head"]')).toHaveAttribute('fill', '#f4a261');
    await expect(page.locator('[data-region="body"]')).toHaveAttribute('fill', '#ffffff');
  });
});
