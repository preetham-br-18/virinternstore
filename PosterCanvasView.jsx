import React, { useEffect, useRef, useState } from 'react';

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

function PosterArtworkSvg({ template }) {
  const width = Number(template.width) || 1080;
  const height = Number(template.height) || 1350;
  const style = template.backgroundStyle || 'editorial-navy';
  const accent = template.accentColor || '#d9b77d';
  const uid = React.useId().replace(/:/g, '');

  return (
    <svg
      className="poster-artwork-svg"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`g-ed-${uid}`} cx="85%" cy="16%" r="60%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`g-warm-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
          <stop offset="55%" stopColor={accent} stopOpacity="0.03" />
          <stop offset="100%" stopColor={accent} stopOpacity="0.2" />
        </linearGradient>
        <radialGradient id={`g-tech-${uid}`} cx="82%" cy="82%" r="55%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.24" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`g-fest-${uid}`} cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.26" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`g-sun-${uid}`} cx="50%" cy="10%" r="70%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>

      {style === 'editorial-navy' && (
        <>
          <rect width={width} height={height} fill={`url(#g-ed-${uid})`} />
          <circle
            cx={width * 0.88}
            cy={height * 0.18}
            r={width * 0.28}
            fill="none"
            stroke={hexToRgba(accent, 0.25)}
            strokeWidth="2"
          />
          <circle
            cx={width * 0.88}
            cy={height * 0.18}
            r={width * 0.4}
            fill="none"
            stroke={hexToRgba(accent, 0.14)}
            strokeWidth="2"
          />
          <rect
            x={width * 0.09}
            y={height * 0.76}
            width={width * 0.14}
            height="4"
            fill={hexToRgba(accent, 0.9)}
          />
        </>
      )}

      {style === 'gradient-warm' && (
        <>
          <rect width={width} height={height} fill={`url(#g-warm-${uid})`} />
          <circle
            cx={width * 0.9}
            cy={height * 0.82}
            r={width * 0.24}
            fill={hexToRgba(accent, 0.12)}
          />
        </>
      )}

      {style === 'minimal-light' && (
        <>
          <rect
            x={width * 0.05}
            y={height * 0.05}
            width={width * 0.9}
            height={height * 0.9}
            fill="none"
            stroke={hexToRgba(accent, 0.28)}
            strokeWidth="2"
          />
          <rect
            x={width * 0.44}
            y={height * 0.19}
            width={width * 0.12}
            height="4"
            fill={hexToRgba(accent, 0.8)}
          />
        </>
      )}

      {style === 'tech-grid' && (
        <>
          {Array.from({ length: Math.floor(width / 60) }).map((_, i) => (
            <line
              key={`vx-${i}`}
              x1={(i + 1) * 60}
              y1="0"
              x2={(i + 1) * 60}
              y2={height}
              stroke={hexToRgba(accent, 0.12)}
              strokeWidth="1.5"
            />
          ))}
          {Array.from({ length: Math.floor(height / 60) }).map((_, i) => (
            <line
              key={`hy-${i}`}
              x1="0"
              y1={(i + 1) * 60}
              x2={width}
              y2={(i + 1) * 60}
              stroke={hexToRgba(accent, 0.12)}
              strokeWidth="1.5"
            />
          ))}
          <rect width={width} height={height} fill={`url(#g-tech-${uid})`} />
        </>
      )}

      {style === 'festive-glow' && (
        <>
          <rect width={width} height={height} fill={`url(#g-fest-${uid})`} />
          <rect
            x={width * 0.055}
            y={height * 0.055}
            width={width * 0.89}
            height={height * 0.89}
            fill="none"
            stroke={hexToRgba(accent, 0.42)}
            strokeWidth="3"
          />
          <rect
            x={width * 0.07}
            y={height * 0.07}
            width={width * 0.86}
            height={height * 0.86}
            fill="none"
            stroke={hexToRgba(accent, 0.22)}
            strokeWidth="1.5"
          />
        </>
      )}

      {style === 'bold-split' && (
        <rect x={width * 0.64} y="0" width={width * 0.36} height={height} fill={accent} />
      )}

      {style === 'sunrise-gold' && (
        <>
          <rect width={width} height={height} fill={`url(#g-sun-${uid})`} />
          <line
            x1={width * 0.12}
            y1={height * 0.79}
            x2={width * 0.88}
            y2={height * 0.79}
            stroke={hexToRgba(accent, 0.45)}
            strokeWidth="3"
          />
        </>
      )}

      {style === 'modern-frame' && (
        <>
          <rect
            x={width * 0.055}
            y={height * 0.055}
            width={width * 0.89}
            height={height * 0.89}
            fill="none"
            stroke={hexToRgba(accent, 0.38)}
            strokeWidth="3"
          />
          <rect
            x={width * 0.055}
            y={height * 0.055}
            width={width * 0.89}
            height="8"
            fill={hexToRgba(accent, 0.85)}
          />
        </>
      )}
    </svg>
  );
}

