/**
 * Convierte una foto en una ilustración de "revelar la imagen" para gamiColor.
 *
 * Uso:
 *   node tools/photo-artwork/segment-photo.mjs tools/photo-artwork/configs/escudo-foto-01.json
 *
 * La configuración indica la foto, la carpeta de salida y la paleta semilla. El script:
 *  1. Suaviza la foto para que el grano y la textura no generen manchas.
 *  2. Asigna cada píxel al color semilla más cercano.
 *  3. Aplica un filtro de mayoría y une las manchas pequeñas o delgadas con su vecina.
 *  4. Convierte cada mancha en un <path> cerrado (con huecos, fill-rule evenodd).
 *  5. Escribe art.svg (solo regiones) y meta.json (paleta, regiones y la foto).
 *
 * El procesamiento de imagen corre dentro de Edge o Chrome del sistema (canvas), vía Playwright,
 * para no depender de librerías nativas de imagen.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const configPath = process.argv[2];
if (!configPath) {
  console.error('Uso: node tools/photo-artwork/segment-photo.mjs <config.json>');
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const outDir = path.resolve(config.outDir);
const photoFile = path.join(outDir, config.photo);
const photoBase64 = fs.readFileSync(photoFile).toString('base64');
const mime = /\.jpe?g$/i.test(config.photo) ? 'image/jpeg' : /\.webp$/i.test(config.photo) ? 'image/webp' : 'image/png';

const options = {
  blurRadius: 3,
  blurPasses: 3,
  majorityRadius: 2,
  majorityPasses: 2,
  minArea: 250,
  minThickness: 4,
  minSaturation: 0.3,
  minChromaValue: 20,
  ...config.options,
};

const browser = await launchBrowser();
const page = await browser.newPage();
const result = await page.evaluate(segmentInPage, {
  dataUrl: `data:${mime};base64,${photoBase64}`,
  colors: config.colors,
  options,
});
await browser.close();

const usedColors = config.colors.filter((c) => result.regions.some((r) => r.colorId === c.id));
const counters = new Map();
const regions = result.regions.map((r) => {
  const color = config.colors.find((c) => c.id === r.colorId);
  const n = (counters.get(r.colorId) ?? 0) + 1;
  counters.set(r.colorId, n);
  return { ...r, regionId: `${r.colorId}-${n}`, name: `Zona ${color.name.toLowerCase()} ${n}`, number: 0 };
});
// Números consecutivos solo para los colores que quedaron en uso.
const palette = usedColors.map((c, i) => ({
  id: c.id,
  number: i + 1,
  name: c.name,
  hex: c.hex ?? result.meanHex[c.id],
}));
const numberOf = new Map(palette.map((c) => [c.id, c.number]));

const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${result.width} ${result.height}">`,
  `  <title>${escapeXml(config.title)}</title>`,
  '  <!-- Generado por tools/photo-artwork/segment-photo.mjs. Las regiones no se solapan: cada píxel pertenece a una sola. -->',
  '  <g id="regions" fill="#ffffff" fill-rule="evenodd" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1" stroke-linejoin="round">',
  ...regions.map((r) => `    <path data-region="${r.regionId}" d="${r.d}"/>`),
  '  </g>',
  '</svg>',
  '',
].join('\n');

const meta = {
  id: config.id,
  version: config.version ?? 1,
  title: config.title,
  description: config.description ?? '',
  photo: { src: `assets/artworks/${config.id}/${config.photo}` },
  palette: { id: `${config.id}-palette`, colors: palette },
  regions: regions.map((r) => ({
    id: r.regionId,
    name: r.name,
    number: numberOf.get(r.colorId),
    colorId: r.colorId,
    initialColor: '#ffffff',
    labelPosition: r.label,
    labelSize: r.labelSize,
  })),
};

fs.writeFileSync(path.join(outDir, 'art.svg'), svg);
fs.writeFileSync(path.join(outDir, 'meta.json'), formatMeta(meta));
console.log(`${regions.length} regiones, ${palette.length} colores → ${outDir}`);
for (const c of palette) {
  console.log(`  ${c.number} ${c.name.padEnd(10)} ${c.hex}  ×${regions.filter((r) => r.colorId === c.id).length}`);
}

async function launchBrowser() {
  for (const channel of ['msedge', 'chrome', undefined]) {
    try {
      return await chromium.launch(channel ? { channel } : {});
    } catch {
      // Prueba el siguiente navegador.
    }
  }
  throw new Error('No se encontró Edge, Chrome ni el Chromium de Playwright');
}

function escapeXml(s) {
  return s.replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[ch]);
}

/** JSON legible con una región o un color por línea, como el resto de ilustraciones. */
function formatMeta(m) {
  const line = (o) => JSON.stringify(o).replace(/":/g, '": ').replace(/,"/g, ', "').replace(/^\{/, '{ ').replace(/\}$/, ' }');
  return [
    '{',
    `  "id": ${JSON.stringify(m.id)},`,
    `  "version": ${m.version},`,
    `  "title": ${JSON.stringify(m.title)},`,
    `  "description": ${JSON.stringify(m.description)},`,
    `  "photo": ${line(m.photo)},`,
    '  "palette": {',
    `    "id": ${JSON.stringify(m.palette.id)},`,
    '    "colors": [',
    m.palette.colors.map((c) => `      ${line(c)}`).join(',\n'),
    '    ]',
    '  },',
    '  "regions": [',
    m.regions.map((r) => `    ${line(r)}`).join(',\n'),
    '  ]',
    '}',
    '',
  ].join('\n');
}

/** Se ejecuta dentro del navegador: no puede usar nada de fuera de esta función. */
async function segmentInPage({ dataUrl, colors, options }) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const N = W * H;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, W, H).data;

  // 1. Suavizado: desenfoque de caja separable, varias pasadas (aproxima un gaussiano).
  const ch = [0, 1, 2].map((c) => {
    const a = new Float32Array(N);
    for (let i = 0; i < N; i++) a[i] = rgba[i * 4 + c];
    return a;
  });
  const boxBlur = (src, r) => {
    const tmp = new Float32Array(N);
    const out = new Float32Array(N);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let s = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + k;
          if (xx >= 0 && xx < W) {
            s += src[y * W + xx];
            n++;
          }
        }
        tmp[y * W + x] = s / n;
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let s = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const yy = y + k;
          if (yy >= 0 && yy < H) {
            s += tmp[yy * W + x];
            n++;
          }
        }
        out[y * W + x] = s / n;
      }
    }
    return out;
  };
  let blurred = ch;
  for (let p = 0; p < options.blurPasses; p++) blurred = blurred.map((a) => boxBlur(a, options.blurRadius));

  // 2. Clasificación robusta a sombras y viñetas:
  //    - píxel con color (saturado): la semilla cromática de tono más cercano;
  //    - píxel gris: la semilla acromática de luminosidad más cercana.
  const hsv = (r, g, b) => {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const c = max - min;
    let h = 0;
    if (c > 0) {
      if (max === r) h = ((g - b) / c + 6) % 6;
      else if (max === g) h = (b - r) / c + 2;
      else h = (r - g) / c + 4;
    }
    return { h: h * 60, s: max > 0 ? c / max : 0, v: max };
  };
  const isChromatic = (p) => p.s >= options.minSaturation && p.v >= options.minChromaValue;
  const seeds = colors.map((c) => {
    const v = parseInt(c.seed.slice(1), 16);
    const p = hsv((v >> 16) & 255, (v >> 8) & 255, v & 255);
    return { ...p, chromatic: isChromatic(p) };
  });
  const chromaticSeeds = seeds.map((s, k) => (s.chromatic ? k : -1)).filter((k) => k >= 0);
  const graySeeds = seeds.map((s, k) => (s.chromatic ? -1 : k)).filter((k) => k >= 0);
  const hueDist = (a, b) => {
    const d = Math.abs(a - b) % 360;
    return Math.min(d, 360 - d);
  };
  let label = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const p = hsv(blurred[0][i], blurred[1][i], blurred[2][i]);
    const pool = isChromatic(p) && chromaticSeeds.length > 0 ? chromaticSeeds : graySeeds.length > 0 ? graySeeds : chromaticSeeds;
    const chromatic = pool === chromaticSeeds;
    let best = pool[0];
    let bestD = Infinity;
    for (const k of pool) {
      const d = chromatic ? hueDist(p.h, seeds[k].h) : Math.abs(p.v - seeds[k].v);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    label[i] = best;
  }

  // 3a. Filtro de mayoría: suaviza los bordes dentados.
  const K = colors.length;
  for (let p = 0; p < options.majorityPasses; p++) {
    const next = new Uint8Array(N);
    const r = options.majorityRadius;
    const count = new Int32Array(K);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        count.fill(0);
        for (let dy = -r; dy <= r; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = -r; dx <= r; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= W) continue;
            count[label[yy * W + xx]]++;
          }
        }
        let best = label[y * W + x];
        for (let k = 0; k < K; k++) if (count[k] > count[best]) best = k;
        next[y * W + x] = best;
      }
    }
    label = next;
  }

  // Componentes conexas (4-vecindad).
  const components = () => {
    const comp = new Int32Array(N).fill(-1);
    const info = [];
    const stack = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (comp[s] !== -1) continue;
      const id = info.length;
      const color = label[s];
      let top = 0;
      let area = 0;
      stack[top++] = s;
      comp[s] = id;
      while (top > 0) {
        const i = stack[--top];
        area++;
        const x = i % W;
        const y = (i / W) | 0;
        const nbs = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
        for (const j of nbs) {
          if (j >= 0 && comp[j] === -1 && label[j] === color) {
            comp[j] = id;
            stack[top++] = j;
          }
        }
      }
      info.push({ color, area });
    }
    return { comp, info };
  };

  // Transformada de distancia chamfer 3-4 hasta el borde de la propia componente (o de la imagen).
  const distance = (comp) => {
    const d = new Float32Array(N);
    const INF = 1e9;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const c = comp[i];
        const edge =
          x === 0 || y === 0 || x === W - 1 || y === H - 1 ||
          comp[i - 1] !== c || comp[i + 1] !== c || comp[i - W] !== c || comp[i + W] !== c;
        d[i] = edge ? 3 : INF;
      }
    }
    for (let y = 1; y < H; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        d[i] = Math.min(d[i], d[i - 1] + 3, d[i - W] + 3, d[i - W - 1] + 4, d[i - W + 1] + 4);
      }
    }
    for (let y = H - 2; y >= 0; y--) {
      for (let x = W - 2; x >= 1; x--) {
        const i = y * W + x;
        d[i] = Math.min(d[i], d[i + 1] + 3, d[i + W] + 3, d[i + W + 1] + 4, d[i + W - 1] + 4);
      }
    }
    for (let i = 0; i < N; i++) d[i] /= 3;
    return d;
  };

  // 3b. Une las manchas pequeñas o delgadas con la vecina con la que más borde comparte.
  let seg = components();
  for (let iter = 0; iter < 20; iter++) {
    const dist = distance(seg.comp);
    const maxD = new Float32Array(seg.info.length);
    for (let i = 0; i < N; i++) if (dist[i] > maxD[seg.comp[i]]) maxD[seg.comp[i]] = dist[i];
    const small = seg.info.map((c, id) => c.area < options.minArea || maxD[id] < options.minThickness);
    if (!small.some(Boolean)) break;

    // Contador de borde compartido entre una componente pequeña y cada vecina.
    const shared = new Map();
    const addShared = (a, b) => {
      if (!small[a] || a === b) return;
      let m = shared.get(a);
      if (!m) shared.set(a, (m = new Map()));
      m.set(b, (m.get(b) ?? 0) + 1);
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (x < W - 1) {
          addShared(seg.comp[i], seg.comp[i + 1]);
          addShared(seg.comp[i + 1], seg.comp[i]);
        }
        if (y < H - 1) {
          addShared(seg.comp[i], seg.comp[i + W]);
          addShared(seg.comp[i + W], seg.comp[i]);
        }
      }
    }
    // La más pequeña cede primero; prefiere vecinas que no sean pequeñas.
    const target = new Map();
    for (const [a, m] of shared) {
      let best = -1;
      let bestScore = -1;
      for (const [b, n] of m) {
        const score = n * (small[b] ? 1 : 1000);
        if (score > bestScore) {
          bestScore = score;
          best = b;
        }
      }
      if (best >= 0) target.set(a, seg.info[best].color);
    }
    if (target.size === 0) break;
    for (let i = 0; i < N; i++) {
      const t = target.get(seg.comp[i]);
      if (t !== undefined) label[i] = t;
    }
    seg = components();
  }

  // Color medio real (de la foto sin suavizar) de cada clase, por si la configuración no fija el hex.
  const sums = colors.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < N; i++) {
    const s = sums[label[i]];
    s[0] += rgba[i * 4];
    s[1] += rgba[i * 4 + 1];
    s[2] += rgba[i * 4 + 2];
    s[3]++;
  }
  const meanHex = {};
  colors.forEach((c, k) => {
    const s = sums[k];
    if (s[3] === 0) return;
    meanHex[c.id] =
      '#' + [0, 1, 2].map((j) => Math.round(s[j] / s[3]).toString(16).padStart(2, '0')).join('');
  });

  // 4. Contornos: aristas entre píxeles de distinta componente, orientadas en sentido horario.
  const { comp, info } = seg;
  const VW = W + 1;
  const edges = info.map(() => new Map());
  const addEdge = (c, from, to) => {
    const m = edges[c];
    const list = m.get(from);
    if (list) list.push(to);
    else m.set(from, [to]);
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = comp[i];
      const v = y * VW + x;
      if (y === 0 || comp[i - W] !== c) addEdge(c, v, v + 1);
      if (x === W - 1 || comp[i + 1] !== c) addEdge(c, v + 1, v + 1 + VW);
      if (y === H - 1 || comp[i + W] !== c) addEdge(c, v + 1 + VW, v + VW);
      if (x === 0 || comp[i - 1] !== c) addEdge(c, v + VW, v);
    }
  }
  const tracePath = (m) => {
    const parts = [];
    for (const start of Array.from(m.keys())) {
      while (m.get(start)?.length) {
        const loop = [start];
        let cur = m.get(start).pop();
        while (cur !== start) {
          loop.push(cur);
          const list = m.get(cur);
          cur = list.pop();
        }
        // Quita los vértices intermedios de tramos rectos.
        const pts = loop.map((v) => [v % VW, (v / VW) | 0]);
        const keep = pts.filter((p, k) => {
          const a = pts[(k - 1 + pts.length) % pts.length];
          const b = pts[(k + 1) % pts.length];
          return (b[0] - p[0]) * (p[1] - a[1]) !== (b[1] - p[1]) * (p[0] - a[0]);
        });
        parts.push('M' + keep.map((p) => `${p[0]} ${p[1]}`).join('L') + 'Z');
      }
    }
    return parts.join('');
  };

  // 5. Etiqueta: el punto más alejado del borde de cada región.
  const dist = distance(comp);
  const bestPoint = info.map(() => ({ i: -1, d: -1 }));
  for (let i = 0; i < N; i++) {
    const b = bestPoint[comp[i]];
    if (dist[i] > b.d) {
      b.d = dist[i];
      b.i = i;
    }
  }

  const regions = info
    .map((c, id) => ({
      colorId: colors[c.color].id,
      area: c.area,
      d: tracePath(edges[id]),
      label: { x: (bestPoint[id].i % W) + 0.5, y: ((bestPoint[id].i / W) | 0) + 0.5 },
      labelSize: Math.round(Math.max(6, Math.min(26, bestPoint[id].d * 1.1))),
    }))
    .sort((a, b) => b.area - a.area);

  return { width: W, height: H, regions, meanHex };
}
