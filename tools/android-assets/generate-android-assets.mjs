#!/usr/bin/env node
/**
 * Genera los iconos y las pantallas de inicio a partir del logotipo oficial de Colozi
 * (tools/android-assets/logo-source.jpg). Usa Playwright (Chrome instalado) para recortar y escalar.
 *
 * Uso:  node tools/android-assets/generate-android-assets.mjs
 *
 * Genera:
 *  - mipmap-* / ic_launcher.png y ic_launcher_round.png  (icono clásico, Android < 8)
 *  - mipmap-* / ic_launcher_foreground.png                (capa frontal del icono adaptable, 108 dp)
 *  - drawable*, drawable-port-*, drawable-land-* / splash.png (pantalla de inicio, Android < 12)
 *  - src/assets/icon/logo.png y favicon.png               (cabecera de la app y pestaña web)
 *  - store/icon-512.png                                   (ficha de Google Play)
 * Los colores de la pantalla de inicio de Android 12+ están en res/values/ic_launcher_background.xml.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const RES = path.resolve('android/app/src/main/res');
const SPLASH_BG = '#0b1a38';

const SOURCE = `data:image/jpeg;base64,${fs.readFileSync(path.resolve('tools/android-assets/logo-source.jpg')).toString('base64')}`;
const SOURCE_SIZE = { width: 895, height: 1120 };

/** Encuadre de la cabeza del loro, en píxeles de la imagen original (centro y lado del cuadrado). */
const HEAD = { x: 515, y: 250, size: 480 };
/** El icono adaptable mide 108 dp y solo se ven los 72 centrales: se amplía el encuadre en esa proporción. */
const HEAD_ADAPTIVE = { ...HEAD, size: HEAD.size * (108 / 72) };

/**
 * SVG cuadrado con el encuadre indicado. Si se sale por arriba, el hueco se rellena
 * estirando la primera franja de la imagen para que el fondo continúe sin cortes.
 */
function logoSvg(frame, shape = '') {
  const x = frame.x - frame.size / 2;
  const y = frame.y - frame.size / 2;
  const pad = Math.max(0, -y);
  const { width, height } = SOURCE_SIZE;
  const strip = pad
    ? `<svg x="0" y="${-pad}" width="${width}" height="${pad + 1}" viewBox="0 0 ${width} 2" preserveAspectRatio="none"><image href="${SOURCE}" width="${width}" height="${height}"/></svg>`
    : '';
  const r = { rounded: frame.size * 0.23, round: frame.size / 2 }[shape] ?? 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${frame.size} ${frame.size}"><defs><clipPath id="c"><rect x="${x}" y="${y}" width="${frame.size}" height="${frame.size}" rx="${r}"/></clipPath></defs><g clip-path="url(#c)">${strip}<image href="${SOURCE}" width="${width}" height="${height}"/></g></svg>`;
}

const svgSquare = logoSvg(HEAD, 'rounded');
const svgRound = logoSvg(HEAD, 'round');
const svgForeground = logoSvg(HEAD_ADAPTIVE);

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
    ${svgSquare.replace('<svg ', `<svg width="${logo}" height="${logo}" style="filter:drop-shadow(0 ${Math.round(logo * 0.06)}px ${Math.round(logo * 0.12)}px rgba(0,0,0,.45))" `)}
    <div style="font-size:${font}px;font-weight:800;letter-spacing:-0.02em;color:#fff">Colozi</div>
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

await render(svgSquare, 144, 144, path.resolve('src/assets/icon/logo.png'));
await render(svgSquare, 64, 64, path.resolve('src/assets/icon/favicon.png'));
// Google Play aplica sus propias esquinas redondeadas: se entrega el cuadrado completo.
await render(logoSvg(HEAD), 512, 512, path.resolve('store/icon-512.png'), { transparent: false });

await browser.close();
console.log(`Generadas ${count} imágenes`);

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
