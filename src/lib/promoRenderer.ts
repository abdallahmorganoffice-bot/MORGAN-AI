import { ASPECT_RATIO_SPECS, PROMO_THEMES } from '../shared/promo';
import type { PromoAspectRatio, PromoThemeId, PromoVideoScene } from '../shared/types';

export interface AdRenderOptions {
  aspectRatio: PromoAspectRatio;
  themeId: PromoThemeId;
  direction: 'rtl' | 'ltr';
  badgeText: string;
  headline: string;
  subtitle: string;
  offerText: string;
  ctaText: string;
  footerUrl: string;
  backgroundImage?: HTMLImageElement | null;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  themeId: PromoThemeId,
  phase = 0,
  bgImage?: HTMLImageElement | null,
) {
  const theme = PROMO_THEMES[themeId] || PROMO_THEMES.royal_blue;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (bgImage) {
    const imgRatio = bgImage.width / Math.max(1, bgImage.height);
    const boxRatio = w / Math.max(1, h);
    let dw = w;
    let dh = h;
    let dx = 0;
    let dy = 0;
    if (imgRatio > boxRatio) {
      dw = h * imgRatio;
      dx = (w - dw) / 2;
    } else {
      dh = w / imgRatio;
      dy = (h - dh) / 2;
    }
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.drawImage(bgImage, dx, dy, dw, dh);
    ctx.restore();

    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, 'rgba(9, 13, 28, 0.58)');
    veil.addColorStop(1, 'rgba(9, 13, 28, 0.82)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle geometric editorial accents
  ctx.save();
  const shiftX = Math.sin(phase * Math.PI * 2) * (w * 0.03);
  const shiftY = Math.cos(phase * Math.PI * 2) * (h * 0.02);
  ctx.fillStyle = theme.accentSoft;
  ctx.beginPath();
  ctx.arc(w * 0.88 + shiftX, h * 0.16 + shiftY, Math.min(w, h) * 0.34, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(w * 0.1 - shiftX, h * 0.9 - shiftY, Math.min(w, h) * 0.28, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = theme.accentSoft;
  ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.002);
  const step = Math.min(w, h) * 0.09;
  for (let gx = step; gx < w; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAdCreative(canvas: HTMLCanvasElement, opts: AdRenderOptions): void {
  const spec = ASPECT_RATIO_SPECS[opts.aspectRatio] || ASPECT_RATIO_SPECS['1:1'];
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = spec.width;
  const h = spec.height;
  const theme = PROMO_THEMES[opts.themeId] || PROMO_THEMES.royal_blue;
  const isRtl = opts.direction === 'rtl';
  const padX = Math.round(w * 0.085);
  const padY = Math.round(h * 0.09);
  const maxW = w - padX * 2;
  const anchorX = isRtl ? w - padX : padX;

  drawBackdrop(ctx, w, h, opts.themeId, 0.12, opts.backgroundImage);

  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.textBaseline = 'top';

  const baseScale = Math.min(w, h);

  // Brand Header Row
  const brandFont = Math.round(baseScale * 0.036);
  ctx.font = `700 ${brandFont}px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif`;
  ctx.fillStyle = theme.textPrimary;
  ctx.fillText('MORGAN AI', anchorX, padY);

  // Accent bar beside brand
  const barW = Math.round(baseScale * 0.09);
  const barH = Math.max(4, Math.round(baseScale * 0.006));
  ctx.fillStyle = theme.accent;
  ctx.fillRect(isRtl ? anchorX - barW : anchorX, padY + brandFont + 10, barW, barH);

  // Optional badge pill at opposite top corner
  let y = padY + brandFont + barH + Math.round(h * 0.09);
  if (opts.badgeText.trim()) {
    const bFont = Math.round(baseScale * 0.024);
    ctx.font = `600 ${bFont}px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif`;
    const bw = Math.min(maxW * 0.65, ctx.measureText(opts.badgeText.trim()).width + bFont * 2);
    const bh = Math.round(bFont * 2.1);
    const bx = isRtl ? anchorX - bw : anchorX;
    roundRectPath(ctx, bx, y, bw, bh, bh / 2);
    ctx.fillStyle = theme.badgeBg;
    ctx.fill();
    ctx.fillStyle = theme.badgeText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.badgeText.trim(), bx + bw / 2, y + bh / 2 + 1);
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.textBaseline = 'top';
    y += bh + Math.round(h * 0.04);
  }

  // Headline
  const hFont = Math.round(opts.aspectRatio === '9:16' ? w * 0.09 : baseScale * 0.082);
  ctx.font = `800 ${hFont}px "IBM Plex Sans Arabic", "Space Grotesk", "Inter", system-ui, sans-serif`;
  ctx.fillStyle = theme.textPrimary;
  const hLines = wrapTextLines(ctx, opts.headline, maxW, 3);
  for (const line of hLines) {
    ctx.fillText(line, anchorX, y);
    y += Math.round(hFont * 1.24);
  }

  // Subtitle
  if (opts.subtitle.trim()) {
    y += Math.round(h * 0.018);
    const sFont = Math.round(opts.aspectRatio === '9:16' ? w * 0.044 : baseScale * 0.036);
    ctx.font = `400 ${sFont}px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif`;
    ctx.fillStyle = theme.textSecondary;
    const sLines = wrapTextLines(ctx, opts.subtitle, maxW, 3);
    for (const line of sLines) {
      ctx.fillText(line, anchorX, y);
      y += Math.round(sFont * 1.42);
    }
  }

  // Offer highlight strip
  if (opts.offerText.trim()) {
    y += Math.round(h * 0.03);
    const oFont = Math.round(baseScale * 0.028);
    ctx.font = `600 ${oFont}px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif`;
    const ow = Math.min(maxW, ctx.measureText(opts.offerText.trim()).width + oFont * 2.2);
    const oh = Math.round(oFont * 2.2);
    const ox = isRtl ? anchorX - ow : anchorX;
    roundRectPath(ctx, ox, y, ow, oh, 14);
    ctx.fillStyle = theme.accentSoft;
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.offerText.trim(), ox + ow / 2, y + oh / 2 + 1);
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.textBaseline = 'top';
  }

  // Footer: CTA + URL
  const footerY = h - padY - Math.round(baseScale * 0.09);
  if (opts.ctaText.trim()) {
    const cFont = Math.round(baseScale * 0.032);
    ctx.font = `700 ${cFont}px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif`;
    const cw = Math.min(maxW * 0.68, ctx.measureText(opts.ctaText.trim()).width + cFont * 2.8);
    const ch = Math.round(cFont * 2.35);
    const cx = isRtl ? anchorX - cw : anchorX;
    roundRectPath(ctx, cx, footerY, cw, ch, 14);
    ctx.fillStyle = theme.ctaBg;
    ctx.fill();
    ctx.fillStyle = theme.ctaText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.ctaText.trim(), cx + cw / 2, footerY + ch / 2 + 1);
  }

  if (opts.footerUrl.trim()) {
    const uFont = Math.round(baseScale * 0.024);
    ctx.font = `500 ${uFont}px "JetBrains Mono", monospace`;
    ctx.fillStyle = theme.textSecondary;
    ctx.textAlign = isRtl ? 'left' : 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.footerUrl.trim(), isRtl ? padX : w - padX, footerY + Math.round(baseScale * 0.038));
  }

  // Outer fine frame
  ctx.strokeStyle = theme.accentSoft;
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, w - 36, h - 36);
}

