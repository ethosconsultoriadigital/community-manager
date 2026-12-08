export type SlideStatusTone = 'pending' | 'approved' | 'scheduled' | 'published' | 'failed';

export type ParrillaSlideView = {
  /** «Lunes 7 de diciembre de 2026» */
  dateLabel: string;
  /** «10:30 a. m.» */
  timeLabel: string;
  /** Nombre visible en la barra del mockup (usuario de la red o nombre del cliente) */
  handle: string;
  caption: string;
  hashtags: string[];
  /** «Instagram · @cuenta» */
  networks: string[];
  statusLabel: string;
  statusTone: SlideStatusTone;
  /** data URL ya comprimida, o null si no hay vista previa */
  imageDataUrl: string | null;
  isVideo: boolean;
  /** Mockup: publicación de Instagram o celular (vertical / Reel) */
  frame: 'instagram' | 'phone';
  /** ancho/alto de la imagen para el marco de Instagram (entre 0.8 y 1.91) */
  aspect: number;
  formatLabel: string;
};

export type ParrillaSemanalInput = {
  clientName: string;
  /** data URL del logo del cliente, o null */
  logoDataUrl: string | null;
  rangeLabel: string;
  slides: ParrillaSlideView[];
};

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Hashtags que todavía no aparecen escritos en el copy (para no repetirlos). */
export function hashtagsNotInCaption(caption: string, hashtags: string[]): string[] {
  const present = new Set(
    (caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((tag) => tag.toLocaleLowerCase('es')),
  );
  const seen = new Set<string>();
  return hashtags
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
    .filter((tag) => {
      const key = tag.toLocaleLowerCase('es');
      if (present.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Tamaño de letra del copy según su largo, para que siempre quepa en la página. */
export function captionFontSize(length: number): number {
  if (length <= 450) return 14;
  if (length <= 800) return 12.5;
  if (length <= 1300) return 11.5;
  if (length <= 1800) return 10.5;
  if (length <= 2600) return 9.5;
  return 8.5;
}

const ICON_HEART =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#262626" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.4 4.8 6.6 4.8c1.9 0 3.5 1 4.4 2.5.9-1.5 2.5-2.5 4.4-2.5 3.2 0 5.1 3.2 3.9 6.5-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>';
const ICON_COMMENT =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#262626" stroke-width="1.8" stroke-linejoin="round"><path d="M20.5 11.7c0 4.3-3.9 7.7-8.7 7.7-1.1 0-2.1-.2-3.1-.5L4 20.3l1.4-3.8c-1.3-1.3-2-2.9-2-4.8 0-4.3 3.9-7.7 8.7-7.7s8.4 3.4 8.4 7.7z"/></svg>';
const ICON_SHARE =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#262626" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M21 3.5 10.2 14"/><path d="M21 3.5 14.5 20.5l-4.3-6.5L3.7 9.7 21 3.5z"/></svg>';
const ICON_SAVE =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#262626" stroke-width="1.8" stroke-linejoin="round"><path d="M6 3.8h12v16.4l-6-4.6-6 4.6V3.8z"/></svg>';
const ICON_PLAY =
  '<svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,.45)"/><path d="M9.5 7.6v8.8l7-4.4-7-4.4z" fill="#fff"/></svg>';

function initial(text: string): string {
  const letter = text.replace(/^@/, '').trim().charAt(0);
  return escapeHtml((letter || '·').toUpperCase());
}

function mediaInner(slide: ParrillaSlideView): string {
  if (slide.imageDataUrl) {
    const badge = slide.isVideo ? `<span class="play">${ICON_PLAY}</span>` : '';
    return `<img src="${slide.imageDataUrl}" alt="" />${badge}`;
  }
  const label = slide.isVideo ? 'Video' : slide.formatLabel === 'Texto' ? 'Solo texto' : 'Sin vista previa';
  return `<span class="placeholder">${escapeHtml(label)}</span>`;
}

function instagramMock(slide: ParrillaSlideView, logoDataUrl: string | null): string {
  const avatar = logoDataUrl
    ? `<span class="avatar"><img src="${logoDataUrl}" alt="" /></span>`
    : `<span class="avatar avatar-letter">${initial(slide.handle)}</span>`;
  return `
    <div class="ig">
      <div class="ig-head">
        ${avatar}
        <span class="ig-handle">${escapeHtml(slide.handle)}</span>
        <span class="ig-dots">···</span>
      </div>
      <div class="ig-media" style="aspect-ratio:${slide.aspect.toFixed(3)}">${mediaInner(slide)}</div>
      <div class="ig-actions">
        <span class="ig-left">${ICON_HEART}${ICON_COMMENT}${ICON_SHARE}</span>
        <span>${ICON_SAVE}</span>
      </div>
      <div class="ig-lines"><i style="width:38%"></i><i style="width:82%"></i></div>
    </div>`;
}

function phoneMock(slide: ParrillaSlideView): string {
  return `
    <div class="phone">
      <div class="phone-screen">${mediaInner(slide)}</div>
      <span class="phone-notch"></span>
    </div>`;
}

function slidePage(
  slide: ParrillaSlideView,
  index: number,
  total: number,
  input: ParrillaSemanalInput,
): string {
  const logo = input.logoDataUrl
    ? `<img class="client-logo" src="${input.logoDataUrl}" alt="${escapeHtml(input.clientName)}" />`
    : `<div class="client-name-big">${escapeHtml(input.clientName)}</div>`;
  const caption = slide.caption.trim() || 'Sin texto';
  const extraTags = hashtagsNotInCaption(caption, slide.hashtags);
  const hashtags = extraTags.length
    ? `<p class="hashtags">${escapeHtml(extraTags.join(' '))}</p>`
    : '';
  const networks = slide.networks.length
    ? slide.networks.map((n) => `<span class="chip">${escapeHtml(n)}</span>`).join('')
    : '<span class="chip">Sin redes</span>';
  // Cada salto de línea ocupa una línea completa aunque tenga pocos caracteres.
  const newlines = (caption.match(/\n/g) ?? []).length;
  const size = captionFontSize(caption.length + extraTags.join(' ').length + newlines * 45);

  return `
  <section class="page slide">
    <header class="slide-top">
      <h2 class="date">${escapeHtml(slide.dateLabel)}</h2>
      <p class="time">${escapeHtml(slide.timeLabel)}</p>
    </header>
    <div class="slide-main">
      <div class="col-left">${logo}</div>
      <div class="col-center">${slide.frame === 'phone' ? phoneMock(slide) : instagramMock(slide, input.logoDataUrl)}</div>
      <div class="col-right">
        <div class="meta">
          <span class="chip status status-${slide.statusTone}">${escapeHtml(slide.statusLabel)}</span>
          <span class="chip">${escapeHtml(slide.formatLabel)}</span>
        </div>
        <div class="copy" style="font-size:${size}px">
          <p class="caption">${escapeHtml(caption)}</p>
          ${hashtags}
        </div>
        <div class="meta networks">${networks}</div>
      </div>
    </div>
    <footer class="slide-foot">${escapeHtml(input.clientName)} · ${index} / ${total}</footer>
  </section>`;
}

const FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&family=Noto+Sans:wght@400;600&family=Noto+Serif:wght@400;600&display=swap';

/** HTML 16:9 (1280×720 px) listo para Chromium → PDF. */
export function buildParrillaSemanalHtml(input: ParrillaSemanalInput): string {
  const cover = `
  <section class="page cover">
    ${input.logoDataUrl ? `<img class="cover-logo" src="${input.logoDataUrl}" alt="${escapeHtml(input.clientName)}" />` : ''}
    <p class="cover-client">${escapeHtml(input.clientName)}</p>
    <h1>PARRILLA DE CONTENIDO</h1>
    <span class="rule"></span>
    <p class="cover-range">${escapeHtml(input.rangeLabel)}</p>
    <p class="cover-count">${input.slides.length === 1 ? '1 publicación' : `${input.slides.length} publicaciones`}</p>
    <p class="cover-credit">Preparado con Community Manager Automático · Ethos Consultoría Digital</p>
  </section>`;

  const pages = input.slides
    .map((slide, i) => slidePage(slide, i + 1, input.slides.length, input))
    .join('\n');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Parrilla de contenido — ${escapeHtml(input.clientName)}</title>
  <link rel="stylesheet" href="${FONTS_URL}" />
  <style>
    @page { size: 1280px 720px; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      font-family: "Noto Sans", "Segoe UI", system-ui, Arial, "Noto Color Emoji", sans-serif;
      color: #3b3b3b;
      background: #ececec;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      width: 1280px;
      height: 720px;
      overflow: hidden;
      position: relative;
      background: #ececec;
      page-break-after: always;
      break-after: page;
    }
    .page:last-child { page-break-after: auto; break-after: auto; }
    .serif { font-family: "Noto Serif", Georgia, "Times New Roman", serif; }

    /* Portada */
    .cover { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
    .cover-logo { max-width: 260px; max-height: 150px; object-fit: contain; margin-bottom: 26px; }
    .cover-client { margin: 0 0 14px; font-size: 18px; letter-spacing: .14em; text-transform: uppercase; color: #6b6b6b; }
    .cover h1 {
      margin: 0; font-family: "Noto Serif", Georgia, serif; font-weight: 400;
      font-size: 60px; letter-spacing: .06em; color: #2f2f2f;
    }
    .rule { display: block; width: 90px; height: 2px; background: #9a9a9a; margin: 30px 0 26px; }
    .cover-range { margin: 0; font-family: "Noto Serif", Georgia, serif; font-size: 28px; color: #4a4a4a; }
    .cover-count { margin: 14px 0 0; font-size: 15px; color: #7a7a7a; }
    .cover-credit { position: absolute; bottom: 28px; left: 0; right: 0; margin: 0; font-size: 12px; color: #9a9a9a; }

    /* Página por publicación */
    .slide { padding: 34px 48px 30px; }
    .slide-top { height: 86px; }
    .date { margin: 0; font-family: "Noto Serif", Georgia, serif; font-weight: 400; font-size: 36px; color: #3a3a3a; line-height: 1.15; }
    .time { margin: 6px 0 0; font-size: 15px; color: #6f6f6f; }
    .slide-main {
      height: 540px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 340px minmax(0, 1fr);
      column-gap: 44px;
      align-items: center;
    }
    .col-left { min-width: 0; display: flex; align-items: center; justify-content: center; height: 100%; }
    .client-logo { max-width: 100%; max-height: 240px; object-fit: contain; }
    .client-name-big { font-family: "Noto Serif", Georgia, serif; font-size: 34px; text-align: center; color: #3a3a3a; line-height: 1.2; }
    .col-center { display: flex; align-items: center; justify-content: center; height: 100%; }
    .col-right { min-width: 0; width: 100%; padding-right: 12px; height: 100%; display: flex; flex-direction: column; justify-content: center; gap: 14px; max-width: 400px; }
    .copy { overflow: hidden; max-height: 450px; line-height: 1.5; color: #3a3a3a; overflow-wrap: anywhere; word-break: break-word; hyphens: auto; }
    .caption { margin: 0; max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; }
    .hashtags { margin: 12px 0 0; color: #5b6b82; overflow-wrap: anywhere; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px; max-width: 100%; }
    .networks .chip { max-width: 100%; overflow-wrap: anywhere; }
    .chip {
      display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11.5px;
      background: #fff; border: 1px solid #d9d9d9; color: #555;
    }
    .status-pending { background: #fff4d6; border-color: #ecd9a0; color: #7a5b00; }
    .status-approved { background: #e3f3e6; border-color: #b9dcc0; color: #25613a; }
    .status-scheduled { background: #e4edf8; border-color: #bccfe8; color: #2a4f80; }
    .status-published { background: #e8e8f0; border-color: #cbcbdc; color: #43435e; }
    .status-failed { background: #fbe5e3; border-color: #ecbab5; color: #8a2b22; }
    .slide-foot { position: absolute; right: 48px; bottom: 16px; font-size: 11px; color: #9a9a9a; }

    /* Mockup Instagram */
    .ig { width: 330px; background: #fff; border: 1px solid #dbdbdb; border-radius: 6px; overflow: hidden; box-shadow: 0 6px 18px rgba(0,0,0,.08); }
    .ig-head { display: flex; align-items: center; gap: 9px; padding: 9px 12px; }
    .avatar { width: 30px; height: 30px; border-radius: 50%; overflow: hidden; background: #e6e6e6; display: inline-flex; align-items: center; justify-content: center; border: 1px solid #e3e3e3; flex: none; }
    .avatar img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
    .avatar-letter { font-size: 13px; font-weight: 600; color: #666; }
    .ig-handle { font-size: 13px; font-weight: 600; color: #262626; flex: 1; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .ig-dots { font-size: 16px; color: #262626; letter-spacing: 1px; }
    .ig-media { position: relative; width: 100%; background: #f0f0f0; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    .ig-media img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ig-actions { display: flex; justify-content: space-between; align-items: center; padding: 9px 12px 4px; }
    .ig-left { display: inline-flex; gap: 14px; }
    .ig-lines { padding: 6px 12px 14px; display: flex; flex-direction: column; gap: 6px; }
    .ig-lines i { display: block; height: 7px; border-radius: 4px; background: #e8e8e8; }
    .placeholder { font-size: 14px; color: #8a8a8a; }
    .play { position: absolute; right: 10px; top: 10px; line-height: 0; }

    /* Mockup celular */
    .phone { position: relative; width: 306px; height: 540px; padding: 9px; background: #1e1e1e; border-radius: 38px; box-shadow: 0 8px 22px rgba(0,0,0,.18); }
    .phone-screen { position: relative; width: 100%; height: 100%; border-radius: 30px; overflow: hidden; background: #f0f0f0; display: flex; align-items: center; justify-content: center; }
    .phone-screen img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .phone-notch { position: absolute; top: 15px; left: 50%; transform: translateX(-50%); width: 74px; height: 17px; background: #1e1e1e; border-radius: 10px; }
    .phone .play { right: 14px; top: 38px; }
  </style>
</head>
<body>
  ${cover}
  ${pages}
  <script>
    // Reduce la letra del copy hasta que quepa completo (con hashtags) en su recuadro.
    function fitCopy() {
      document.querySelectorAll('.copy').forEach(function (el) {
        var size = parseFloat(el.style.fontSize) || 12;
        while (el.scrollHeight > el.clientHeight + 1 && size > 7) {
          size -= 0.5;
          el.style.fontSize = size + 'px';
        }
      });
    }
    if (document.fonts && document.fonts.ready) { document.fonts.ready.then(fitCopy); }
    window.addEventListener('load', fitCopy);
  </script>
</body>
</html>`;
}
