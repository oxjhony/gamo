import { CAT_ID, CAT_META, CAT_SVG } from '../../../testing/cat-artwork';
import { ArtworkFormatError, parseArtwork } from './artwork-parser';

const palette = {
  id: 'p',
  colors: [
    { id: 'red', number: 1, hex: '#ff0000' },
    { id: 'blue', number: 2, hex: '#0000ff' },
  ],
};

const meta = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'a',
  version: 1,
  title: 'A',
  palette,
  regions: [
    { id: 'r1', name: 'Uno', number: 1, colorId: 'red', initialColor: '#ffffff', labelPosition: { x: 2, y: 2 } },
    { id: 'r2', name: 'Dos', number: 2, colorId: 'blue', initialColor: '#ffffff' },
  ],
  ...overrides,
});

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`;
const twoRegions = svg('<path data-region="r1" d="M0 0H5V5Z"/><rect data-region="r2" x="5" y="5" width="5" height="5"/>');

function problemsOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    if (e instanceof ArtworkFormatError) {
      return e.problems.join('\n');
    }
    throw e;
  }
  throw new Error('Se esperaba ArtworkFormatError');
}

describe('parseArtwork', () => {
  it('acepta el gato: ≥15 regiones, cada una con número, color de la paleta y etiqueta', () => {
    const art = parseArtwork(CAT_ID, CAT_META, CAT_SVG);
    const { palette: pal, regions } = art.definition;
    expect(regions.length).toBeGreaterThanOrEqual(15);
    expect(pal.illustrationId).toBe(CAT_ID);
    expect(pal.colors.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    const colorsById = new Map(pal.colors.map((c) => [c.id, c]));
    for (const r of regions) {
      expect(r.illustrationId).toBe(CAT_ID);
      expect(r.name.length).toBeGreaterThan(0);
      expect(colorsById.get(r.colorId)?.number).toBe(r.number);
      expect(r.labelPosition).toBeDefined();
    }
    // Varias regiones comparten número.
    expect(regions.filter((r) => r.number === 4).length).toBeGreaterThan(1);
    expect(new Set(regions.map((r) => r.id)).size).toBe(regions.length);
  });

  it('ordena la paleta por número', () => {
    const art = parseArtwork('a', meta({ palette: { colors: [...palette.colors].reverse() } }), twoRegions);
    expect(art.definition.palette.colors.map((c) => c.number)).toEqual([1, 2]);
  });

  it('rechaza números duplicados con colores distintos y colores repetidos', () => {
    const text = problemsOf(() =>
      parseArtwork(
        'a',
        meta({
          palette: {
            colors: [
              { id: 'red', number: 1, hex: '#ff0000' },
              { id: 'blue', number: 1, hex: '#0000ff' },
              { id: 'red2', number: 3, hex: '#FF0000' },
            ],
          },
        }),
        twoRegions,
      ),
    );
    expect(text).toContain('El número 1 está asignado a más de un color');
    expect(text).toContain('#ff0000 está asignado a más de un número');
  });

  it('rechaza regiones con colores inexistentes o con un número que no coincide', () => {
    const text = problemsOf(() =>
      parseArtwork(
        'a',
        meta({
          regions: [
            { id: 'r1', name: 'Uno', number: 2, colorId: 'red', initialColor: '#fff' },
            { id: 'r2', name: 'Dos', number: 2, colorId: 'green', initialColor: '#fff' },
          ],
        }),
        twoRegions,
      ),
    );
    expect(text).toContain('Región "r1": muestra el número 2 pero su color "red" tiene el número 1');
    expect(text).toContain('Región "r2": "colorId" ("green") no existe');
    expect(text).toContain('El color 2 ("blue") no lo usa ninguna región');
  });

  it('rechaza etiquetas fuera del viewBox', () => {
    const text = problemsOf(() =>
      parseArtwork(
        'a',
        meta({
          regions: [
            { id: 'r1', name: 'Uno', number: 1, colorId: 'red', initialColor: '#fff', labelPosition: { x: 50, y: 2 } },
            { id: 'r2', name: 'Dos', number: 2, colorId: 'blue', initialColor: '#fff' },
          ],
        }),
        twoRegions,
      ),
    );
    expect(text).toContain('queda fuera del viewBox');
  });

  it('elimina scripts, manejadores, texto y referencias externas del SVG', () => {
    const art = parseArtwork(
      'a',
      meta(),
      svg(`<script>alert(1)</script>
           <path data-region="r1" d="M0 0H5V5Z" onclick="alert(1)" style="fill:red"/>
           <rect data-region="r2" x="5" y="5" width="5" height="5" fill="url(https://evil/x.svg)"/>
           <text>9</text>
           <foreignObject><div>x</div></foreignObject>`),
    );
    for (const banned of ['script', 'onclick', 'style=', 'evil', 'foreignObject', '<text']) {
      expect(art.svgMarkup).not.toContain(banned);
    }
    expect(art.svgMarkup).toContain('data-region="r1"');
  });

  it('detecta regiones que faltan, sobran o están duplicadas en el SVG', () => {
    const text = problemsOf(() =>
      parseArtwork(
        'a',
        meta(),
        svg('<path data-region="r1" d="M0 0H5V5Z"/><path data-region="r1" d="M0 0H5V5Z"/><path data-region="x" d="M0 0Z"/>'),
      ),
    );
    expect(text).toContain('"r1" aparece 2 veces');
    expect(text).toContain('"r2" no existe');
    expect(text).toContain('"x", que no figura');
  });

  it('exige formas cerradas como regiones y un viewBox', () => {
    expect(() =>
      parseArtwork('a', meta(), svg('<line data-region="r1" x1="0" y1="0" x2="5" y2="5"/><rect data-region="r2" x="5" y="5" width="5" height="5"/>')),
    ).toThrow(/forma cerrada/);
    expect(() =>
      parseArtwork(
        'a',
        meta(),
        '<svg xmlns="http://www.w3.org/2000/svg"><path data-region="r1" d="M0 0Z"/><path data-region="r2" d="M0 0Z"/></svg>',
      ),
    ).toThrow(/viewBox/);
  });

  it('acepta una foto de la carpeta de la ilustración y rechaza rutas externas', () => {
    const ok = parseArtwork('a', meta({ photo: { src: 'assets/artworks/a/photo.png' } }), twoRegions);
    expect(ok.definition.photo).toEqual({ src: 'assets/artworks/a/photo.png' });
    expect(parseArtwork('a', meta(), twoRegions).definition.photo).toBeUndefined();

    for (const src of [
      'https://example.com/a.png',
      'assets/artworks/otra/photo.png',
      'assets/artworks/a/../otra/photo.png',
      'assets/artworks/a/photo.svg',
      'javascript:alert(1)',
    ]) {
      expect(problemsOf(() => parseArtwork('a', meta({ photo: { src } }), twoRegions))).toContain('"photo.src"');
    }
  });
});