export interface VideoRenderOptions {
  aspectRatio: '16:9' | '9:16' | '1:1';
  themeId: PromoThemeId;
  direction: 'rtl' | 'ltr';
  brandLabel: string;
  ctaUrl: string;
  scenes: PromoVideoScene[];
  includeAudio: boolean;
  backgroundImage?: HTMLImageElement | null;
}

export function drawVideoFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: VideoRenderOptions,
  elapsedSec: number,
  totalSec: number,
): void {
  const theme = PROMO_THEMES[opts.themeId] || PROMO_THEMES.royal_blue;
  const isRtl = opts.direction === 'rtl';
  const phase = totalSec > 0 ? elapsedSec / totalSec : 0;

  drawBackdrop(ctx, w, h, opts.themeId, phase, opts.backgroundImage);

  // Locate active scene
  let acc = 0;
  let active = opts.scenes[opts.scenes.length - 1];
  let sceneElapsed = 0;
  let sceneIndex = Math.max(0, opts.scenes.length - 1);
  for (let i = 0; i < opts.scenes.length; i += 1) {
    const s = opts.scenes[i];
    if (elapsedSec < acc + s.durationSec) {
      active = s;
      sceneElapsed = elapsedSec - acc;
      sceneIndex = i;
      break;
    }
    acc += s.durationSec;
  }

  const fadeIn = Math.min(1, sceneElapsed / 0.45);
  const fadeOut = Math.min(1, (active.durationSec - sceneElapsed) / 0.35);
  const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
  const slideOffset = (1 - fadeIn) * 34;

  const baseScale = Math.min(w, h);
  const padX = Math.round(w * 0.09);

  // Top bar: brand & scene counter
  ctx.save();
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textBaseline = 'top';
  const bFont = Math.round(baseScale * 0.036);
  ctx.font = `700 ${bFont}px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillText(opts.brandLabel || 'MORGAN AI', isRtl ? w - padX : padX, Math.round(h * 0.07));

  ctx.textAlign = isRtl ? 'left' : 'right';
  ctx.font = `600 ${Math.round(baseScale * 0.025)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = theme.accent;
  ctx.fillText(`${sceneIndex + 1} / ${opts.scenes.length}`, isRtl ? padX : w - padX, Math.round(h * 0.078));
  ctx.restore();

  // Centered animated scene copy
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const hFont = Math.round(opts.aspectRatio === '9:16' ? w * 0.088 : baseScale * 0.082);
  ctx.font = `800 ${hFont}px "IBM Plex Sans Arabic", "Space Grotesk", "Inter", system-ui, sans-serif`;
  ctx.fillStyle = theme.textPrimary;
  const maxW = w - padX * 2;
  const hLines = wrapTextLines(ctx, active.headline, maxW, 3);
  const centerY = h * 0.46 + slideOffset;
  let lineY = centerY - ((hLines.length - 1) * hFont * 1.25) / 2;
  for (const line of hLines) {
    ctx.fillText(line, w / 2, lineY);
    lineY += hFont * 1.25;
  }

  if (active.subline.trim()) {
    const sFont = Math.round(opts.aspectRatio === '9:16' ? w * 0.044 : baseScale * 0.036);
    ctx.font = `400 ${sFont}px "IBM Plex Sans Arabic", "Inter", system-ui, sans-serif`;
    ctx.fillStyle = theme.textSecondary;
    const sLines = wrapTextLines(ctx, active.subline, maxW * 0.92, 3);
    let sy = lineY + baseScale * 0.035;
    for (const sl of sLines) {
      ctx.fillText(sl, w / 2, sy);
      sy += sFont * 1.4;
    }
  }
  ctx.restore();

  // Bottom progress bar + URL
  const barH = Math.max(6, Math.round(h * 0.01));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, h - barH, w, barH);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, h - barH, w * Math.min(1, phase), barH);

  ctx.save();
  ctx.font = `500 ${Math.round(baseScale * 0.025)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = theme.textSecondary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(opts.ctaUrl || 'morgan-ai.global', w / 2, h - barH - Math.round(h * 0.04));
  ctx.restore();
}

export async function renderFreePromoVideo(
  opts: VideoRenderOptions,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; url: string; mimeType: string; durationSec: number }> {
  const spec = ASPECT_RATIO_SPECS[opts.aspectRatio] || ASPECT_RATIO_SPECS['16:9'];
  // Keep free browser render crisp and fast
  const scale = spec.width > 960 || spec.height > 960 ? 0.75 : 1;
  const w = Math.round((spec.width * scale) / 2) * 2;
  const h = Math.round((spec.height * scale) / 2) * 2;
  const totalSec = opts.scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D is not supported in this browser.');
  }

  const stream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;

  if (opts.includeAudio && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(0.08, audioCtx.currentTime + 0.6);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime + Math.max(0.8, totalSec - 0.8));
      gain.gain.linearRampToValueAtTime(0.001, audioCtx.currentTime + totalSec);
      gain.connect(dest);

      // Gentle ambient chord
      [220, 277.18, 329.63, 440].forEach((freq, idx) => {
        if (!audioCtx) return;
        const osc = audioCtx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        const subGain = audioCtx.createGain();
        subGain.gain.value = idx === 0 ? 0.35 : 0.16;
        osc.connect(subGain);
        subGain.connect(gain);
        osc.start();
        osc.stop(audioCtx.currentTime + totalSec + 0.1);
      });

      dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    } catch {
      // Proceed silently if browser blocks Web Audio without gesture
    }
  }

  const preferredMime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || 'video/webm';

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser. Use a modern Chromium/Firefox browser.');
  }

  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond: 2_800_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: preferredMime.split(';')[0] || 'video/webm' });
      resolve(blob);
    };
    recorder.onerror = () => reject(new Error('Video recording failed.'));
  });

  recorder.start(250);
  const startedAt = performance.now();

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsedSec = (performance.now() - startedAt) / 1000;
      drawVideoFrame(ctx, w, h, opts, Math.min(elapsedSec, totalSec), totalSec);
      onProgress?.(Math.min(100, Math.round((elapsedSec / totalSec) * 100)));
      if (elapsedSec >= totalSec) {
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  });

  recorder.stop();
  const blob = await done;
  stream.getTracks().forEach((t) => t.stop());
  if (audioCtx) {
    audioCtx.close().catch(() => {});
  }

  const url = URL.createObjectURL(blob);
  return {
    blob,
    url,
    mimeType: blob.type || 'video/webm',
    durationSec: totalSec,
  };
}
