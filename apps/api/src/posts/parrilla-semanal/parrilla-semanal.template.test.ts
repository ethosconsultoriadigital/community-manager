import { describe, expect, it } from 'vitest';
import {
  buildParrillaSemanalHtml,
  captionFontSize,
  hashtagsNotInCaption,
  type ParrillaSlideView,
} from './parrilla-semanal.template';

const slide = (over: Partial<ParrillaSlideView> = {}): ParrillaSlideView => ({
  dateLabel: 'Lunes 7 de diciembre de 2026',
  timeLabel: '10:30 a. m.',
  handle: 'cliente.demo',
  caption: 'Hola & <mundo> 🚀',
  hashtags: ['#Demo', '#Parrilla'],
  networks: ['Instagram · @cliente.demo'],
  statusLabel: 'Programado',
  statusTone: 'scheduled',
  imageDataUrl: null,
  isVideo: false,
  frame: 'instagram',
  aspect: 1,
  formatLabel: 'Imagen',
  ...over,
});

describe('buildParrillaSemanalHtml', () => {
  it('arma portada con rango y una página por publicación', () => {
    const html = buildParrillaSemanalHtml({
      clientName: 'Cliente Demo',
      logoDataUrl: null,
      rangeLabel: '7 al 11 de diciembre de 2026',
      slides: [slide(), slide({ dateLabel: 'Martes 8 de diciembre de 2026' })],
    });
    expect(html).toContain('PARRILLA DE CONTENIDO');
    expect(html).toContain('7 al 11 de diciembre de 2026');
    expect(html).toContain('2 publicaciones');
    expect(html).toContain('Lunes 7 de diciembre de 2026');
    expect(html).toContain('Martes 8 de diciembre de 2026');
    expect(html.match(/class="page slide"/g)).toHaveLength(2);
    expect(html).toContain('@page { size: 1280px 720px');
  });

  it('escapa el texto y muestra hashtags, red y estado', () => {
    const html = buildParrillaSemanalHtml({
      clientName: 'Cliente <Demo>',
      logoDataUrl: null,
      rangeLabel: 'x',
      slides: [slide()],
    });
    expect(html).toContain('Hola &amp; &lt;mundo&gt; 🚀');
    expect(html).not.toContain('<mundo>');
    expect(html).toContain('Cliente &lt;Demo&gt;');
    expect(html).toContain('#Demo #Parrilla');
    expect(html).toContain('Instagram · @cliente.demo');
    expect(html).toContain('Programado');
  });

  it('usa el logo si existe y el nombre si no; celular para verticales', () => {
    const withLogo = buildParrillaSemanalHtml({
      clientName: 'Cliente',
      logoDataUrl: 'data:image/png;base64,AAAA',
      rangeLabel: 'x',
      slides: [slide({ frame: 'phone', isVideo: true })],
    });
    expect(withLogo).toContain('class="client-logo"');
    expect(withLogo).toContain('class="phone"');
    expect(withLogo).not.toContain('class="client-name-big"');

    const noLogo = buildParrillaSemanalHtml({
      clientName: 'Cliente',
      logoDataUrl: null,
      rangeLabel: 'x',
      slides: [slide()],
    });
    expect(noLogo).toContain('class="client-name-big"');
    expect(noLogo).toContain('class="ig"');
  });

  it('singular en portada y letra más chica para textos largos', () => {
    const html = buildParrillaSemanalHtml({
      clientName: 'C',
      logoDataUrl: null,
      rangeLabel: 'x',
      slides: [slide()],
    });
    expect(html).toContain('1 publicación<');
    expect(captionFontSize(200)).toBeGreaterThan(captionFontSize(2000));
  });

  it('no repite hashtags que ya están en el copy', () => {
    expect(hashtagsNotInCaption('Nota #México #RadarMex', ['#México', '#radarmex', '#Finanzas', 'Extra'])).toEqual([
      '#Finanzas',
      '#Extra',
    ]);
    const html = buildParrillaSemanalHtml({
      clientName: 'C',
      logoDataUrl: null,
      rangeLabel: 'x',
      slides: [slide({ caption: 'Texto #Demo', hashtags: ['#Demo', '#Parrilla'] })],
    });
    expect(html).toContain('<p class="hashtags">#Parrilla</p>');
    expect(html.match(/#Demo/g)).toHaveLength(1);
  });
});
