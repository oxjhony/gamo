import { expect, test } from '@playwright/test';
import { openArtwork, tapRegion, selectNumber } from './helpers';

/** Idioma: detección del dispositivo, alternativa en inglés y elección manual en Perfil. */

const HOME_TAB: Record<string, string> = { 'es-MX': 'Inicio', 'en-US': 'Home', 'pt-BR': 'Início', 'fr-FR': 'Accueil', 'ja-JP': 'Home' };

for (const [locale, text] of Object.entries(HOME_TAB)) {
  test.describe(`Dispositivo en ${locale}`, () => {
    test.use({ locale });

    test(`la app arranca con "${text}"`, async ({ page }) => {
      await page.goto('/home');
      await expect(page.getByTestId('tab-home')).toContainText(text);
      await expect(page.locator('.brand-name')).toHaveText('Colozi');
    });
  });
}

test.describe('En inglés', () => {
  test.use({ locale: 'en-US' });

  test('el contenido del catálogo y el editor también se traducen', async ({ page }) => {
    await page.goto('/categories');
    await expect(page.getByTestId('category-animales')).toContainText('Animals');
    await expect(page.getByTestId('category-paisajes')).toContainText('Coming soon');

    await openArtwork(page, 'cat-01');
    await expect(page.locator('app-editor ion-title')).toContainText('Cat');
    await expect(page.locator('[data-region="head"]')).toHaveAttribute('aria-label', 'Head, number 4, not colored yet');
    await selectNumber(page, 1);
    await tapRegion(page, 'head');
    await expect(page.getByTestId('hint')).toContainText('Head needs');
  });
});

test('el idioma elegido en Perfil se aplica al instante y se conserva al reiniciar', async ({ page }) => {
  await page.goto('/profile');
  await expect(page.getByTestId('tab-profile')).toContainText('Perfil');
  await page.getByTestId('pref-language').click();
  await page.locator('ion-popover').getByText('English').click();
  await expect(page.getByTestId('tab-profile')).toContainText('Profile');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.reload();
  await expect(page.getByTestId('tab-profile')).toContainText('Profile');
});
