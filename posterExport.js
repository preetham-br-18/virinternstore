function hexToRgba(hex, alpha) {
  const clean = String(hex || '#d9b77d').replace('#', '').trim();
  let r = 217;
  let g = 183;
  let b = 125;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16) || r;
    g = parseInt(clean[1] + clean[1], 16) || g;
    b = parseInt(clean[2] + clean[2], 16) || b;
  } else if (clean.length >= 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
      r = 217;
      g = 183;
      b = 125;
    }
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawCoverImage(ctx, img, width, height) {
  const scale = Math.max(width / img.width, height / img.height);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const offsetX = (width - drawW) / 2;
  const offsetY = (height - drawH) / 2;
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (src.startsWith('http://') || src.startsWith('https://')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load background image for export.'));
    img.src = src;
  });
}

function drawBackgroundStyle(ctx, width, height, tpl) {
  const style = tpl.backgroundStyle || 'editorial-navy';
  const accent = tpl.accentColor || '#d9b77d';

  ctx.save();
  if (style === 'editorial-navy') {
    const grad = ctx.createRadialGradient(
      width * 0.85,
      height * 0.16,
      width * 0.05,
      width * 0.85,
      height * 0.16,
      width * 0.65
    );
    grad.addColorStop(0, hexToRgba(accent, 0.2));
    grad.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = hexToRgba(accent, 0.25);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width * 0.88, height * 0.18, width * 0.28, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = hexToRgba(accent, 0.14);
    ctx.beginPath();
    ctx.arc(width * 0.88, height * 0.18, width * 0.4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = hexToRgba(accent, 0.9);
    ctx.fillRect(width * 0.09, height * 0.76, width * 0.14, 4);
  } else if (style === 'gradient-warm') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, hexToRgba(accent, 0.22));
    grad.addColorStop(0.55, hexToRgba(accent, 0.03));
    grad.addColorStop(1, hexToRgba(accent, 0.2));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = hexToRgba(accent, 0.12);
    ctx.beginPath();
    ctx.arc(width * 0.9, height * 0.82, width * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'minimal-light') {
    ctx.strokeStyle = hexToRgba(accent, 0.28);
    ctx.lineWidth = 2;
    ctx.strokeRect(width * 0.05, height * 0.05, width * 0.9, height * 0.9);
    ctx.fillStyle = hexToRgba(accent, 0.8);
    ctx.fillRect(width * 0.44, height * 0.19, width * 0.12, 4);
  } else if (style === 'tech-grid') {
    ctx.strokeStyle = hexToRgba(accent, 0.12);
    ctx.lineWidth = 1.5;
    const step = 60;
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(
      width * 0.82,
      height * 0.82,
      10,
      width * 0.82,
      height * 0.82,
      width * 0.55
    );
    glow.addColorStop(0, hexToRgba(accent, 0.24));
    glow.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  } else if (style === 'festive-glow') {
    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      width * 0.04,
      width * 0.5,
      height * 0.42,
      width * 0.62
    );
    glow.addColorStop(0, hexToRgba(accent, 0.26));
    glow.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = hexToRgba(accent, 0.42);
    ctx.lineWidth = 3;
    ctx.strokeRect(width * 0.055, height * 0.055, width * 0.89, height * 0.89);
    ctx.strokeStyle = hexToRgba(accent, 0.22);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(width * 0.07, height * 0.07, width * 0.86, height * 0.86);
  } else if (style === 'bold-split') {
    ctx.fillStyle = accent;
    ctx.fillRect(width * 0.64, 0, width * 0.36, height);
  } else if (style === 'sunrise-gold') {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.1,
      20,
      width * 0.5,
      height * 0.1,
      width * 0.72
    );
    grad.addColorStop(0, hexToRgba(accent, 0.28));
    grad.addColorStop(1, hexToRgba(accent, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = hexToRgba(accent, 0.45);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width * 0.12, height * 0.79);
    ctx.lineTo(width * 0.88, height * 0.79);
    ctx.stroke();
  } else if (style === 'modern-frame') {
    ctx.strokeStyle = hexToRgba(accent, 0.38);
    ctx.lineWidth = 3;
    ctx.strokeRect(width * 0.055, height * 0.055, width * 0.89, height * 0.89);
    ctx.fillStyle = hexToRgba(accent, 0.85);
    ctx.fillRect(width * 0.055, height * 0.055, width * 0.89, 8);
  }
  ctx.restore();
}

