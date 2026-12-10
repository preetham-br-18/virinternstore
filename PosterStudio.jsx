import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  Eye,
  FolderCog,
  Image as ImageIcon,
  Layers,
  Palette,
  Plus,
  Redo2,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AUTHORIZED_ADMIN_UID } from './firebaseClient';
import PosterCanvasView from './PosterCanvasView';
import {
  BACKGROUND_STYLES,
  POSTER_CATEGORIES,
  POSTER_FONTS,
  POSTER_FORMATS,
  clonePosterTemplate,
  starterPosterTemplates,
} from './posterTemplates';
import { exportPosterImage } from './posterExport';

const QUICK_COLORS = [
  '#ffffff',
  '#17233e',
  '#d9b77d',
  '#fbbf24',
  '#38bdf8',
  '#f472b6',
  '#34d399',
  '#e2e8f0',
];

function compressPosterBgToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1080;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function findFreeSlotY(elements) {
  const candidates = [14, 30, 46, 62, 76, 86];
  for (const y of candidates) {
    const occupied = elements.some((el) => Math.abs(Number(el.y) - y) < 8);
    if (!occupied) return y;
  }
  return 48;
}

export default function PosterStudio({
  user,
  templates: firestoreTemplates = [],
  posterRulesMissing = false,
  onSeedStarterTemplates,
  onOpenManageTemplates,
}) {
  // Strict defense-in-depth guard inside PosterStudio component
  if (!user || user.uid !== AUTHORIZED_ADMIN_UID) {
    return (
      <div className="admin-panel">
        <div className="admin-denied-box" role="alert">
          <div className="admin-denied-head">
            <ShieldAlert size={20} />
            <strong>Unauthorized Admin</strong>
          </div>
          <p>
            Poster Studio is strictly restricted to the authorized VirIntern Store administrator.
          </p>
        </div>
      </div>
    );
  }

  return (
    <AdminPosterStudioWorkspace
      firestoreTemplates={firestoreTemplates}
      posterRulesMissing={posterRulesMissing}
      onSeedStarterTemplates={onSeedStarterTemplates}
      onOpenManageTemplates={onOpenManageTemplates}
    />
  );
}

