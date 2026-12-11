import { Page, expect, test } from '@playwright/test';
import {
  ALL_REGIONS,
  COLORS,
  REGIONS,
  canvasCenter,
  drag,
  fills,
  hexOfNumber,
  numberOf,
  openCat,
  paintRegion,
  pinch,
  regionPoint,
  regionsWithNumber,
  selectNumber,
  stageTransform,
  tapRegion,
  waitEditorReady,
  waitSaved,
} from './helpers';

const WHITE = '#ffffff';
const allWhite = (): Record<string, string> => Object.fromEntries(ALL_REGIONS.map((id) => [id, WHITE]));
const swatch = (page: Page, n: number) => page.locator(`[data-testid="palette"] [data-number="${n}"]`);
const label = (page: Page, id: string) => page.locator(`[data-label-for="${id}"]`);
const region = (page: Page, id: string) => page.locator(`[data-region="${id}"]`);

/** Regiones resaltadas actualmente. */
async function highlighted(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('.region.is-highlighted'))
      .map((el) => el.getAttribute('data-region')!)
      .sort(),
  );
}

test.describe('Coloreado por números', () => {
  test.beforeEach(async ({ page }) => {
    page.on('pageerror', (e) => console.log('[pageerror]', e.message));
    await openCat(page);
  });

  test('la paleta muestra cada color con su número, definido por la ilustración', async ({ page }) => {
    await expect(page.locator('[data-testid="palette"] [data-number]')).toHaveCount(COLORS.length);
    for (const c of COLORS) {
      const chip = swatch(page, c.number).locator('.chip');
      await expect(chip).toHaveText(String(c.number));
      const bg = await chip.evaluate((el) => getComputedStyle(el).backgroundColor);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16));
      expect(bg).toBe(`rgb(${r}, ${g}, ${b})`);
      await expect(swatch(page, c.number)).toHaveAttribute('data-remaining', String(regionsWithNumber(c.number).length));
    }
  });

  test('cada región muestra su número dentro de su parte visible, en una capa que no intercepta toques', async ({ page }) => {
    for (const r of REGIONS) {
      await expect(label(page, r.id)).toHaveText(String(r.number));
      // En el centro de la etiqueta, el navegador debe detectar la región (no la etiqueta ni otra región).
      const hit = await page.evaluate((id) => {
        const box = document.querySelector(`[data-label-for="${id}"]`)!.getBoundingClientRect();
        const el = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return el?.closest('[data-region]')?.getAttribute('data-region') ?? el?.tagName ?? null;
      }, r.id);
      expect(hit, `número de "${r.id}"`).toBe(r.id);
    }
  });

  test('selección individual: cada región se completa solo con su número y las demás no cambian', async ({ page }) => {
    const expected = allWhite();
    for (const id of ALL_REGIONS) {
      await selectNumber(page, numberOf(id));
      await tapRegion(page, id);
      expected[id] = hexOfNumber(numberOf(id));
      await expect.poll(() => fills(page), { message: `tras tocar "${id}"` }).toEqual(expected);
      await expect(label(page, id)).toBeHidden();
    }
    await expect(page.getByTestId('progress')).toHaveText('23/23 · 100%');
    await expect(page.getByTestId('completed')).toBeVisible();
    for (const c of COLORS) {
      await expect(swatch(page, c.number)).toHaveClass(/is-completed/);
    }
  });

  test('rechaza un color incorrecto sin alterar la región e indica el número que necesita', async ({ page }) => {
    await selectNumber(page, 4);
    await tapRegion(page, 'nose'); // la nariz es el 6
    await expect(page.getByTestId('hint')).toHaveAttribute('data-required-number', '6');
    await expect(page.getByTestId('hint')).toContainText('Nariz necesita el');
    expect((await fills(page))['nose']).toBe(WHITE);
    await expect(region(page, 'nose')).toHaveAttribute('data-completed', 'false');
    await expect(label(page, 'nose')).toBeVisible();
    await expect(swatch(page, 6)).toHaveAttribute('data-remaining', '3');
    await expect(page.getByTestId('progress')).toHaveText('0/23 · 0%');
    await expect(page.getByTestId('undo')).toHaveAttribute('disabled', '');

    // Desde la indicación se puede seleccionar el número correcto.
    await page.getByTestId('hint-use').click();
    await expect(swatch(page, 6)).toHaveAttribute('aria-checked', 'true');
    await tapRegion(page, 'nose');
    await expect(region(page, 'nose')).toHaveAttribute('fill', hexOfNumber(6));
    await expect(label(page, 'nose')).toBeHidden();
  });

  test('una región completada no vuelve a contar', async ({ page }) => {
    await paintRegion(page, 'collar');
    await tapRegion(page, 'collar');
    await expect(page.getByTestId('progress')).toHaveText('1/23 · 4%');
  });

  test('resalta las regiones pendientes del número seleccionado y actualiza sus contadores', async ({ page }) => {
    await selectNumber(page, 6);
    await expect.poll(() => highlighted(page)).toEqual(regionsWithNumber(6).sort());
    await expect(swatch(page, 6)).toHaveAttribute('data-remaining', '3');

    await tapRegion(page, 'nose');
    await expect.poll(() => highlighted(page)).toEqual(['ear-left-inner', 'ear-right-inner']);
    await expect(swatch(page, 6)).toHaveAttribute('data-remaining', '2');

    await selectNumber(page, 4);
    await expect.poll(() => highlighted(page)).toEqual(regionsWithNumber(4).sort());

    await page.getByTestId('highlight').click();
    await expect.poll(() => highlighted(page)).toEqual([]);
  });

  test('el progreso total y por número se recalculan', async ({ page }) => {
    for (const id of regionsWithNumber(4)) {
      await paintRegion(page, id);
    }
    const done = regionsWithNumber(4).length;
    await expect(page.getByTestId('progress')).toHaveText(`${done}/23 · ${Math.round((done / 23) * 100)}%`);
    await expect(swatch(page, 4)).toHaveClass(/is-completed/);
    await expect(swatch(page, 4)).toHaveAttribute('data-remaining', '0');
  });

  test('zoom con dos dedos: amplía sin colorear y luego se toca con precisión una región pequeña', async ({ page }) => {
    await selectNumber(page, 9);
    const before = await fills(page);
    await pinch(page, await regionPoint(page, 'eye-left'), 60, 240);

    expect((await stageTransform(page)).scale).toBeGreaterThan(3);
    expect(await fills(page)).toEqual(before);

    await tapRegion(page, 'pupil-left');
    await expect(region(page, 'pupil-left')).toHaveAttribute('fill', hexOfNumber(9));
    await expect(region(page, 'eye-left')).toHaveAttribute('fill', WHITE);

    await pinch(page, await canvasCenter(page), 300, 20);
    expect((await stageTransform(page)).scale).toBe(1);
  });

  test('desplazamiento con un dedo: mueve el lienzo y no colorea', async ({ page }) => {
    await pinch(page, await canvasCenter(page), 100, 250);
    const t0 = await stageTransform(page);
    expect(t0.scale).toBeGreaterThan(2);

    const before = await fills(page);
    const c = await canvasCenter(page);
    await drag(page, c, { x: c.x + 80, y: c.y + 60 });
    const t1 = await stageTransform(page);
    expect(t1.x - t0.x).toBeCloseTo(80, 0);
    expect(t1.y - t0.y).toBeCloseTo(60, 0);
    expect(await fills(page)).toEqual(before);

    await page.getByTestId('fit').click();
    expect(await stageTransform(page)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  test('un toque con un leve temblor del dedo sigue contando como toque', async ({ page }) => {
    await selectNumber(page, 1);
    const p = await regionPoint(page, 'background');
    await drag(page, p, { x: p.x + 4, y: p.y + 3 }, 3);
    await expect(region(page, 'background')).toHaveAttribute('fill', hexOfNumber(1));
  });

  test('deshacer, rehacer, borrar una región y restablecer respetan la regla número-color', async ({ page }) => {
    const undo = page.getByTestId('undo');
    const redo = page.getByTestId('redo');
    await paintRegion(page, 'sun');
    await paintRegion(page, 'ground');

    await undo.click();
    await expect(region(page, 'ground')).toHaveAttribute('fill', WHITE);
    await expect(label(page, 'ground')).toBeVisible();
    await redo.click();
    await expect(region(page, 'ground')).toHaveAttribute('fill', hexOfNumber(3));
    await expect(label(page, 'ground')).toBeHidden();

    // Borrador: devuelve la región a pendiente con su número.
    await page.getByTestId('erase').click();
    await tapRegion(page, 'sun');
    await expect(region(page, 'sun')).toHaveAttribute('fill', WHITE);
    await expect(label(page, 'sun')).toBeVisible();
    await expect(swatch(page, 2)).toHaveAttribute('data-remaining', '2');
    await undo.click();
    await expect(region(page, 'sun')).toHaveAttribute('fill', hexOfNumber(2));
    await page.getByTestId('erase').click();

    await page.getByTestId('reset').click();
    await page.locator('ion-alert button', { hasText: 'Restablecer' }).click();
    await expect(page.getByTestId('progress')).toHaveText('0/23 · 0%');
    expect(await fills(page)).toEqual(allWhite());
    await expect(page.locator('.region-label.is-completed')).toHaveCount(0);

    await undo.click();
    await expect(region(page, 'sun')).toHaveAttribute('fill', hexOfNumber(2));
    await expect(region(page, 'ground')).toHaveAttribute('fill', hexOfNumber(3));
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
    await paintRegion(page, 'bell');
    await expect(region(page, 'collar')).toHaveAttribute('fill', WHITE);
  });
});

test.describe('Persistencia (SQLite)', () => {
  test('recupera colores, números, contadores y número seleccionado al recargar', async ({ page }) => {
    await openCat(page);
    await paintRegion(page, 'head');
    await paintRegion(page, 'background');
    await paintRegion(page, 'nose');
    await selectNumber(page, 6);
    await waitSaved(page);
    const saved = await fills(page);

    await page.reload();
    await waitEditorReady(page);
    await expect.poll(() => fills(page)).toEqual(saved);
    await expect(page.getByTestId('progress')).toHaveText('3/23 · 13%');
    await expect(label(page, 'nose')).toBeHidden();
    await expect(label(page, 'tail')).toBeVisible();
    await expect(swatch(page, 6)).toHaveAttribute('aria-checked', 'true');
    await expect(swatch(page, 6)).toHaveAttribute('data-remaining', '2');
    await expect(swatch(page, 4)).toHaveAttribute('data-remaining', String(regionsWithNumber(4).length - 1));
  });

  test('no pierde lo último coloreado al salir inmediatamente del editor', async ({ page }) => {
    await openCat(page);
    await selectNumber(page, 7);
    await tapRegion(page, 'collar');
    await page.locator('app-editor ion-back-button').click();
    const recentCat = page.getByTestId('home-recent').getByTestId('artwork-cat-01');
    await expect(recentCat.getByTestId('artwork-progress')).toHaveText(/1\/23/);

    await page.reload();
    await expect(recentCat.getByTestId('artwork-progress')).toHaveText(/1\/23/);
    await recentCat.click();
    await waitEditorReady(page);
    await expect(region(page, 'collar')).toHaveAttribute('fill', hexOfNumber(7));
  });

  test('deshacer también se guarda', async ({ page }) => {
    await openCat(page);
    await paintRegion(page, 'head');
    await paintRegion(page, 'body');
    await page.getByTestId('undo').click();
    await waitSaved(page);
    await page.reload();
    await waitEditorReady(page);
    await expect(region(page, 'head')).toHaveAttribute('fill', hexOfNumber(4));
    await expect(region(page, 'body')).toHaveAttribute('fill', WHITE);
  });
});