function wrapParagraph(ctx, paragraph, maxWidth) {
  if (!paragraph) return [''];
  const words = paragraph.split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-break ultra-long token without overflow
        let slice = '';
        for (const ch of word) {
          if (ctx.measureText(slice + ch).width > maxWidth && slice) {
            lines.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        current = slice;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportPosterImage(template, format = 'png') {
  const width = Number(template.width) || 1080;
  const height = Number(template.height) || 1350;

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available in this browser.');
  }

  // 1. Solid base background
  ctx.fillStyle = template.backgroundColor || '#101c37';
  ctx.fillRect(0, 0, width, height);

  // 2. Optional uploaded / URL background image
  if (template.backgroundImageUrl && template.backgroundImageUrl.trim()) {
    try {
      const img = await loadImage(template.backgroundImageUrl.trim());
      drawCoverImage(ctx, img, width, height);
      ctx.fillStyle = 'rgba(10, 18, 36, 0.34)';
      ctx.fillRect(0, 0, width, height);
    } catch {
      // Fall back gracefully to solid background + artwork if remote image blocks CORS
    }
  }

  // 3. Geometric / accent style layer
  drawBackgroundStyle(ctx, width, height, template);

  // 4. Text elements (cleanly wrapped & bounded inside canvas)
  const elements = Array.isArray(template.elements) ? template.elements : [];
  for (const el of elements) {
    const text = String(el.text || '');
    if (!text.trim()) continue;

    const fontSize = Math.max(12, Math.min(180, Number(el.fontSize) || 32));
    const fontWeight = Number(el.fontWeight) || 600;
    const fontFamily = el.fontFamily || 'Manrope';
    const align = ['left', 'center', 'right'].includes(el.align) ? el.align : 'left';
    const boxX = (Math.max(0, Math.min(95, Number(el.x) || 0)) / 100) * width;
    const boxY = (Math.max(0, Math.min(96, Number(el.y) || 0)) / 100) * height;
    const boxW = (Math.max(10, Math.min(100, Number(el.width) || 80)) / 100) * width;

    ctx.save();
    ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", "Manrope", "DM Sans", sans-serif`;
    ctx.fillStyle = el.color || '#ffffff';
    ctx.textBaseline = 'top';
    ctx.textAlign = align;

    const lineHeight = fontSize * 1.2;
    const anchorX =
      align === 'center'
        ? boxX + boxW / 2
        : align === 'right'
        ? boxX + boxW
        : boxX;

    const paragraphs = text.split('\n');
    let cursorY = boxY;

    for (const para of paragraphs) {
      const wrapped = wrapParagraph(ctx, para, boxW);
      for (const line of wrapped) {
        if (cursorY + lineHeight <= height - 8) {
          ctx.fillText(line, anchorX, cursorY);
        }
        cursorY += lineHeight;
      }
    }
    ctx.restore();
  }

  const ext = format === 'jpg' ? 'jpg' : 'png';
  const mime = ext === 'jpg' ? 'image/jpeg' : 'image/png';
  const quality = ext === 'jpg' ? 0.95 : 1.0;

  const slugName = String(template.title || 'virintern-poster')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'virintern-poster';
  const filename = `${slugName}-${width}x${height}.${ext}`;

  await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          try {
            const fallbackUrl = canvas.toDataURL(mime, quality);
            const a = document.createElement('a');
            a.href = fallbackUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            resolve();
          } catch (err) {
            reject(err);
          }
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        resolve();
      },
      mime,
      quality
    );
  });
}