function AdminPosterStudioWorkspace({
  firestoreTemplates,
  posterRulesMissing,
  onSeedStarterTemplates,
  onOpenManageTemplates,
}) {
  const activeFirestoreTemplates = useMemo(
    () => firestoreTemplates.filter((t) => !t.archived),
    [firestoreTemplates]
  );

  const templates =
    activeFirestoreTemplates.length > 0 ? activeFirestoreTemplates : starterPosterTemplates;

  // Gallery filters & preview modal
  const [activeCategory, setActiveCategory] = useState('All Templates');
  const [activeFormat, setActiveFormat] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewTemplate, setPreviewTemplate] = useState(null);
  const [finishedPreviewOpen, setFinishedPreviewOpen] = useState(false);

  // Active editor state + undo/redo stack
  const [originalTemplate, setOriginalTemplate] = useState(null);
  const [draft, setDraft] = useState(null);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [mobilePanelTab, setMobilePanelTab] = useState('text');
  const [exportingFormat, setExportingFormat] = useState('');
  const [studioNotice, setStudioNotice] = useState('');
  const [studioError, setStudioError] = useState('');

  // Stage container measurement for responsive scaling
  const stageBoxRef = useRef(null);
  const [stageBounds, setStageBounds] = useState({ width: 520, height: 600 });
  const dragSnapshotRef = useRef(null);

  useEffect(() => {
    if (!draft || !stageBoxRef.current) return;
    const node = stageBoxRef.current;
    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      const padW = window.innerWidth < 760 ? 24 : 52;
      const padH = window.innerWidth < 760 ? 24 : 44;
      setStageBounds({
        width: Math.max(240, rect.width - padW),
        height: Math.max(260, Math.min(640, rect.height - padH || 580)),
      });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(node);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [draft]);

  const categories = useMemo(() => {
    const extra = templates
      .map((t) => t.category)
      .filter((c) => c && !POSTER_CATEGORIES.includes(c));
    return ['All Templates', ...POSTER_CATEGORIES, ...Array.from(new Set(extra))];
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const matchCat = activeCategory === 'All Templates' || t.category === activeCategory;
      const matchFmt = activeFormat === 'all' || t.format === activeFormat;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q);
      return matchCat && matchFmt && matchSearch;
    });
  }, [templates, activeCategory, activeFormat, searchQuery]);

  const commitChange = (updater) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setPast((p) => [...p.slice(-39), clonePosterTemplate(prev)]);
      setFuture([]);
      return next;
    });
  };

  const openEditorWithTemplate = (tpl) => {
    const clean = clonePosterTemplate(tpl);
    setOriginalTemplate(clonePosterTemplate(tpl));
    setDraft(clean);
    setPast([]);
    setFuture([]);
    setSelectedId(clean.elements?.[0]?.id || null);
    setEditingId(null);
    setZoom(1);
    setPreviewTemplate(null);
    setFinishedPreviewOpen(false);
    setStudioNotice('');
    setStudioError('');
  };

  const handleUndo = () => {
    if (past.length === 0 || !draft) return;
    const previous = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [clonePosterTemplate(draft), ...f.slice(0, 39)]);
    setDraft(previous);
    setEditingId(null);
  };

  const handleRedo = () => {
    if (future.length === 0 || !draft) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-39), clonePosterTemplate(draft)]);
    setDraft(next);
    setEditingId(null);
  };

  const handleReset = () => {
    if (!originalTemplate) return;
    commitChange(() => clonePosterTemplate(originalTemplate));
    setSelectedId(originalTemplate.elements?.[0]?.id || null);
    setEditingId(null);
    setStudioNotice('Poster reset to original template.');
    setTimeout(() => setStudioNotice(''), 2600);
  };

  const selectedElement = useMemo(() => {
    if (!draft || !selectedId) return null;
    return draft.elements.find((el) => el.id === selectedId) || null;
  }, [draft, selectedId]);

  const updateElement = (id, patch, recordHistory = true) => {
    const apply = (prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === id ? { ...el, ...patch } : el)),
    });
    if (recordHistory) {
      commitChange(apply);
    } else {
      setDraft((prev) => (prev ? apply(prev) : prev));
    }
  };

  const handleDragElement = (id, nextX, nextY) => {
    setDraft((prev) => {
      if (!prev) return prev;
      if (!dragSnapshotRef.current) {
        dragSnapshotRef.current = clonePosterTemplate(prev);
      }
      return {
        ...prev,
        elements: prev.elements.map((el) =>
          el.id === id ? { ...el, x: nextX, y: nextY } : el
        ),
      };
    });
  };

  const handleCommitDrag = () => {
    if (dragSnapshotRef.current) {
      const snap = dragSnapshotRef.current;
      dragSnapshotRef.current = null;
      setPast((p) => [...p.slice(-39), snap]);
      setFuture([]);
    }
  };

  const handleAddTextElement = () => {
    if (!draft) return;
    if (draft.elements.length >= 20) {
      setStudioError('Maximum of 20 text layers reached for this poster.');
      return;
    }
    const newId = `text-${Date.now().toString(36)}`;
    const freeY = findFreeSlotY(draft.elements);
    const isLightBg = /^#f/i.test(draft.backgroundColor || '');
    const newEl = {
      id: newId,
      label: `Custom Text ${draft.elements.length + 1}`,
      text: 'Your custom text here',
      x: 10,
      y: freeY,
      width: 80,
      fontSize: 36,
      fontFamily: 'Manrope',
      fontWeight: 700,
      color: isLightBg ? '#17233e' : '#ffffff',
      align: 'left',
    };
    commitChange((prev) => ({
      ...prev,
      elements: [...prev.elements, newEl],
    }));
    setSelectedId(newId);
    setEditingId(newId);
  };

  const handleDeleteElement = (id) => {
    if (!draft) return;
    commitChange((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => el.id !== id),
    }));
    if (selectedId === id) {
      const remaining = draft.elements.filter((el) => el.id !== id);
      setSelectedId(remaining[0]?.id || null);
      setEditingId(null);
    }
  };

  const handleApplyColorScheme = (scheme) => {
    commitChange((prev) => ({
      ...prev,
      backgroundColor: scheme.backgroundColor,
      accentColor: scheme.accentColor,
      elements: prev.elements.map((el, idx) => {
        if (idx === 0 || el.id === 'eyebrow' || el.id === 'name') {
          return { ...el, color: scheme.accentColor };
        }
        return { ...el, color: scheme.textColor };
      }),
    }));
  };

  const handleCustomBgUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStudioError('');
    try {
      const dataUrl = await compressPosterBgToDataUrl(file);
      commitChange((prev) => ({ ...prev, backgroundImageUrl: dataUrl }));
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Background image upload failed.');
    }
  };

  const handleExport = async (fmt) => {
    if (!draft) return;
    setStudioError('');
    setStudioNotice('');
    setExportingFormat(fmt);
    setEditingId(null);
    try {
      await exportPosterImage(draft, fmt);
      setStudioNotice(`Downloaded high-resolution ${fmt.toUpperCase()} (${draft.width}×${draft.height}px).`);
      setTimeout(() => setStudioNotice(''), 3500);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setExportingFormat('');
    }
  };

  // Embedded Admin Template Picker View
  if (!draft) {
    return (
      <section className="admin-studio-embedded">
        <div className="admin-panel admin-studio-header-panel">
          <div>
            <h3>Admin Poster Studio</h3>
            <p>
              Select any template below to customize headings, descriptions, fonts, colors, and
              backgrounds on screen, preview the finished poster, and export in PNG or JPG.
            </p>
          </div>
          <div className="admin-actions-row">
            {firestoreTemplates.length === 0 && !posterRulesMissing && onSeedStarterTemplates && (
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={onSeedStarterTemplates}
              >
                <Plus size={15} /> Import 12 Starter Templates
              </button>
            )}
            {onOpenManageTemplates && (
              <button
                type="button"
                className="button button-dark"
                onClick={onOpenManageTemplates}
              >
                <FolderCog size={15} /> Manage Templates
              </button>
            )}
          </div>
        </div>

        <div className="admin-panel">
          <div className="studio-filter-bar">
            <div className="category-tabs" role="tablist" aria-label="Poster categories">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={activeCategory === cat ? 'active' : ''}
                  onClick={() => setActiveCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="studio-right-filters">
              <div className="studio-format-tabs" role="group" aria-label="Poster format">
                {[
                  { id: 'all', label: 'All sizes' },
                  { id: 'portrait', label: 'Portrait' },
                  { id: 'square', label: 'Square' },
                  { id: 'landscape', label: 'Landscape' },
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    className={activeFormat === fmt.id ? 'active' : ''}
                    onClick={() => setActiveFormat(fmt.id)}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              <label className="search-box">
                <Search size={16} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search templates"
                />
              </label>
            </div>
          </div>

          {filteredTemplates.length === 0 ? (
            <div className="empty-state">
              No templates match your filter. Try selecting another category or format.
            </div>
          ) : (
            <div className="poster-gallery-grid admin-poster-gallery-grid">
              {filteredTemplates.map((tpl) => {
                const fmtMeta = POSTER_FORMATS[tpl.format] || POSTER_FORMATS.portrait;
                return (
                  <article key={tpl.id} className="poster-tpl-card">
                    <div
                      className="poster-tpl-thumb"
                      onClick={() => setPreviewTemplate(clonePosterTemplate(tpl))}
                    >
                      <PosterCanvasView template={tpl} maxWidth={230} maxHeight={255} />
                      <div className="poster-tpl-hover-cta">
                        <Eye size={15} /> Preview
                      </div>
                    </div>
                    <div className="poster-tpl-body">
                      <div className="poster-tpl-meta">
                        {tpl.category} · {fmtMeta.shortLabel} · {tpl.width}×{tpl.height}
                      </div>
                      <h3>{tpl.title}</h3>
                      <div className="poster-tpl-actions">
                        <button
                          type="button"
                          className="studio-btn-ghost"
                          onClick={() => setPreviewTemplate(clonePosterTemplate(tpl))}
                        >
                          <Eye size={14} /> Preview
                        </button>
                        <button
                          type="button"
                          className="button button-dark studio-btn-sm"
                          onClick={() => openEditorWithTemplate(tpl)}
                        >
                          Edit Poster <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {previewTemplate && (
          <div className="checkout-backdrop" onClick={() => setPreviewTemplate(null)}>
            <div className="poster-preview-modal" onClick={(e) => e.stopPropagation()}>
              <div className="poster-preview-head">
                <div>
                  <div className="eyebrow dark-eyebrow">{previewTemplate.category.toUpperCase()}</div>
                  <h2>{previewTemplate.title}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTemplate(null)}
                  aria-label="Close preview"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="poster-preview-grid">
                <div className="poster-preview-stage">
                  <PosterCanvasView template={previewTemplate} maxWidth={360} maxHeight={430} />
                </div>

                <div className="poster-preview-info">
                  <div className="poster-spec-line">
                    <span>Format</span>
                    <strong>
                      {POSTER_FORMATS[previewTemplate.format]?.label || previewTemplate.format} (
                      {previewTemplate.width}×{previewTemplate.height}px)
                    </strong>
                  </div>
                  <div className="poster-spec-line">
                    <span>Editable text layers</span>
                    <strong>{previewTemplate.elements.length} fields</strong>
                  </div>

                  {previewTemplate.colorSchemes?.length > 0 && (
                    <div className="poster-preview-schemes">
                      <span>Try color combination</span>
                      <div className="poster-scheme-list">
                        {previewTemplate.colorSchemes.map((scheme) => (
                          <button
                            key={scheme.name}
                            type="button"
                            className="poster-scheme-btn"
                            onClick={() =>
                              setPreviewTemplate((prev) => ({
                                ...prev,
                                backgroundColor: scheme.backgroundColor,
                                accentColor: scheme.accentColor,
                                elements: prev.elements.map((el, i) => ({
                                  ...el,
                                  color: i === 0 ? scheme.accentColor : scheme.textColor,
                                })),
                              }))
                            }
                          >
                            <span
                              className="poster-scheme-swatch"
                              style={{
                                background: `linear-gradient(135deg, ${scheme.backgroundColor} 55%, ${scheme.accentColor} 56%)`,
                              }}
                            />
                            {scheme.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    className="button button-dark poster-launch-btn"
                    onClick={() => openEditorWithTemplate(previewTemplate)}
                  >
                    <Sparkles size={16} /> Open in Poster Editor
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // Embedded Admin Poster Editor Mode
  return (
    <section className="admin-studio-editor-wrap">
      <div className="admin-studio-toolbar">
        <div className="studio-toolbar-left">
          <button
            type="button"
            className="studio-tool-btn"
            onClick={() => setDraft(null)}
          >
            <ArrowLeft size={15} /> Templates
          </button>
          <select
            aria-label="Switch poster template"
            className="studio-template-select"
            value={draft.id}
            onChange={(e) => {
              const found = templates.find((t) => t.id === e.target.value);
              if (found) openEditorWithTemplate(found);
            }}
          >
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.format})
              </option>
            ))}
          </select>
        </div>

        <div className="studio-toolbar-center">
          <button
            type="button"
            className="studio-tool-btn"
            onClick={handleUndo}
            disabled={past.length === 0}
            title="Undo"
          >
            <Undo2 size={15} /> Undo
          </button>
          <button
            type="button"
            className="studio-tool-btn"
            onClick={handleRedo}
            disabled={future.length === 0}
            title="Redo"
          >
            <Redo2 size={15} /> Redo
          </button>
          <button
            type="button"
            className="studio-tool-btn"
            onClick={handleReset}
            title="Reset to original"
          >
            <RotateCcw size={15} /> Reset
          </button>

          <div className="studio-zoom-group">
            <button
              type="button"
              className="studio-tool-icon"
              onClick={() => setZoom((z) => Math.max(0.55, Math.round((z - 0.15) * 100) / 100))}
              aria-label="Zoom out"
            >
              <ZoomOut size={15} />
            </button>
            <button
              type="button"
              className="studio-zoom-readout"
              onClick={() => setZoom(1)}
              title="Reset zoom to Fit"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="studio-tool-icon"
              onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100))}
              aria-label="Zoom in"
            >
              <ZoomIn size={15} />
            </button>
          </div>
        </div>

        <div className="studio-toolbar-right">
          <button
            type="button"
            className="studio-tool-btn"
            onClick={() => {
              setEditingId(null);
              setFinishedPreviewOpen(true);
            }}
          >
            <Eye size={15} /> Preview
          </button>
          <button
            type="button"
            className="button button-primary studio-export-btn"
            onClick={() => handleExport('png')}
            disabled={Boolean(exportingFormat)}
          >
            <Download size={15} /> {exportingFormat === 'png' ? 'Exporting...' : 'PNG'}
          </button>
          <button
            type="button"
            className="button button-dark studio-export-btn"
            onClick={() => handleExport('jpg')}
            disabled={Boolean(exportingFormat)}
          >
            <Download size={15} /> {exportingFormat === 'jpg' ? 'Exporting...' : 'JPG'}
          </button>
        </div>
      </div>

      {(studioNotice || studioError) && (
        <div className="studio-banner-wrap">
          {studioNotice && (
            <div className="admin-status-banner">
              <Check size={16} /> <span>{studioNotice}</span>
            </div>
          )}
          {studioError && (
            <div className="admin-error-banner">
              <span>{studioError}</span>
            </div>
          )}
        </div>
      )}

      <div className="studio-workspace admin-studio-workspace">
        <section className="studio-stage-column">
          <div className="studio-stage-hint">
            <span>
              Click text to select · Click again or double-click to edit directly · Drag to move
            </span>
            <strong>
              {draft.width}×{draft.height}px
            </strong>
          </div>
          <div className="studio-stage-viewport" ref={stageBoxRef}>
            <div className="studio-stage-scroll">
              <PosterCanvasView
                template={draft}
                maxWidth={stageBounds.width * zoom}
                maxHeight={stageBounds.height * zoom}
                interactive
                selectedId={selectedId}
                editingId={editingId}
                onSelectElement={(id) => {
                  setSelectedId(id);
                  if (id !== editingId) setEditingId(null);
                }}
                onStartInlineEdit={(id) => {
                  setSelectedId(id);
                  setEditingId(id);
                }}
                onChangeInlineText={(id, val) => updateElement(id, { text: val }, false)}
                onFinishInlineEdit={() => setEditingId(null)}
                onDragElement={handleDragElement}
                onCommitDrag={handleCommitDrag}
              />
            </div>
          </div>
        </section>

        <aside className="studio-inspector admin-studio-inspector">
          <div className="studio-inspector-tabs">
            <button
              type="button"
              className={mobilePanelTab === 'text' ? 'active' : ''}
              onClick={() => setMobilePanelTab('text')}
            >
              <Type size={14} /> Text Style
            </button>
            <button
              type="button"
              className={mobilePanelTab === 'layers' ? 'active' : ''}
              onClick={() => setMobilePanelTab('layers')}
            >
              <Layers size={14} /> Layers ({draft.elements.length})
            </button>
            <button
              type="button"
              className={mobilePanelTab === 'theme' ? 'active' : ''}
              onClick={() => setMobilePanelTab('theme')}
            >
              <Palette size={14} /> Background
            </button>
          </div>

          {mobilePanelTab === 'text' && (
            <div className="studio-panel-section">
              {selectedElement ? (
                <>
                  <div className="studio-panel-head">
                    <strong>{selectedElement.label || 'Selected Text'}</strong>
                    <button
                      type="button"
                      className="studio-delete-el"
                      onClick={() => handleDeleteElement(selectedElement.id)}
                      title="Remove text element"
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>

                  <label className="admin-field">
                    <span>Text Content</span>
                    <textarea
                      rows={3}
                      value={selectedElement.text}
                      onChange={(e) => updateElement(selectedElement.id, { text: e.target.value }, false)}
                      onBlur={(e) => updateElement(selectedElement.id, { text: e.target.value }, true)}
                    />
                  </label>

                  <div className="studio-two-col">
                    <label className="admin-field">
                      <span>Font Family</span>
                      <select
                        value={selectedElement.fontFamily}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { fontFamily: e.target.value })
                        }
                      >
                        {POSTER_FONTS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="admin-field">
                      <span>Weight</span>
                      <select
                        value={selectedElement.fontWeight}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { fontWeight: Number(e.target.value) })
                        }
                      >
                        <option value={400}>Regular (400)</option>
                        <option value={500}>Medium (500)</option>
                        <option value={600}>SemiBold (600)</option>
                        <option value={700}>Bold (700)</option>
                        <option value={800}>ExtraBold (800)</option>
                      </select>
                    </label>
                  </div>

                  <div className="studio-two-col">
                    <label className="admin-field">
                      <span>Size: {selectedElement.fontSize}px</span>
                      <input
                        type="range"
                        min={16}
                        max={140}
                        value={selectedElement.fontSize}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { fontSize: Number(e.target.value) }, false)
                        }
                        onPointerUp={(e) =>
                          updateElement(selectedElement.id, { fontSize: Number(e.target.value) }, true)
                        }
                      />
                    </label>

                    <label className="admin-field">
                      <span>Box Width: {selectedElement.width}%</span>
                      <input
                        type="range"
                        min={20}
                        max={94}
                        value={selectedElement.width}
                        onChange={(e) => {
                          const nextW = Number(e.target.value);
                          const clampedX = Math.min(selectedElement.x, Math.max(3, 97 - nextW));
                          updateElement(selectedElement.id, { width: nextW, x: clampedX }, false);
                        }}
                      />
                    </label>
                  </div>

                  <div className="admin-field">
                    <span>Alignment</span>
                    <div className="studio-align-row">
                      {[
                        { id: 'left', icon: AlignLeft, label: 'Left' },
                        { id: 'center', icon: AlignCenter, label: 'Center' },
                        { id: 'right', icon: AlignRight, label: 'Right' },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            className={selectedElement.align === opt.id ? 'active' : ''}
                            onClick={() => updateElement(selectedElement.id, { align: opt.id })}
                          >
                            <Icon size={15} /> {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="admin-field">
                    <span>Text Color</span>
                    <div className="studio-color-row">
                      <input
                        type="color"
                        value={selectedElement.color}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { color: e.target.value })
                        }
                      />
                      <div className="studio-swatches">
                        {QUICK_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            className={`studio-swatch ${
                              selectedElement.color.toLowerCase() === hex ? 'active' : ''
                            }`}
                            style={{ backgroundColor: hex }}
                            onClick={() => updateElement(selectedElement.id, { color: hex })}
                            aria-label={`Color ${hex}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="studio-empty-inspector">
                  <p>Select any text element on the poster to customize its content, font, size, color, and alignment.</p>
                  <button type="button" className="button button-dark" onClick={handleAddTextElement}>
                    <Plus size={15} /> Add Text Element
                  </button>
                </div>
              )}
            </div>
          )}

          {mobilePanelTab === 'layers' && (
            <div className="studio-panel-section">
              <div className="studio-panel-head">
                <strong>Editable Text Elements</strong>
                <button type="button" className="studio-add-btn" onClick={handleAddTextElement}>
                  <Plus size={14} /> Add Text
                </button>
              </div>
              <div className="studio-layer-list">
                {draft.elements.map((el) => (
                  <div
                    key={el.id}
                    className={`studio-layer-row ${selectedId === el.id ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedId(el.id);
                      setMobilePanelTab('text');
                    }}
                  >
                    <div>
                      <strong>{el.label || 'Text Layer'}</strong>
                      <small>{el.text || '(empty)'}</small>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteElement(el.id);
                      }}
                      aria-label={`Remove ${el.label}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mobilePanelTab === 'theme' && (
            <div className="studio-panel-section">
              {draft.colorSchemes?.length > 0 && (
                <div className="admin-field">
                  <span>Color Combinations</span>
                  <div className="poster-scheme-list">
                    {draft.colorSchemes.map((scheme) => (
                      <button
                        key={scheme.name}
                        type="button"
                        className="poster-scheme-btn"
                        onClick={() => handleApplyColorScheme(scheme)}
                      >
                        <span
                          className="poster-scheme-swatch"
                          style={{
                            background: `linear-gradient(135deg, ${scheme.backgroundColor} 55%, ${scheme.accentColor} 56%)`,
                          }}
                        />
                        {scheme.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="studio-two-col">
                <label className="admin-field">
                  <span>Background Color</span>
                  <div className="studio-color-input-wrap">
                    <input
                      type="color"
                      value={draft.backgroundColor}
                      onChange={(e) =>
                        commitChange((prev) => ({ ...prev, backgroundColor: e.target.value }))
                      }
                    />
                    <code>{draft.backgroundColor}</code>
                  </div>
                </label>

                <label className="admin-field">
                  <span>Accent Color</span>
                  <div className="studio-color-input-wrap">
                    <input
                      type="color"
                      value={draft.accentColor}
                      onChange={(e) =>
                        commitChange((prev) => ({ ...prev, accentColor: e.target.value }))
                      }
                    />
                    <code>{draft.accentColor}</code>
                  </div>
                </label>
              </div>

              <label className="admin-field">
                <span>Artwork Pattern</span>
                <select
                  value={draft.backgroundStyle}
                  onChange={(e) =>
                    commitChange((prev) => ({ ...prev, backgroundStyle: e.target.value }))
                  }
                >
                  {BACKGROUND_STYLES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="admin-field">
                <span>
                  <ImageIcon size={14} /> Custom Background Photo (optional)
                </span>
                <div className="admin-upload-row">
                  <label className="admin-upload-btn">
                    <Upload size={14} /> Upload Image
                    <input type="file" accept="image/*" onChange={handleCustomBgUpload} hidden />
                  </label>
                  {draft.backgroundImageUrl && (
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      onClick={() =>
                        commitChange((prev) => ({ ...prev, backgroundImageUrl: '' }))
                      }
                    >
                      Remove Photo
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="studio-quick-add-bar">
            <button type="button" className="studio-btn-ghost" onClick={handleAddTextElement}>
              <Plus size={14} /> Add Text Element
            </button>
          </div>
        </aside>
      </div>

      {finishedPreviewOpen && (
        <div className="checkout-backdrop" onClick={() => setFinishedPreviewOpen(false)}>
          <div className="poster-preview-modal" onClick={(e) => e.stopPropagation()}>
            <div className="poster-preview-head">
              <div>
                <div className="eyebrow dark-eyebrow">FINISHED POSTER PREVIEW</div>
                <h2>{draft.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setFinishedPreviewOpen(false)}
                aria-label="Close finished preview"
              >
                <X size={20} />
              </button>
            </div>

            <div className="poster-finished-preview-stage">
              <PosterCanvasView template={draft} maxWidth={520} maxHeight={540} />
            </div>

            <div className="poster-finished-preview-actions">
              <button
                type="button"
                className="studio-tool-btn"
                onClick={() => setFinishedPreviewOpen(false)}
              >
                Continue Editing
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={() => handleExport('png')}
                disabled={Boolean(exportingFormat)}
              >
                <Download size={15} /> Download PNG ({draft.width}×{draft.height})
              </button>
              <button
                type="button"
                className="button button-dark"
                onClick={() => handleExport('jpg')}
                disabled={Boolean(exportingFormat)}
              >
                <Download size={15} /> Download JPG ({draft.width}×{draft.height})
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