export default function PosterCanvasView({
  template,
  maxWidth = 320,
  maxHeight = 420,
  interactive = false,
  selectedId = null,
  editingId = null,
  onSelectElement,
  onStartInlineEdit,
  onChangeInlineText,
  onFinishInlineEdit,
  onDragElement,
  onCommitDrag,
}) {
  const width = Number(template.width) || 1080;
  const height = Number(template.height) || 1350;
  const scale = Math.min(maxWidth / width, maxHeight / height);
  const scaledW = Math.max(80, Math.round(width * scale));
  const scaledH = Math.max(80, Math.round(height * scale));

  const dragRef = useRef(null);
  const inlineInputRef = useRef(null);
  const [draggingId, setDraggingId] = useState(null);

  useEffect(() => {
    if (editingId && inlineInputRef.current) {
      inlineInputRef.current.focus();
    }
  }, [editingId]);

  const handlePointerDown = (e, el) => {
    if (!interactive) return;
    if (editingId === el.id) return;
    if (e.button !== undefined && e.button !== 0) return;

    e.stopPropagation();
    onSelectElement?.(el.id);

    dragRef.current = {
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      originX: Number(el.x) || 0,
      originY: Number(el.y) || 0,
      elWidth: Number(el.width) || 80,
      moved: false,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  };

  const handlePointerMove = (e, el) => {
    if (!interactive || !dragRef.current || dragRef.current.id !== el.id) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragRef.current.moved = true;
      setDraggingId(el.id);
    }
    if (!dragRef.current.moved) return;

    const deltaXPct = (dx / scaledW) * 100;
    const deltaYPct = (dy / scaledH) * 100;
    const maxAllowedX = Math.max(3, 97 - dragRef.current.elWidth);
    const nextX = Math.max(3, Math.min(maxAllowedX, dragRef.current.originX + deltaXPct));
    const nextY = Math.max(3, Math.min(92, dragRef.current.originY + deltaYPct));
    onDragElement?.(el.id, Math.round(nextX * 10) / 10, Math.round(nextY * 10) / 10);
  };

  const handlePointerUp = (e, el) => {
    if (!interactive || !dragRef.current || dragRef.current.id !== el.id) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current = null;
    setDraggingId(null);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (wasMoved) {
      onCommitDrag?.();
    } else if (selectedId === el.id) {
      onStartInlineEdit?.(el.id);
    }
  };

  const elements = Array.isArray(template.elements) ? template.elements : [];

  return (
    <div
      className={`poster-stage-frame ${interactive ? 'interactive' : ''}`}
      style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
      onClick={() => {
        if (interactive) {
          onSelectElement?.(null);
          onFinishInlineEdit?.();
        }
      }}
    >
      <div
        className="poster-artboard"
        style={{
          width: `${width}px`,
          height: `${height}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          backgroundColor: template.backgroundColor || '#101c37',
        }}
      >
        {template.backgroundImageUrl && template.backgroundImageUrl.trim() && (
          <>
            <img
              src={template.backgroundImageUrl}
              alt=""
              className="poster-bg-image"
            />
            <div className="poster-bg-scrim" />
          </>
        )}

        <PosterArtworkSvg template={template} />

        {elements.map((el) => {
          const isSelected = interactive && selectedId === el.id;
          const isEditing = interactive && editingId === el.id;
          const isDragging = interactive && draggingId === el.id;

          return (
            <div
              key={el.id}
              className={`poster-el ${interactive ? 'interactive' : ''} ${
                isSelected ? 'selected' : ''
              } ${isDragging ? 'dragging' : ''}`}
              style={{
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: `${el.width}%`,
                fontSize: `${el.fontSize}px`,
                fontFamily: `"${el.fontFamily || 'Manrope'}", "Manrope", "DM Sans", sans-serif`,
                fontWeight: el.fontWeight || 700,
                color: el.color || '#ffffff',
                textAlign: el.align || 'left',
              }}
              onClick={(e) => {
                if (interactive) e.stopPropagation();
              }}
              onDoubleClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                onStartInlineEdit?.(el.id);
              }}
              onPointerDown={(e) => handlePointerDown(e, el)}
              onPointerMove={(e) => handlePointerMove(e, el)}
              onPointerUp={(e) => handlePointerUp(e, el)}
            >
              {isEditing ? (
                <textarea
                  ref={inlineInputRef}
                  className="poster-inline-textarea"
                  value={el.text}
                  rows={Math.max(1, String(el.text || '').split('\n').length)}
                  onChange={(e) => onChangeInlineText?.(el.id, e.target.value)}
                  onBlur={() => onFinishInlineEdit?.()}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      onFinishInlineEdit?.();
                    }
                  }}
                  style={{
                    fontSize: `${el.fontSize}px`,
                    fontFamily: `"${el.fontFamily || 'Manrope'}", "Manrope", "DM Sans", sans-serif`,
                    fontWeight: el.fontWeight || 700,
                    color: el.color || '#ffffff',
                    textAlign: el.align || 'left',
                  }}
                />
              ) : (
                <div className="poster-el-text">
                  {el.text || (interactive ? 'Double-click to type' : '')}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
