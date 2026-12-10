import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Archive,
  Check,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  LogOut,
  Package,
  Palette,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  auth,
  AUTHORIZED_ADMIN_UID,
  signOut,
  onAuthStateChanged,
} from './firebaseClient';
import {
  deleteAdminCategory,
  deleteAdminPosterTemplate,
  deleteAdminProduct,
  fetchAdminDashboardData,
  saveAdminCategory,
  saveAdminPosterTemplate,
  saveAdminProduct,
  seedStarterCatalog,
  seedStarterPosterTemplates,
  slugify,
  updateAdminOrder,
  updateAdminPosterTemplateFlags,
  updateAdminProductFlags,
  uploadPrivateDigitalAsset,
  verifyAdminWithBackend,
} from './storeService';
import { formatPrice } from './products';
import PosterCanvasView from './PosterCanvasView';
import PosterStudio from './PosterStudio';
import {
  BACKGROUND_STYLES,
  POSTER_CATEGORIES,
  POSTER_FONTS,
  POSTER_FORMATS,
} from './posterTemplates';

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxWidth = 520;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (dataUrl.length > 180000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 195000) {
          reject(new Error('Compressed image is still too large (>195KB). Please choose a smaller image or use an HTTPS URL.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const EMPTY_FORM = {
  id: '',
  slug: '',
  title: '',
  category: 'Career & Placement',
  price: 0,
  oldPrice: 0,
  format: 'Digital eBook · PDF',
  badge: '',
  description: '',
  highlightsText: '',
  cover: 'interview-ebook',
  coverImageUrl: '',
  featured: false,
  published: true,
  archived: false,
  comingSoon: false,
  assetType: 'none',
  fileName: '',
  privateUrl: '',
  serverAssetId: '',
  deliveryNote: '',
};

const EMPTY_POSTER_FORM = {
  id: '',
  title: '',
  category: POSTER_CATEGORIES[0],
  format: 'portrait',
  width: 1080,
  height: 1350,
  backgroundColor: '#101c37',
  accentColor: '#d9b77d',
  backgroundStyle: 'editorial-navy',
  backgroundImageUrl: '',
  published: true,
  archived: false,
  colorSchemes: [
    { name: 'Default', backgroundColor: '#101c37', accentColor: '#d9b77d', textColor: '#ffffff' },
    { name: 'Light Paper', backgroundColor: '#f7f5f0', accentColor: '#b38a4f', textColor: '#17233e' },
  ],
  elements: [
    {
      id: 'eyebrow',
      label: 'Eyebrow',
      text: 'FEATURED ANNOUNCEMENT',
      x: 9,
      y: 10,
      width: 82,
      fontSize: 26,
      fontFamily: 'Space Mono',
      fontWeight: 700,
      color: '#d9b77d',
      align: 'left',
    },
    {
      id: 'heading',
      label: 'Main Heading',
      text: 'Your Bold\nPoster Title',
      x: 9,
      y: 20,
      width: 82,
      fontSize: 88,
      fontFamily: 'Manrope',
      fontWeight: 800,
      color: '#ffffff',
      align: 'left',
    },
    {
      id: 'subtitle',
      label: 'Subtitle',
      text: 'Add key date, offer, or description here.',
      x: 9,
      y: 55,
      width: 80,
      fontSize: 32,
      fontFamily: 'DM Sans',
      fontWeight: 500,
      color: '#d8e0ed',
      align: 'left',
    },
    {
      id: 'contact',
      label: 'Contact Details',
      text: 'virinternstore.vercel.app  ·  support@virintern.com',
      x: 9,
      y: 84,
      width: 82,
      fontSize: 25,
      fontFamily: 'Manrope',
      fontWeight: 700,
      color: '#d9b77d',
      align: 'left',
    },
  ],
};

export default function AdminDashboard({
  initialTab = 'overview',
  denyUnauthenticated = false,
}) {
  const navigate = useNavigate();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(initialTab);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [secrets, setSecrets] = useState({});
  const [posterTemplates, setPosterTemplates] = useState([]);
  const [posterRulesMissing, setPosterRulesMissing] = useState(false);
  const [metaInitialized, setMetaInitialized] = useState(false);
  const [serverStatus, setServerStatus] = useState(null);
  const [statusBanner, setStatusBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [rulesMissing, setRulesMissing] = useState(false);
  const [rulesText, setRulesText] = useState('');
  const [rulesCopied, setRulesCopied] = useState(false);
  const [productFilter, setProductFilter] = useState('all');

  // Product modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [isNewProduct, setIsNewProduct] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Poster Template modal state
  const [posterEditorOpen, setPosterEditorOpen] = useState(false);
  const [isNewPoster, setIsNewPoster] = useState(true);
  const [posterForm, setPosterForm] = useState(EMPTY_POSTER_FORM);
  const [savingPoster, setSavingPoster] = useState(false);
  const [posterFilter, setPosterFilter] = useState('all');

  // Category state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryOrder, setNewCategoryOrder] = useState(1);

  const loadData = useCallback(async (activeUser) => {
    setLoading(true);
    setErrorBanner('');
    setRulesMissing(false);
    setPosterRulesMissing(false);
    try {
      const data = await fetchAdminDashboardData(activeUser);
      setProducts(data.products);
      setCategories(data.categories);
      setOrders(data.orders);
      setSecrets(data.secrets);
      setPosterTemplates(data.posterTemplates || []);
      setPosterRulesMissing(Boolean(data.posterRulesMissing));
      setMetaInitialized(data.metaInitialized);
      setServerStatus(data.serverStatus);
      if (data.rulesMissing) {
        setRulesMissing(true);
        setRulesText(data.rulesText || '');
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Failed to load dashboard data.';
      if (rawMsg.includes('Missing or insufficient permissions') || rawMsg.includes('permission-denied')) {
        setRulesMissing(true);
        setErrorBanner(
          'Firestore Security Rules are not published on your "virintern-store" project yet. Copy the rules below, paste them into Firebase Console → virintern-store → Firestore Database → Rules, click Publish, and then click Refresh.'
        );
      } else {
        setErrorBanner(rawMsg);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCopyRules = async () => {
    if (!user) return;
    try {
      let text = rulesText;
      if (!text) {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/firestore-rules', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        text = data.rules || '';
        setRulesText(text);
      }
      if (text) {
        await navigator.clipboard.writeText(text);
        setRulesCopied(true);
        setTimeout(() => setRulesCopied(false), 3000);
      }
    } catch {
      setErrorBanner('Could not copy automatically. Open firestore.rules in the project root and copy its contents.');
    }
  };

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        setAuthReady(true);
        setUser(null);
        setLoading(false);
        if (denyUnauthenticated) {
          setUnauthorized(true);
        } else {
          navigate('/admin/login', { replace: true });
        }
        return;
      }

      try {
        const verified = await verifyAdminWithBackend(currentUser);
        if (!verified.authorized || currentUser.uid !== AUTHORIZED_ADMIN_UID) {
          setUser(currentUser);
          setUnauthorized(true);
          setAuthReady(true);
          setLoading(false);
          return;
        }
        setUser(currentUser);
        setUnauthorized(false);
        setAuthReady(true);
        await loadData(currentUser);
      } catch {
        setUser(currentUser);
        setUnauthorized(true);
        setAuthReady(true);
        setLoading(false);
      }
    });
    return unsub;
  }, [navigate, loadData, denyUnauthenticated]);

  const stats = useMemo(() => {
    const published = products.filter((p) => p.published && !p.archived).length;
    const archived = products.filter((p) => p.archived).length;
    const featured = products.filter((p) => p.featured).length;
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid').length;
    return {
      totalProducts: products.length,
      published,
      archived,
      featured,
      totalOrders: orders.length,
      paidOrders,
    };
  }, [products, orders]);

  const filteredProducts = useMemo(() => {
    if (productFilter === 'published') return products.filter((p) => p.published && !p.archived);
    if (productFilter === 'drafts') return products.filter((p) => !p.published && !p.archived);
    if (productFilter === 'archived') return products.filter((p) => p.archived);
    return products;
  }, [products, productFilter]);

  const filteredPosters = useMemo(() => {
    if (posterFilter === 'published') return posterTemplates.filter((t) => t.published && !t.archived);
    if (posterFilter === 'drafts') return posterTemplates.filter((t) => !t.published && !t.archived);
    if (posterFilter === 'archived') return posterTemplates.filter((t) => t.archived);
    return posterTemplates;
  }, [posterTemplates, posterFilter]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/admin/login', { replace: true });
  };

  const handleSeedStarter = async () => {
    setErrorBanner('');
    setStatusBanner('');
    try {
      await seedStarterCatalog();
      setStatusBanner('Starter catalog (3 products & 2 categories) imported into Firestore.');
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to import starter catalog.');
    }
  };

  const openNewEditor = () => {
    const defaultCategory = categories[0]?.name || 'Career & Placement';
    setIsNewProduct(true);
    setForm({
      ...EMPTY_FORM,
      id: `prod-${Date.now().toString(36)}`,
      category: defaultCategory,
    });
    setEditorOpen(true);
  };

  const openEditEditor = (p) => {
    const sec = secrets[p.id] || {};
    setIsNewProduct(false);
    setForm({
      id: p.id,
      slug: p.slug,
      title: p.title,
      category: p.category,
      price: p.price,
      oldPrice: p.oldPrice || 0,
      format: p.format || '',
      badge: p.badge || '',
      description: p.description || '',
      highlightsText: (p.highlights || []).join('\n'),
      cover: p.cover || 'interview-ebook',
      coverImageUrl: p.coverImageUrl || '',
      featured: Boolean(p.featured),
      published: Boolean(p.published),
      archived: Boolean(p.archived),
      comingSoon: Boolean(p.comingSoon),
      assetType: sec.assetType || 'none',
      fileName: sec.fileName || '',
      privateUrl: sec.privateUrl || '',
      serverAssetId: sec.serverAssetId || '',
      deliveryNote: sec.deliveryNote || '',
    });
    setEditorOpen(true);
  };

  const handleCoverFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorBanner('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setForm((prev) => ({ ...prev, coverImageUrl: dataUrl }));
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Cover image upload failed.');
    }
  };

  const handlePrivateFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prodId = form.id.trim() || `prod-${Date.now().toString(36)}`;
    setUploadingAsset(true);
    setErrorBanner('');
    try {
      const uploaded = await uploadPrivateDigitalAsset(prodId, file);
      setForm((prev) => ({
        ...prev,
        id: prodId,
        assetType: 'file',
        fileName: uploaded.fileName,
        serverAssetId: uploaded.serverAssetId,
      }));
      setStatusBanner(`Private digital file "${uploaded.fileName}" stored securely on server.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to upload private digital file.');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSavingProduct(true);
    setErrorBanner('');
    setStatusBanner('');
    try {
      const highlights = form.highlightsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      await saveAdminProduct(
        {
          id: form.id,
          slug: form.slug || slugify(form.title),
          title: form.title,
          category: form.category,
          price: form.price,
          oldPrice: form.oldPrice,
          format: form.format,
          badge: form.badge,
          description: form.description,
          highlights,
          cover: form.cover,
          coverImageUrl: form.coverImageUrl,
          featured: form.featured,
          published: form.published,
          archived: form.archived,
          comingSoon: form.comingSoon,
        },
        {
          assetType: form.assetType,
          fileName: form.fileName,
          privateUrl: form.privateUrl,
          serverAssetId: form.serverAssetId,
          deliveryNote: form.deliveryNote,
        },
        isNewProduct
      );
      setEditorOpen(false);
      setStatusBanner(`Saved product "${form.title}".`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleFlag = async (product, patch, label) => {
    setErrorBanner('');
    try {
      await updateAdminProductFlags(product, patch);
      setStatusBanner(`Updated ${product.title}: ${label}.`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update product.');
    }
  };

  const handleDeleteProduct = async (product) => {
    setErrorBanner('');
    try {
      await deleteAdminProduct(product.id);
      setStatusBanner(`Deleted "${product.title}".`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete product.');
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setErrorBanner('');
    try {
      await saveAdminCategory({
        name: newCategoryName.trim(),
        sortOrder: Number(newCategoryOrder) || categories.length + 1,
      });
      setNewCategoryName('');
      setNewCategoryOrder(categories.length + 2);
      setStatusBanner('Category saved.');
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save category.');
    }
  };

  const handleDeleteCategory = async (cat) => {
    setErrorBanner('');
    try {
      await deleteAdminCategory(cat.id);
      setStatusBanner(`Deleted category "${cat.name}".`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete category.');
    }
  };

  const handleOrderUpdate = async (order, nextPayment, nextFulfillment) => {
    setErrorBanner('');
    try {
      await updateAdminOrder(order.orderId || order.id, {
        paymentStatus: nextPayment,
        fulfillmentStatus: nextFulfillment,
        cashfreeOrderId: order.cashfreeOrderId || '',
      });
      setStatusBanner(`Updated order ${order.orderId || order.id}.`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update order.');
    }
  };

  // Poster Studio Template Admin Actions
  const handleSeedPosterTemplates = async () => {
    setErrorBanner('');
    setStatusBanner('');
    try {
      await seedStarterPosterTemplates();
      setStatusBanner('Imported 12 starter Poster Studio templates into Firestore.');
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to import starter templates.');
    }
  };

  const openNewPosterEditor = () => {
    setIsNewPoster(true);
    setPosterForm({
      ...EMPTY_POSTER_FORM,
      id: `tpl-${Date.now().toString(36)}`,
      elements: EMPTY_POSTER_FORM.elements.map((el) => ({ ...el })),
      colorSchemes: EMPTY_POSTER_FORM.colorSchemes.map((s) => ({ ...s })),
    });
    setPosterEditorOpen(true);
  };

  const openEditPosterEditor = (tpl) => {
    setIsNewPoster(false);
    setPosterForm({
      id: tpl.id,
      title: tpl.title,
      category: tpl.category,
      format: tpl.format || 'portrait',
      width: tpl.width || 1080,
      height: tpl.height || 1350,
      backgroundColor: tpl.backgroundColor || '#101c37',
      accentColor: tpl.accentColor || '#d9b77d',
      backgroundStyle: tpl.backgroundStyle || 'editorial-navy',
      backgroundImageUrl: tpl.backgroundImageUrl || '',
      published: Boolean(tpl.published),
      archived: Boolean(tpl.archived),
      colorSchemes: (tpl.colorSchemes || []).map((s) => ({ ...s })),
      elements: (tpl.elements || []).map((el) => ({ ...el })),
    });
    setPosterEditorOpen(true);
  };

  const handlePosterBgUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorBanner('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setPosterForm((prev) => ({ ...prev, backgroundImageUrl: dataUrl }));
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Background image upload failed.');
    }
  };

  const handleSavePosterTemplate = async (e) => {
    e.preventDefault();
    setSavingPoster(true);
    setErrorBanner('');
    setStatusBanner('');
    try {
      await saveAdminPosterTemplate(posterForm, isNewPoster);
      setPosterEditorOpen(false);
      setStatusBanner(`Saved poster template "${posterForm.title}".`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save poster template.');
    } finally {
      setSavingPoster(false);
    }
  };

  const handleTogglePosterFlag = async (tpl, patch, label) => {
    setErrorBanner('');
    try {
      await updateAdminPosterTemplateFlags(tpl, patch);
      setStatusBanner(`Updated "${tpl.title}": ${label}.`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update poster template.');
    }
  };

  const handleDeletePosterTemplate = async (tpl) => {
    setErrorBanner('');
    try {
      await deleteAdminPosterTemplate(tpl.id);
      setStatusBanner(`Deleted poster template "${tpl.title}".`);
      await loadData(user);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete poster template.');
    }
  };

  const updatePosterFormElement = (idx, patch) => {
    setPosterForm((prev) => ({
      ...prev,
      elements: prev.elements.map((el, i) => (i === idx ? { ...el, ...patch } : el)),
    }));
  };

  const addPosterFormElement = () => {
    if (posterForm.elements.length >= 20) return;
    setPosterForm((prev) => ({
      ...prev,
      elements: [
        ...prev.elements,
        {
          id: `field-${Date.now().toString(36)}`,
          label: `Field ${prev.elements.length + 1}`,
          text: 'Editable text field',
          x: 10,
          y: 45,
          width: 80,
          fontSize: 32,
          fontFamily: 'DM Sans',
          fontWeight: 600,
          color: '#ffffff',
          align: 'left',
        },
      ],
    }));
  };

  const removePosterFormElement = (idx) => {
    setPosterForm((prev) => ({
      ...prev,
      elements: prev.elements.filter((_, i) => i !== idx),
    }));
  };

  if (!authReady) {
    return (
      <main className="admin-shell">
        <div className="container admin-loading">Verifying administrator credentials...</div>
      </main>
    );
  }

  if (unauthorized) {
    return (
      <main className="admin-auth-page">
        <div className="container admin-auth-wrap">
          <div className="admin-auth-card">
            <div className="admin-denied-box" role="alert">
              <div className="admin-denied-head">
                <ShieldAlert size={20} />
                <strong>Unauthorized Admin</strong>
              </div>
              {user ? (
                <>
                  <p>
                    Signed in as <b>{user.email || user.uid}</b> (UID: <code>{user.uid}</code>).
                    Only the authorized administrator UID can access the VirIntern Store Dashboard
                    and Poster Studio.
                  </p>
                  <button type="button" className="button button-dark" onClick={handleLogout}>
                    <LogOut size={16} /> Sign out
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Access Denied. Poster Studio and Store Controls are restricted exclusively to
                    the authorized VirIntern Store administrator.
                  </p>
                  <Link to="/admin/login" className="button button-dark">
                    Go to Admin Login
                  </Link>
                </>
              )}
            </div>
            <div className="admin-auth-footer">
              <Link to="/" className="admin-back-store">
                ← Return to Store
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <div className="admin-topbar">
        <div className="container admin-topbar-inner">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-dot" /> ADMIN DASHBOARD
            </div>
            <h1>VirIntern Store Control</h1>
          </div>
          <div className="admin-topbar-actions">
            <span className="admin-uid-chip">
              <ShieldCheck size={14} /> {user?.email || user?.uid}
            </span>
            <Link to="/" className="admin-btn-secondary">
              View Store
            </Link>
            <button type="button" className="admin-btn-secondary" onClick={() => loadData(user)}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button type="button" className="button button-primary admin-logout-btn" onClick={handleLogout}>
              <LogOut size={15} /> Logout
            </button>
          </div>
        </div>
      </div>

      <div className="container admin-body">
        <div className={!rulesMissing ? 'admin-layout' : 'admin-layout-single'}>
          {!rulesMissing && (
            <aside className="admin-sidebar" aria-label="Admin Dashboard Navigation">
              <div className="admin-sidebar-section">STORE MANAGEMENT</div>
              <button
                type="button"
                className={tab === 'overview' ? 'active' : ''}
                onClick={() => setTab('overview')}
              >
                <Layers size={15} /> Overview
              </button>
              <button
                type="button"
                className={tab === 'products' ? 'active' : ''}
                onClick={() => setTab('products')}
              >
                <Package size={15} /> Products ({products.length})
              </button>
              <button
                type="button"
                className={tab === 'categories' ? 'active' : ''}
                onClick={() => setTab('categories')}
              >
                <FolderPlus size={15} /> Categories ({categories.length})
              </button>
              <button
                type="button"
                className={tab === 'orders' ? 'active' : ''}
                onClick={() => setTab('orders')}
              >
                <ShoppingBag size={15} /> Orders ({orders.length})
              </button>

              <div className="admin-sidebar-section">CREATIVE TOOLS (ADMIN ONLY)</div>
              <button
                type="button"
                className={tab === 'poster-studio' ? 'active' : ''}
                onClick={() => setTab('poster-studio')}
              >
                <Palette size={15} /> Poster Studio
              </button>
              <button
                type="button"
                className={tab === 'posters' ? 'active' : ''}
                onClick={() => setTab('posters')}
              >
                <LayoutTemplate size={15} /> Poster Templates ({posterTemplates.length})
              </button>
            </aside>
          )}

          <div className="admin-main-col">
            {statusBanner && (
              <div className="admin-status-banner">
                <Check size={16} /> <span>{statusBanner}</span>
              </div>
            )}
            {errorBanner && (
              <div className="admin-error-banner">
                <ShieldAlert size={16} /> <span>{errorBanner}</span>
              </div>
            )}
            {rulesMissing && (
              <div className="admin-panel admin-seed-box">
                <div>
                  <h3>Action Required: Publish Firestore Security Rules on virintern-store</h3>
                  <p>
                    You are signed in as the authorized admin (<code>{user?.uid}</code>), and your{' '}
                    <code>virintern-store</code> Firestore database currently has default locked rules blocking all reads and writes until <code>firestore.rules</code> is published in the Firebase Console.
                  </p>
                </div>
                <div className="admin-actions-row">
                  <button type="button" className="button button-dark" onClick={handleCopyRules}>
                    {rulesCopied ? 'Copied firestore.rules!' : 'Copy firestore.rules'}
                  </button>
                  <a
                    href="https://console.firebase.google.com/project/virintern-store/firestore/rules"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="admin-btn-secondary"
                  >
                    Open Firebase Rules Console
                  </a>
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => loadData(user)}
                  >
                    <RefreshCw size={14} /> Verify &amp; Load Dashboard
                  </button>
                </div>
                {rulesText && <pre className="admin-rules-preview">{rulesText}</pre>}
              </div>
            )}

            {loading ? (
              <div className="admin-panel">Loading dashboard data from Firestore...</div>
            ) : !rulesMissing ? (
              <>
                {tab === 'overview' && (
              <section className="admin-overview">
                <div className="admin-stats-grid">
                  <div className="admin-stat-card">
                    <span>Total Products</span>
                    <strong>{stats.totalProducts}</strong>
                    <small>{stats.published} published · {stats.archived} archived</small>
                  </div>
                  <div className="admin-stat-card">
                    <span>Featured Resources</span>
                    <strong>{stats.featured}</strong>
                    <small>Highlighted in store catalog</small>
                  </div>
                  <div className="admin-stat-card">
                    <span>Total Orders</span>
                    <strong>{stats.totalOrders}</strong>
                    <small>{stats.paidOrders} verified paid</small>
                  </div>
                  <div className="admin-stat-card">
                    <span>Cashfree Integration</span>
                    <strong>{serverStatus?.cashfreeConfigured ? 'Connected' : 'Pending Keys'}</strong>
                    <small>
                      {serverStatus?.cashfreeConfigured
                        ? `Mode: ${serverStatus.cashfreeEnv}`
                        : 'Set CASHFREE_APP_ID & CASHFREE_SECRET_KEY on server'}
                    </small>
                  </div>
                </div>

                {!metaInitialized && products.length === 0 && (
                  <div className="admin-panel admin-seed-box">
                    <div>
                      <h3>Starter Catalog Available</h3>
                      <p>
                        Your Firestore database currently has 0 products (customers see the 3 built-in starter cards until you initialize Firestore). Click below to import those 3 starter products and 2 categories into Firestore so you can edit, price, publish, or replace them.
                      </p>
                    </div>
                    <button type="button" className="button button-dark" onClick={handleSeedStarter}>
                      <Plus size={16} /> Import Starter Catalog
                    </button>
                  </div>
                )}

                <div className="admin-panel admin-plan-note">
                  <h3>Free Firebase Plan & Storage Architecture</h3>
                  <p>
                    Firebase Cloud Storage is not enabled because new Firebase Storage buckets require upgrading to the Blaze (pay-as-you-go) billing plan. To keep your project strictly on the free Firebase plan without enabling billing:
                  </p>
                  <ul>
                    <li>Product cover uploads are automatically compressed client-side (WebP/JPEG under 195 KB) or stored as HTTPS image URLs directly in Firestore.</li>
                    <li>Private digital product files are stored in a protected server directory (<code>private_assets/</code>) accessible only to the authorized admin or customers with a verified payment receipt token.</li>
                  </ul>
                </div>
              </section>
            )}

            {tab === 'products' && (
              <section className="admin-panel">
                <div className="admin-panel-head">
                  <div className="admin-filter-pills">
                    {['all', 'published', 'drafts', 'archived'].map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={productFilter === f ? 'active' : ''}
                        onClick={() => setProductFilter(f)}
                      >
                        {f.charAt(0).toUpperCase() + f.slice(1)}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="button button-dark" onClick={openNewEditor}>
                    <Plus size={16} /> Add Product
                  </button>
                </div>

                {filteredProducts.length === 0 ? (
                  <div className="admin-empty">
                    No products found in this view. Click <b>Add Product</b> or import the starter catalog from Overview.
                  </div>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Category</th>
                          <th>Price</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredProducts.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <div className="admin-prod-cell">
                                {p.coverImageUrl ? (
                                  <img src={p.coverImageUrl} alt={p.title} className="admin-thumb" />
                                ) : (
                                  <div className={`admin-thumb-fallback cover-${p.cover}`}>V</div>
                                )}
                                <div>
                                  <strong>{p.title}</strong>
                                  <small>/{p.slug}</small>
                                </div>
                              </div>
                            </td>
                            <td>{p.category}</td>
                            <td>
                              <strong>{formatPrice(p.price)}</strong>
                              {p.oldPrice > 0 && <del className="admin-old-price">₹{p.oldPrice}</del>}
                            </td>
                            <td>
                              <div className="admin-badges-col">
                                <span className={`admin-tag ${p.published && !p.archived ? 'green' : 'gray'}`}>
                                  {p.archived ? 'Archived' : p.published ? 'Published' : 'Unpublished'}
                                </span>
                                {p.featured && <span className="admin-tag gold">Featured</span>}
                                {p.comingSoon && <span className="admin-tag blue">Coming soon</span>}
                                {p.hasDigitalAsset && <span className="admin-tag dark">Private Asset</span>}
                              </div>
                            </td>
                            <td>
                              <div className="admin-row-actions">
                                <button
                                  type="button"
                                  title="Edit"
                                  onClick={() => openEditEditor(p)}
                                >
                                  <Edit3 size={15} />
                                </button>
                                <button
                                  type="button"
                                  title={p.published ? 'Unpublish' : 'Publish'}
                                  onClick={() =>
                                    handleToggleFlag(
                                      p,
                                      { published: !p.published },
                                      p.published ? 'Unpublished' : 'Published'
                                    )
                                  }
                                >
                                  {p.published ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                                <button
                                  type="button"
                                  title={p.featured ? 'Unmark Featured' : 'Mark Featured'}
                                  onClick={() =>
                                    handleToggleFlag(
                                      p,
                                      { featured: !p.featured },
                                      p.featured ? 'Removed featured' : 'Marked featured'
                                    )
                                  }
                                >
                                  <Star size={15} fill={p.featured ? '#b38a4f' : 'none'} />
                                </button>
                                <button
                                  type="button"
                                  title={p.archived ? 'Restore' : 'Archive'}
                                  onClick={() =>
                                    handleToggleFlag(
                                      p,
                                      { archived: !p.archived },
                                      p.archived ? 'Restored' : 'Archived'
                                    )
                                  }
                                >
                                  <Archive size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="danger"
                                  title="Delete permanently"
                                  onClick={() => handleDeleteProduct(p)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {tab === 'categories' && (
              <section className="admin-panel">
                <h3>Manage Categories</h3>
                <form onSubmit={handleAddCategory} className="admin-cat-form">
                  <input
                    type="text"
                    required
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="Category name (e.g., Interview Prep)"
                  />
                  <input
                    type="number"
                    min="1"
                    value={newCategoryOrder}
                    onChange={(e) => setNewCategoryOrder(e.target.value)}
                    placeholder="Order"
                  />
                  <button type="submit" className="button button-dark">
                    <Plus size={15} /> Add Category
                  </button>
                </form>

                <div className="admin-cat-list">
                  {categories.map((cat) => (
                    <div key={cat.id} className="admin-cat-row">
                      <div>
                        <strong>{cat.name}</strong>
                        <small>Order: {cat.sortOrder} · Slug: {cat.slug}</small>
                      </div>
                      <button
                        type="button"
                        className="admin-icon-danger"
                        onClick={() => handleDeleteCategory(cat)}
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                  {categories.length === 0 && (
                    <div className="admin-empty">No Firestore categories yet.</div>
                  )}
                </div>
              </section>
            )}

            {tab === 'orders' && (
              <section className="admin-panel">
                <div className="admin-panel-head">
                  <h3>Orders & Cashfree Payment Status</h3>
                  <span className="admin-tag dark">
                    Gateway: {serverStatus?.cashfreeConfigured ? 'Live / Sandbox Ready' : 'Awaiting Cashfree Keys'}
                  </span>
                </div>

                {orders.length === 0 ? (
                  <div className="admin-empty">
                    No orders recorded yet. Customer checkouts will appear here automatically.
                  </div>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Customer</th>
                          <th>Product</th>
                          <th>Amount</th>
                          <th>Payment</th>
                          <th>Fulfillment</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.map((ord) => (
                          <tr key={ord.orderId || ord.id}>
                            <td>
                              <code>{ord.orderId || ord.id}</code>
                              {ord.cashfreeOrderId && <small>CF: {ord.cashfreeOrderId}</small>}
                            </td>
                            <td>
                              <strong>{ord.customerName}</strong>
                              <small>{ord.customerEmail} · {ord.customerPhone}</small>
                            </td>
                            <td>{ord.productTitle}</td>
                            <td><strong>{formatPrice(ord.amount)}</strong></td>
                            <td>
                              <select
                                value={ord.paymentStatus}
                                onChange={(e) =>
                                  handleOrderUpdate(ord, e.target.value, ord.fulfillmentStatus)
                                }
                              >
                                <option value="pending">Pending</option>
                                <option value="paid">Paid</option>
                                <option value="failed">Failed</option>
                                <option value="not_configured">Not Configured</option>
                              </select>
                            </td>
                            <td>
                              <select
                                value={ord.fulfillmentStatus}
                                onChange={(e) =>
                                  handleOrderUpdate(ord, ord.paymentStatus, e.target.value)
                                }
                              >
                                <option value="pending">Pending</option>
                                <option value="fulfilled">Fulfilled</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {tab === 'poster-studio' && (
              <PosterStudio
                user={user}
                templates={posterTemplates}
                posterRulesMissing={posterRulesMissing}
                onSeedStarterTemplates={handleSeedPosterTemplates}
                onOpenManageTemplates={() => setTab('posters')}
              />
            )}

            {tab === 'posters' && (
              <section className="admin-panel">
                {posterRulesMissing ? (
                  <div className="admin-seed-box">
                    <div>
                      <h3>Publish Updated firestore.rules for Admin Poster Templates</h3>
                      <p>
                        Your <code>virintern-store</code> rules need the new admin-only{' '}
                        <code>/posterTemplates</code> rule block published in Firebase Console
                        before saving custom poster templates to Firestore.
                      </p>
                    </div>
                    <div className="admin-actions-row">
                      <button type="button" className="button button-dark" onClick={handleCopyRules}>
                        {rulesCopied ? 'Copied firestore.rules!' : 'Copy Updated firestore.rules'}
                      </button>
                      <a
                        href="https://console.firebase.google.com/project/virintern-store/firestore/rules"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-btn-secondary"
                      >
                        Open Firebase Rules Console
                      </a>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="admin-panel-head">
                      <div className="admin-filter-pills">
                        {['all', 'published', 'drafts', 'archived'].map((f) => (
                          <button
                            key={f}
                            type="button"
                            className={posterFilter === f ? 'active' : ''}
                            onClick={() => setPosterFilter(f)}
                          >
                            {f.charAt(0).toUpperCase() + f.slice(1)}
                          </button>
                        ))}
                      </div>
                      <div className="admin-actions-row">
                        {posterTemplates.length === 0 && (
                          <button
                            type="button"
                            className="admin-btn-secondary"
                            onClick={handleSeedPosterTemplates}
                          >
                            <Plus size={15} /> Import 12 Starter Templates
                          </button>
                        )}
                        <button type="button" className="button button-dark" onClick={openNewPosterEditor}>
                          <Plus size={16} /> Add Poster Template
                        </button>
                      </div>
                    </div>

                    {filteredPosters.length === 0 ? (
                      <div className="admin-empty">
                        No Firestore poster templates saved yet. Click{' '}
                        <b>Import 12 Starter Templates</b> to manage built-in designs in Firestore,
                        or click <b>Add Poster Template</b> to create a new design.
                      </div>
                    ) : (
                      <div className="admin-table-wrap">
                        <table className="admin-table">
                          <thead>
                            <tr>
                              <th>Template</th>
                              <th>Category</th>
                              <th>Format</th>
                              <th>Fields</th>
                              <th>Status</th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredPosters.map((tpl) => (
                              <tr key={tpl.id}>
                                <td>
                                  <div className="admin-prod-cell">
                                    <PosterCanvasView template={tpl} maxWidth={48} maxHeight={60} />
                                    <div>
                                      <strong>{tpl.title}</strong>
                                      <small>{tpl.id}</small>
                                    </div>
                                  </div>
                                </td>
                                <td>{tpl.category}</td>
                                <td>
                                  {tpl.format} ({tpl.width}×{tpl.height})
                                </td>
                                <td>{tpl.elements?.length || 0} layers</td>
                                <td>
                                  <span
                                    className={`admin-tag ${
                                      tpl.published && !tpl.archived ? 'green' : 'gray'
                                    }`}
                                  >
                                    {tpl.archived
                                      ? 'Archived'
                                      : tpl.published
                                      ? 'Published'
                                      : 'Unpublished'}
                                  </span>
                                </td>
                                <td>
                                  <div className="admin-row-actions">
                                    <button
                                      type="button"
                                      title="Edit"
                                      onClick={() => openEditPosterEditor(tpl)}
                                    >
                                      <Edit3 size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      title={tpl.published ? 'Unpublish' : 'Publish'}
                                      onClick={() =>
                                        handleTogglePosterFlag(
                                          tpl,
                                          { published: !tpl.published },
                                          tpl.published ? 'Unpublished' : 'Published'
                                        )
                                      }
                                    >
                                      {tpl.published ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                    <button
                                      type="button"
                                      title={tpl.archived ? 'Restore' : 'Archive'}
                                      onClick={() =>
                                        handleTogglePosterFlag(
                                          tpl,
                                          { archived: !tpl.archived },
                                          tpl.archived ? 'Restored' : 'Archived'
                                        )
                                      }
                                    >
                                      <Archive size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      className="danger"
                                      title="Delete permanently"
                                      onClick={() => handleDeletePosterTemplate(tpl)}
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}
              </>
            ) : null}
          </div>
        </div>
      </div>

      {editorOpen && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal">
            <div className="admin-modal-head">
              <h2>{isNewProduct ? 'Add New Product' : 'Edit Product'}</h2>
              <button type="button" onClick={() => setEditorOpen(false)} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            {errorBanner && (
              <div className="admin-error-banner">
                <ShieldAlert size={16} /> <span>{errorBanner}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="admin-editor-form">
              <div className="admin-form-grid">
                <label className="admin-field">
                  <span>Product Title *</span>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        title: val,
                        slug: isNewProduct ? slugify(val) : prev.slug,
                      }));
                    }}
                  />
                </label>

                <label className="admin-field">
                  <span>URL Slug *</span>
                  <input
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: slugify(e.target.value) })}
                  />
                </label>

                <label className="admin-field">
                  <span>Category *</span>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {categories.length > 0 ? (
                      categories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="Career & Placement">Career & Placement</option>
                        <option value="Technology">Technology</option>
                      </>
                    )}
                  </select>
                </label>

                <label className="admin-field">
                  <span>Selling Price (₹) *</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </label>

                <label className="admin-field">
                  <span>Compare-at Old Price (₹, 0 if none)</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.oldPrice}
                    onChange={(e) => setForm({ ...form, oldPrice: e.target.value })}
                  />
                </label>

                <label className="admin-field">
                  <span>Format Label</span>
                  <input
                    type="text"
                    value={form.format}
                    onChange={(e) => setForm({ ...form, format: e.target.value })}
                    placeholder="Digital eBook · PDF"
                  />
                </label>

                <label className="admin-field">
                  <span>Badge (optional)</span>
                  <input
                    type="text"
                    value={form.badge}
                    onChange={(e) => setForm({ ...form, badge: e.target.value })}
                    placeholder="Bestseller or Coming soon"
                  />
                </label>

                <label className="admin-field">
                  <span>Fallback Cover Artwork</span>
                  <select
                    value={form.cover}
                    onChange={(e) => setForm({ ...form, cover: e.target.value })}
                  >
                    <option value="interview-ebook">Interview Playbook (Navy/Gold)</option>
                    <option value="resume-kit">Resume Kit (Teal/Sage)</option>
                    <option value="developer-kit">Developer Toolkit (Indigo)</option>
                  </select>
                </label>
              </div>

              <label className="admin-field">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>

              <label className="admin-field">
                <span>Highlights (one per line, max 12)</span>
                <textarea
                  rows={4}
                  value={form.highlightsText}
                  onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                  placeholder="Technical and HR interview questions&#10;Easy-to-understand answers"
                />
              </label>

              <div className="admin-cover-box">
                <div className="admin-cover-inputs">
                  <label className="admin-field">
                    <span>
                      <ImageIcon size={14} /> Cover Image URL (or upload compressed cover below)
                    </span>
                    <input
                      type="url"
                      value={form.coverImageUrl.startsWith('data:') ? '' : form.coverImageUrl}
                      onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
                      placeholder="https://example.com/cover.jpg"
                    />
                  </label>

                  <div className="admin-upload-row">
                    <label className="admin-upload-btn">
                      <Upload size={14} /> Upload Cover Image
                      <input type="file" accept="image/*" onChange={handleCoverFileChange} hidden />
                    </label>
                    {form.coverImageUrl && (
                      <button
                        type="button"
                        className="admin-btn-secondary"
                        onClick={() => setForm({ ...form, coverImageUrl: '' })}
                      >
                        Remove Cover Image
                      </button>
                    )}
                  </div>
                </div>
                {form.coverImageUrl && (
                  <img src={form.coverImageUrl} alt="Cover preview" className="admin-cover-preview" />
                )}
              </div>

              <div className="admin-secret-box">
                <h4>
                  <FileText size={15} /> Protected Digital Product File (Admin-only / Post-payment)
                </h4>
                <div className="admin-form-grid">
                  <label className="admin-field">
                    <span>Delivery Type</span>
                    <select
                      value={form.assetType}
                      onChange={(e) => setForm({ ...form, assetType: e.target.value })}
                    >
                      <option value="none">No digital file attached yet</option>
                      <option value="file">Private Server File Upload</option>
                      <option value="external_url">Private Delivery URL</option>
                    </select>
                  </label>

                  {form.assetType === 'external_url' && (
                    <label className="admin-field">
                      <span>Private URL (stored in admin-only collection)</span>
                      <input
                        type="url"
                        value={form.privateUrl}
                        onChange={(e) => setForm({ ...form, privateUrl: e.target.value })}
                        placeholder="https://..."
                      />
                    </label>
                  )}

                  {form.assetType === 'file' && (
                    <div className="admin-field">
                      <span>Upload Digital Product File (max 8 MB)</span>
                      <div className="admin-upload-row">
                        <label className="admin-upload-btn">
                          <Upload size={14} /> {uploadingAsset ? 'Uploading...' : 'Choose File'}
                          <input type="file" onChange={handlePrivateFileUpload} hidden />
                        </label>
                        {form.fileName && <small>Attached: {form.fileName}</small>}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="admin-checks-row">
                <label>
                  <input
                    type="checkbox"
                    checked={form.published}
                    onChange={(e) => setForm({ ...form, published: e.target.checked })}
                  />
                  Published (visible to customers)
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  />
                  Featured
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={form.comingSoon}
                    onChange={(e) => setForm({ ...form, comingSoon: e.target.checked })}
                  />
                  Coming soon
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={form.archived}
                    onChange={(e) => setForm({ ...form, archived: e.target.checked })}
                  />
                  Archived
                </label>
              </div>

              <div className="admin-modal-foot">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setEditorOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="button button-dark" disabled={savingProduct}>
                  {savingProduct ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {posterEditorOpen && (
        <div className="admin-modal-backdrop">
          <div className="admin-modal admin-poster-modal">
            <div className="admin-modal-head">
              <h2>{isNewPoster ? 'Add Poster Template' : 'Edit Poster Template'}</h2>
              <button
                type="button"
                onClick={() => setPosterEditorOpen(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            {errorBanner && (
              <div className="admin-error-banner">
                <ShieldAlert size={16} /> <span>{errorBanner}</span>
              </div>
            )}

            <form onSubmit={handleSavePosterTemplate} className="admin-editor-form">
              <div className="admin-poster-builder-top">
                <div className="admin-poster-live-preview">
                  <PosterCanvasView template={posterForm} maxWidth={230} maxHeight={290} />
                </div>

                <div className="admin-form-grid">
                  <label className="admin-field">
                    <span>Template Title *</span>
                    <input
                      type="text"
                      required
                      value={posterForm.title}
                      onChange={(e) => setPosterForm({ ...posterForm, title: e.target.value })}
                    />
                  </label>

                  <label className="admin-field">
                    <span>Category *</span>
                    <select
                      value={posterForm.category}
                      onChange={(e) => setPosterForm({ ...posterForm, category: e.target.value })}
                    >
                      {POSTER_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="admin-field">
                    <span>Format &amp; Dimensions *</span>
                    <select
                      value={posterForm.format}
                      onChange={(e) => {
                        const fmt = POSTER_FORMATS[e.target.value] || POSTER_FORMATS.portrait;
                        setPosterForm({
                          ...posterForm,
                          format: fmt.id,
                          width: fmt.width,
                          height: fmt.height,
                        });
                      }}
                    >
                      {Object.values(POSTER_FORMATS).map((fmt) => (
                        <option key={fmt.id} value={fmt.id}>
                          {fmt.label} ({fmt.width}×{fmt.height})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="admin-field">
                    <span>Artwork Style</span>
                    <select
                      value={posterForm.backgroundStyle}
                      onChange={(e) =>
                        setPosterForm({ ...posterForm, backgroundStyle: e.target.value })
                      }
                    >
                      {BACKGROUND_STYLES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="admin-field">
                    <span>Background Color</span>
                    <input
                      type="color"
                      value={posterForm.backgroundColor}
                      onChange={(e) =>
                        setPosterForm({ ...posterForm, backgroundColor: e.target.value })
                      }
                    />
                  </label>

                  <label className="admin-field">
                    <span>Accent Color</span>
                    <input
                      type="color"
                      value={posterForm.accentColor}
                      onChange={(e) =>
                        setPosterForm({ ...posterForm, accentColor: e.target.value })
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="admin-cover-box">
                <div className="admin-cover-inputs">
                  <label className="admin-field">
                    <span>
                      <ImageIcon size={14} /> Template Background Image URL (or compressed upload)
                    </span>
                    <input
                      type="url"
                      value={
                        posterForm.backgroundImageUrl.startsWith('data:')
                          ? ''
                          : posterForm.backgroundImageUrl
                      }
                      onChange={(e) =>
                        setPosterForm({ ...posterForm, backgroundImageUrl: e.target.value })
                      }
                      placeholder="https://example.com/poster-bg.jpg"
                    />
                  </label>
                  <div className="admin-upload-row">
                    <label className="admin-upload-btn">
                      <Upload size={14} /> Upload Background Image
                      <input type="file" accept="image/*" onChange={handlePosterBgUpload} hidden />
                    </label>
                    {posterForm.backgroundImageUrl && (
                      <button
                        type="button"
                        className="admin-btn-secondary"
                        onClick={() => setPosterForm({ ...posterForm, backgroundImageUrl: '' })}
                      >
                        Remove Background
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="admin-secret-box">
                <div className="admin-panel-head">
                  <h4>Editable Text Fields ({posterForm.elements.length}/20)</h4>
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={addPosterFormElement}
                  >
                    <Plus size={14} /> Add Field
                  </button>
                </div>

                <div className="admin-poster-fields-list">
                  {posterForm.elements.map((el, idx) => (
                    <div key={el.id} className="admin-poster-field-card">
                      <div className="admin-poster-field-head">
                        <input
                          type="text"
                          value={el.label}
                          onChange={(e) => updatePosterFormElement(idx, { label: e.target.value })}
                          placeholder="Field label"
                        />
                        <button
                          type="button"
                          className="admin-icon-danger"
                          onClick={() => removePosterFormElement(idx)}
                          aria-label="Remove field"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={el.text}
                        onChange={(e) => updatePosterFormElement(idx, { text: e.target.value })}
                        placeholder="Default text"
                      />
                      <div className="admin-poster-field-controls">
                        <select
                          value={el.fontFamily}
                          onChange={(e) =>
                            updatePosterFormElement(idx, { fontFamily: e.target.value })
                          }
                        >
                          {POSTER_FONTS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.id}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={14}
                          max={160}
                          value={el.fontSize}
                          onChange={(e) =>
                            updatePosterFormElement(idx, { fontSize: Number(e.target.value) })
                          }
                          title="Font size (px)"
                        />
                        <select
                          value={el.align}
                          onChange={(e) => updatePosterFormElement(idx, { align: e.target.value })}
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                        <input
                          type="number"
                          min={3}
                          max={90}
                          value={el.x}
                          onChange={(e) => updatePosterFormElement(idx, { x: Number(e.target.value) })}
                          title="X %"
                        />
                        <input
                          type="number"
                          min={3}
                          max={92}
                          value={el.y}
                          onChange={(e) => updatePosterFormElement(idx, { y: Number(e.target.value) })}
                          title="Y %"
                        />
                        <input
                          type="color"
                          value={el.color}
                          onChange={(e) => updatePosterFormElement(idx, { color: e.target.value })}
                          title="Text color"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="admin-checks-row">
                <label>
                  <input
                    type="checkbox"
                    checked={posterForm.published}
                    onChange={(e) => setPosterForm({ ...posterForm, published: e.target.checked })}
                  />
                  Published (visible in Poster Studio)
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={posterForm.archived}
                    onChange={(e) => setPosterForm({ ...posterForm, archived: e.target.checked })}
                  />
                  Archived
                </label>
              </div>

              <div className="admin-modal-foot">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setPosterEditorOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="button button-dark" disabled={savingPoster}>
                  {savingPoster ? 'Saving...' : 'Save Poster Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
