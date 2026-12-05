import { CAT_ID, CAT_META, CAT_SVG } from '../../../testing/cat-artwork';
import { ArtworkFormatError, parseArtwork } from './artwork-parser';

const meta = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'a',
  version: 1,
  title: 'A',
  palette: ['#ff0000'],
  regions: [
    { id: 'r1', name: 'Uno', initialColor: '#ffffff' },
    { id: 'r2', name: 'Dos', initialColor: '#ffffff' },
  ],
  ...overrides,
});

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`;

describe('parseArtwork', () => {
  it('acepta la ilustración del gato con al menos 15 regiones', () => {
    const art = parseArtwork(CAT_ID, CAT_META, CAT_SVG);
    expect(art.definition.regions.length).toBeGreaterThanOrEqual(15);
    expect(art.definition.viewBox).toEqual({ x: 0, y: 0, width: 400, height: 400 });
    for (const region of art.definition.regions) {
      expect(region.artworkId).toBe(CAT_ID);
      expect(region.name.length).toBeGreaterThan(0);
      expect(region.initialColor).toMatch(/^#[0-9a-f]{6}$/);
    }
    const ids = art.definition.regions.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('elimina scripts, manejadores y referencias externas', () => {
    const art = parseArtwork(
      'a',
      meta({ id: 'a' }),
      svg(`<script>alert(1)</script>
           <path data-region="r1" d="M0 0H5V5Z" onclick="alert(1)" style="fill:red"/>
           <rect data-region="r2" x="5" y="5" width="5" height="5" fill="url(https://evil/x.svg)"/>
           <foreignObject><div>x</div></foreignObject>`),
    );
    expect(art.svgMarkup).not.toContain('script');
    expect(art.svgMarkup).not.toContain('onclick');
    expect(art.svgMarkup).not.toContain('style=');
    expect(art.svgMarkup).not.toContain('evil');
    expect(art.svgMarkup).not.toContain('foreignObject');
    expect(art.svgMarkup).toContain('data-region="r1"');
  });

  it('detecta regiones que faltan, sobran o están duplicadas', () => {
    let error: ArtworkFormatError | null = null;
    try {
      parseArtwork(
        'a',
        meta(),
        svg('<path data-region="r1" d="M0 0H5V5Z"/><path data-region="r1" d="M0 0H5V5Z"/><path data-region="x" d="M0 0Z"/>'),
      );
    } catch (e) {
      error = e as ArtworkFormatError;
    }
    expect(error).toBeInstanceOf(ArtworkFormatError);
    const text = error!.problems.join('\n');
    expect(text).toContain('"r1" aparece 2 veces');
    expect(text).toContain('"r2" no existe');
    expect(text).toContain('"x", que no figura');
  });

  it('exige formas cerradas como regiones', () => {
    expect(() =>
      parseArtwork(
        'a',
        meta({ regions: [{ id: 'r1', name: 'Uno', initialColor: '#fff' }] }),
        svg('<line data-region="r1" x1="0" y1="0" x2="5" y2="5"/>'),
      ),
    ).toThrow(/forma cerrada/);
  });

  it('valida metadatos: id, colores, nombres', () => {
    expect(() =>
      parseArtwork(
        'a',
        meta({ id: 'b', palette: ['rojo'], regions: [{ id: 'r1', initialColor: 'x' }] }),
        svg('<path data-region="r1" d="M0 0H5V5Z"/>'),
      ),
    ).toThrow(ArtworkFormatError);
  });

  it('exige viewBox', () => {
    expect(() =>
      parseArtwork('a', meta(), '<svg xmlns="http://www.w3.org/2000/svg"><path data-region="r1" d="M0 0Z"/><path data-region="r2" d="M0 0Z"/></svg>'),
    ).toThrow(/viewBox/);
  });
});
