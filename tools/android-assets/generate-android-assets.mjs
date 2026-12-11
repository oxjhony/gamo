#!/usr/bin/env node
/**
 * Genera los iconos y las pantallas de inicio de Android a partir del logotipo de gamiColor
 * (el mismo dibujo que src/app/shared/ui/app-logo). Usa Playwright (Chrome instalado) para
 * rasterizar el SVG a cada densidad.
 *
 * Uso:  node tools/android-assets/generate-android-assets.mjs
 *
 * Genera:
 *  - mipmap-* / ic_launcher.png y ic_launcher_round.png  (icono clásico, Android < 8)
 *  - mipmap-* / ic_launcher_foreground.png                (capa frontal del icono adaptable, 108 dp)
 *  - drawable*, drawable-port-*, drawable-land-* / splash.png (pantalla de inicio, Android < 12)
 * El fondo del icono adaptable y la pantalla de inicio de Android 12+ se definen en XML
 * (res/drawable/ic_launcher_background.xml y res/values/styles.xml).
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const RES = path.resolve('android/app/src/main/res');
const GRADIENT_FROM = '#7c6cf2';
const GRADIENT_TO = '#ff8a6b';
const SPLASH_BG = '#f7f5fb';

/** Paleta blanca con cuatro gotas de color, en un lienzo de 48×48. */
const PALETTE = `
  <path d="M24 9c-8.8 0-16 6.2-16 14.2 0 6.6 5 11.8 11.5 11.8 2 0 3-1.1 3-2.5 0-1.8-1.4-2.3-1.4-3.9 0-1.5 1.2-2.6 2.8-2.6h3.6C34.9 26 40 22.4 40 17.4 40 12.4 32.8 9 24 9z" fill="#fff"/>
  <circle cx="16" cy="20" r="3.2" fill="#ffd166"/>
  <circle cx="22.5" cy="15" r="3.2" fill="#ef476f"/>
  <circle cx="30.5" cy="15.6" r="3.2" fill="#06b6a4"/>
  <circle cx="16.8" cy="27.6" r="3.2" fill="#5b8def"/>`;

const GRADIENT = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="${GRADIENT_FROM}"/><stop offset="1" stop-color="${GRADIENT_TO}"/></linearGradient></defs>`;

// El dibujo ocupa 24..40 en x y 9..35 en y: se centra desplazándolo (-24, -22) alrededor del centro.
const centered = (scale) => `<g transform="translate(24 24) scale(${scale}) translate(-24 -22)">${PALETTE}</g>`;

const svgSquare = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${GRADIENT}<rect width="48" height="48" rx="11" fill="url(#g)"/>${centered(1)}</svg>`;
const svgRound = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${GRADIENT}<circle cx="24" cy="24" r="24" fill="url(#g)"/>${centered(0.92)}</svg>`;
// Capa frontal del icono adaptable: 108 dp con zona segura de 66 dp → el dibujo ocupa ~55 % del lienzo.
const svgForeground = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${centered(0.62)}</svg>`;

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const browser = await launchBrowser();
const page = await browser.newPage();
let count = 0;

async function render(svgOrHtml, width, height, file, { transparent = true, background = 'transparent' } = {}) {
  const html = svgOrHtml.startsWith('<svg')
    ? `<html><body style="margin:0;background:${background}">${svgOrHtml.replace('<svg ', `<svg width="${width}" height="${height}" `)}</body></html>`
    : svgOrHtml;
  await page.setViewportSize({ width, height });
  await page.setContent(html);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
  count++;
}

for (const [density, factor] of Object.entries(DENSITIES)) {
  const dir = path.join(RES, `mipmap-${density}`);
  const icon = Math.round(48 * factor);
  const fg = Math.round(108 * factor);
  await render(svgSquare, icon, icon, path.join(dir, 'ic_launcher.png'));
  await render(svgRound, icon, icon, path.join(dir, 'ic_launcher_round.png'));
  await render(svgForeground, fg, fg, path.join(dir, 'ic_launcher_foreground.png'));
}

/** Pantalla de inicio: logotipo y nombre centrados sobre el fondo de la app. */
function splashHtml(width, height) {
  const logo = Math.round(Math.min(width, height) * 0.28);
  const font = Math.round(logo * 0.3);
  return `<html><body style="margin:0;width:${width}px;height:${height}px;background:${SPLASH_BG};
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(font * 0.8)}px;
    font-family:'Segoe UI',system-ui,sans-serif">
    ${svgSquare.replace('<svg ', `<svg width="${logo}" height="${logo}" style="filter:drop-shadow(0 ${Math.round(logo * 0.06)}px ${Math.round(logo * 0.12)}px rgba(108,92,231,.3))" `)}
    <div style="font-size:${font}px;font-weight:800;letter-spacing:-0.02em;
      background:linear-gradient(90deg,#6c5ce7,#ff8a6b);-webkit-background-clip:text;color:transparent">gamiColor</div>
  </body></html>`;
}

// Se mantienen los tamaños de la plantilla de Capacitor para cada carpeta.
const SPLASHES = {
  drawable: [480, 320],
  'drawable-land-mdpi': [480, 320],
  'drawable-land-hdpi': [800, 480],
  'drawable-land-xhdpi': [1280, 720],
  'drawable-land-xxhdpi': [1600, 960],
  'drawable-land-xxxhdpi': [1920, 1280],
  'drawable-port-mdpi': [320, 480],
  'drawable-port-hdpi': [480, 800],
  'drawable-port-xhdpi': [720, 1280],
  'drawable-port-xxhdpi': [960, 1600],
  'drawable-port-xxxhdpi': [1280, 1920],
};
for (const [folder, [w, h]] of Object.entries(SPLASHES)) {
  await render(splashHtml(w, h), w, h, path.join(RES, folder, 'splash.png'), { transparent: false });
}

await browser.close();
console.log(`Generadas ${count} imágenes en ${RES}`);

async function launchBrowser() {
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // Se prueba el siguiente navegador disponible.
    }
  }
  throw new Error('No se encontró Chrome, Edge ni el Chromium de Playwright');
}
