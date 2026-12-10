import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import {
  db,
  auth,
  AUTHORIZED_ADMIN_UID,
  OperationType,
  handleFirestoreError,
} from './firebaseClient';
import { products as starterProducts, categories as starterCategories } from './products';
import { starterPosterTemplates } from './posterTemplates';

function normalizeProductDoc(data) {
  return {
    id: String(data.id || ''),
    slug: String(data.slug || ''),
    title: String(data.title || ''),
    category: String(data.category || ''),
    price: Number(data.price || 0),
    oldPrice: Number(data.oldPrice || 0),
    format: String(data.format || ''),
    badge: String(data.badge || ''),
    description: String(data.description || ''),
    highlights: Array.isArray(data.highlights) ? data.highlights.map(String) : [],
    cover: String(data.cover || 'interview-ebook'),
    coverImageUrl: String(data.coverImageUrl || ''),
    featured: Boolean(data.featured),
    published: data.published !== undefined ? Boolean(data.published) : true,
    archived: Boolean(data.archived),
    comingSoon: Boolean(data.comingSoon),
    hasDigitalAsset: Boolean(data.hasDigitalAsset),
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,
  };
}

function starterNormalizedProducts() {
  return starterProducts.map((p) =>
    normalizeProductDoc({
      ...p,
      oldPrice: p.oldPrice || 0,
      coverImageUrl: '',
      published: true,
      archived: false,
      comingSoon: Boolean(p.comingSoon),
      hasDigitalAsset: false,
    })
  );
}

export async function fetchPublishedCatalog() {
  let metaInitialized = false;
  try {
    const metaSnap = await getDoc(doc(db, 'storeMeta', 'catalog'));
    metaInitialized = metaSnap.exists() && Boolean(metaSnap.data()?.initialized);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      return {
        products: starterNormalizedProducts(),
        categories: starterCategories,
        isStarterFallback: true,
        rulesPending: true,
      };
    }
    metaInitialized = false;
  }

  let productList = [];
  try {
    const pq = query(
      collection(db, 'products'),
      where('published', '==', true),
      where('archived', '==', false),
      limit(100)
    );
    const snap = await getDocs(pq);
    productList = snap.docs.map((d) => normalizeProductDoc(d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }

  let categoryNames = [];
  try {
    const cq = query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(50));
    const snap = await getDocs(cq);
    categoryNames = snap.docs.map((d) => String(d.data().name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }

  if (!metaInitialized && productList.length === 0) {
    return {
      products: starterNormalizedProducts(),
      categories: starterCategories,
      isStarterFallback: true,
    };
  }

  const derivedCategories =
    categoryNames.length > 0
      ? ['All products', ...categoryNames]
      : ['All products', ...Array.from(new Set(productList.map((p) => p.category).filter(Boolean)))];

  // Put featured products first cleanly
  productList.sort((a, b) => Number(b.featured) - Number(a.featured));

  return {
    products: productList,
    categories: derivedCategories,
    isStarterFallback: false,
  };
}

export async function fetchPublishedProductBySlug(slug) {
  let metaInitialized = false;
  try {
    const metaSnap = await getDoc(doc(db, 'storeMeta', 'catalog'));
    metaInitialized = metaSnap.exists() && Boolean(metaSnap.data()?.initialized);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      const fallback = starterNormalizedProducts().find((p) => p.slug === slug);
      return fallback || null;
    }
    metaInitialized = false;
  }

  try {
    const pq = query(
      collection(db, 'products'),
      where('published', '==', true),
      where('archived', '==', false),
      where('slug', '==', slug),
      limit(1)
    );
    const snap = await getDocs(pq);
    if (!snap.empty) {
      return normalizeProductDoc(snap.docs[0].data());
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }

  if (!metaInitialized) {
    const fallback = starterNormalizedProducts().find((p) => p.slug === slug);
    return fallback || null;
  }

  return null;
}

export async function createGuestOrderRecord({
  orderId,
  productId,
  productTitle,
  amount,
  customerName,
  customerEmail,
  customerPhone,
  paymentStatus,
  cashfreeOrderId,
}) {
  const prodSnap = await getDoc(doc(db, 'products', String(productId)));
  if (!prodSnap.exists()) {
    return false;
  }
  const path = `orders/${orderId}`;
  try {
    await setDoc(doc(db, 'orders', orderId), {
      orderId: String(orderId).slice(0, 128),
      productId: String(productId).slice(0, 128),
      productTitle: String(productTitle).slice(0, 160),
      amount: Number(amount),
      currency: 'INR',
      customerName: String(customerName).trim().slice(0, 120),
      customerEmail: String(customerEmail).trim().slice(0, 160),
      customerPhone: String(customerPhone).trim().slice(0, 24),
      paymentProvider: 'cashfree',
      paymentStatus: paymentStatus === 'pending' ? 'pending' : 'not_configured',
      cashfreeOrderId: String(cashfreeOrderId || '').slice(0, 128),
      fulfillmentStatus: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function verifyAdminWithBackend(user) {
  if (!user) return { authorized: false, error: 'Not signed in' };
  if (user.uid !== AUTHORIZED_ADMIN_UID) {
    return { authorized: false, error: 'Unauthorized Admin' };
  }
  const token = await user.getIdToken(true);
  try {
    const res = await fetch('/api/admin/verify', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const isJson = res.headers.get('content-type')?.includes('application/json');
    if (isJson) {
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { authorized: false, error: body.error || 'Unauthorized Admin' };
      }
      return body;
    }
  } catch {
    // Static SPA host without /api backend; Firebase Auth UID + Firestore Rules enforce access
  }
  return { authorized: user.uid === AUTHORIZED_ADMIN_UID, uid: user.uid };
}

export async function fetchAdminDashboardData(user) {
  if (!user || user.uid !== AUTHORIZED_ADMIN_UID) {
    throw new Error('Unauthorized Admin');
  }

  const token = await user.getIdToken();
  let serverStatus = null;
  try {
    const statusRes = await fetch('/api/admin/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (statusRes.ok && statusRes.headers.get('content-type')?.includes('application/json')) {
      serverStatus = await statusRes.json();
    }
  } catch {
    serverStatus = null;
  }

  let metaInitialized = false;
  try {
    const metaSnap = await getDoc(doc(db, 'storeMeta', 'catalog'));
    metaInitialized = metaSnap.exists() && Boolean(metaSnap.data()?.initialized);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      let rulesText = '';
      try {
        const rulesRes = await fetch('/api/admin/firestore-rules', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (rulesRes.ok && rulesRes.headers.get('content-type')?.includes('application/json')) {
          const rulesData = await rulesRes.json();
          rulesText = rulesData.rules || '';
        }
      } catch {
        rulesText = '';
      }
      return {
        rulesMissing: true,
        posterRulesMissing: true,
        rulesText,
        products: [],
        categories: [],
        orders: [],
        secrets: {},
        posterTemplates: [],
        metaInitialized: false,
        serverStatus,
      };
    }
    metaInitialized = false;
  }

  let products = [];
  try {
    const snap = await getDocs(query(collection(db, 'products'), limit(200)));
    products = snap.docs.map((d) => normalizeProductDoc(d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }

  let categories = [];
  try {
    const snap = await getDocs(query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(100)));
    categories = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }

  let orders = [];
  try {
    const snap = await getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200)));
    orders = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }

  let secrets = {};
  try {
    const snap = await getDocs(query(collection(db, 'productSecrets'), limit(200)));
    snap.docs.forEach((d) => {
      secrets[d.id] = d.data();
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'productSecrets');
  }

  let posterTemplates = [];
  let posterRulesMissing = false;
  try {
    const snap = await getDocs(query(collection(db, 'posterTemplates'), limit(200)));
    posterTemplates = snap.docs.map((d) => normalizePosterTemplateDoc({ ...d.data(), id: d.id }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      posterRulesMissing = true;
    } else {
      handleFirestoreError(err, OperationType.LIST, 'posterTemplates');
    }
  }

  return {
    rulesMissing: false,
    posterRulesMissing,
    rulesText: '',
    products,
    categories,
    orders,
    secrets,
    posterTemplates,
    metaInitialized,
    serverStatus,
  };
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
}

export async function markCatalogInitialized() {
  try {
    await setDoc(doc(db, 'storeMeta', 'catalog'), {
      initialized: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'storeMeta/catalog');
  }
}

export async function seedStarterCatalog() {
  const catNames = starterCategories.filter((c) => c !== 'All products');
  for (let i = 0; i < catNames.length; i += 1) {
    const name = catNames[i];
    const id = slugify(name) || `category-${i + 1}`;
    try {
      await setDoc(doc(db, 'categories', id), {
        id,
        name: name.slice(0, 80),
        slug: id,
        sortOrder: i + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `categories/${id}`);
    }
  }

  for (const p of starterNormalizedProducts()) {
    try {
      await setDoc(doc(db, 'products', p.id), {
        id: p.id,
        slug: p.slug,
        title: p.title,
        category: p.category,
        price: p.price,
        oldPrice: p.oldPrice || 0,
        format: p.format || '',
        badge: p.badge || '',
        description: p.description || '',
        highlights: (p.highlights || []).slice(0, 12),
        cover: p.cover || 'interview-ebook',
        coverImageUrl: '',
        featured: Boolean(p.featured),
        published: true,
        archived: false,
        comingSoon: Boolean(p.comingSoon),
        hasDigitalAsset: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${p.id}`);
    }
  }

  await markCatalogInitialized();
}

export async function saveAdminProduct(productInput, secretInput, isNew) {
  const cleanId = String(productInput.id || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const cleanSlug = slugify(productInput.slug || productInput.title || cleanId) || cleanId.toLowerCase();

  const hasDigitalAsset = Boolean(
    secretInput &&
      secretInput.assetType !== 'none' &&
      (secretInput.privateUrl?.trim() || secretInput.serverAssetId?.trim())
  );

  const existingSnap = !isNew ? await getDoc(doc(db, 'products', cleanId)) : null;

  const docPayload = {
    id: cleanId.slice(0, 128),
    slug: cleanSlug.slice(0, 128),
    title: String(productInput.title || '').trim().slice(0, 160),
    category: String(productInput.category || 'General').trim().slice(0, 80),
    price: Math.max(0, Number(productInput.price) || 0),
    oldPrice: Math.max(0, Number(productInput.oldPrice) || 0),
    format: String(productInput.format || '').trim().slice(0, 80),
    badge: String(productInput.badge || '').trim().slice(0, 40),
    description: String(productInput.description || '').trim().slice(0, 2500),
    highlights: (Array.isArray(productInput.highlights) ? productInput.highlights : [])
      .map((h) => String(h).trim().slice(0, 200))
      .filter(Boolean)
      .slice(0, 12),
    cover: String(productInput.cover || 'interview-ebook').trim().slice(0, 60),
    coverImageUrl: String(productInput.coverImageUrl || '').trim().slice(0, 200000),
    featured: Boolean(productInput.featured),
    published: Boolean(productInput.published),
    archived: Boolean(productInput.archived),
    comingSoon: Boolean(productInput.comingSoon),
    hasDigitalAsset,
    createdAt: existingSnap?.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'products', cleanId), docPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${cleanId}`);
  }

  if (secretInput) {
    try {
      await setDoc(doc(db, 'productSecrets', cleanId), {
        productId: cleanId,
        assetType: ['none', 'file', 'external_url'].includes(secretInput.assetType)
          ? secretInput.assetType
          : 'none',
        fileName: String(secretInput.fileName || '').trim().slice(0, 200),
        privateUrl: String(secretInput.privateUrl || '').trim().slice(0, 1000),
        serverAssetId: String(secretInput.serverAssetId || '').trim().slice(0, 200),
        deliveryNote: String(secretInput.deliveryNote || '').trim().slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `productSecrets/${cleanId}`);
    }
  }

  await markCatalogInitialized();
}

export async function updateAdminProductFlags(product, patch) {
  const path = `products/${product.id}`;
  try {
    const snap = await getDoc(doc(db, 'products', product.id));
    if (!snap.exists()) return;
    const current = snap.data();
    await setDoc(doc(db, 'products', product.id), {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAdminProduct(productId) {
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
  try {
    await deleteDoc(doc(db, 'productSecrets', productId));
  } catch {
    // Secret doc may not exist
  }
  await markCatalogInitialized();
}

export async function saveAdminCategory({ id, name, sortOrder }) {
  const cleanSlug = slugify(name) || `cat-${Date.now()}`;
  const catId = (id || cleanSlug).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  const existing = await getDoc(doc(db, 'categories', catId));
  try {
    await setDoc(doc(db, 'categories', catId), {
      id: catId,
      name: String(name).trim().slice(0, 80),
      slug: cleanSlug.slice(0, 80),
      sortOrder: Math.max(0, Number(sortOrder) || 1),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await markCatalogInitialized();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${catId}`);
  }
}

export async function deleteAdminCategory(categoryId) {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function updateAdminOrder(orderId, { paymentStatus, fulfillmentStatus, cashfreeOrderId }) {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      paymentStatus,
      fulfillmentStatus,
      cashfreeOrderId: String(cashfreeOrderId || '').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function uploadPrivateDigitalAsset(productId, file) {
  const user = auth.currentUser;
  if (!user || user.uid !== AUTHORIZED_ADMIN_UID) {
    throw new Error('Unauthorized Admin');
  }
  const token = await user.getIdToken();
  const contentBase64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/admin/upload-asset', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      productId,
      fileName: file.name,
      contentBase64,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to upload private digital asset');
  }
  return data;
}

function normalizePosterElement(el, idx = 0) {
  return {
    id: String(el?.id || `el-${idx + 1}`).slice(0, 64),
    label: String(el?.label || `Text ${idx + 1}`).slice(0, 60),
    text: String(el?.text ?? '').slice(0, 500),
    x: Math.max(0, Math.min(100, Number(el?.x ?? 10))),
    y: Math.max(0, Math.min(100, Number(el?.y ?? 10))),
    width: Math.max(10, Math.min(100, Number(el?.width ?? 80))),
    fontSize: Math.max(12, Math.min(180, Number(el?.fontSize ?? 32))),
    fontFamily: String(el?.fontFamily || 'Manrope').slice(0, 60),
    fontWeight: Math.max(300, Math.min(900, Number(el?.fontWeight ?? 700))),
    color: String(el?.color || '#ffffff').slice(0, 40),
    align: ['left', 'center', 'right'].includes(el?.align) ? el.align : 'left',
  };
}

function normalizePosterTemplateDoc(data) {
  const format = ['portrait', 'square', 'landscape'].includes(data?.format)
    ? data.format
    : 'portrait';
  const defaultDims =
    format === 'square'
      ? { width: 1080, height: 1080 }
      : format === 'landscape'
      ? { width: 1200, height: 675 }
      : { width: 1080, height: 1350 };

  return {
    id: String(data?.id || ''),
    title: String(data?.title || 'Untitled Poster'),
    category: String(data?.category || 'Motivation'),
    format,
    width: Number(data?.width) || defaultDims.width,
    height: Number(data?.height) || defaultDims.height,
    backgroundColor: String(data?.backgroundColor || '#101c37'),
    accentColor: String(data?.accentColor || '#d9b77d'),
    backgroundStyle: String(data?.backgroundStyle || 'editorial-navy'),
    backgroundImageUrl: String(data?.backgroundImageUrl || ''),
    colorSchemes: Array.isArray(data?.colorSchemes)
      ? data.colorSchemes.slice(0, 8).map((s) => ({
          name: String(s?.name || 'Preset').slice(0, 40),
          backgroundColor: String(s?.backgroundColor || '#101c37').slice(0, 40),
          accentColor: String(s?.accentColor || '#d9b77d').slice(0, 40),
          textColor: String(s?.textColor || '#ffffff').slice(0, 40),
        }))
      : [],
    elements: Array.isArray(data?.elements)
      ? data.elements.slice(0, 20).map((el, i) => normalizePosterElement(el, i))
      : [],
    published: data?.published !== undefined ? Boolean(data.published) : true,
    archived: Boolean(data?.archived),
    createdAt: data?.createdAt || null,
    updatedAt: data?.updatedAt || null,
  };
}

export async function fetchPublishedPosterTemplates() {
  try {
    const tq = query(
      collection(db, 'posterTemplates'),
      where('published', '==', true),
      where('archived', '==', false),
      limit(100)
    );
    const snap = await getDocs(tq);
    const list = snap.docs.map((d) => normalizePosterTemplateDoc({ ...d.data(), id: d.id }));
    if (list.length > 0) {
      return { templates: list, isStarterFallback: false };
    }
    return { templates: starterPosterTemplates, isStarterFallback: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
      return { templates: starterPosterTemplates, isStarterFallback: true, rulesPending: true };
    }
    return { templates: starterPosterTemplates, isStarterFallback: true };
  }
}

export async function seedStarterPosterTemplates() {
  for (const tpl of starterPosterTemplates) {
    const clean = normalizePosterTemplateDoc(tpl);
    try {
      const existingSnap = await getDoc(doc(db, 'posterTemplates', clean.id));
      await setDoc(doc(db, 'posterTemplates', clean.id), {
        id: clean.id,
        title: clean.title,
        category: clean.category,
        format: clean.format,
        width: clean.width,
        height: clean.height,
        backgroundColor: clean.backgroundColor,
        accentColor: clean.accentColor,
        backgroundStyle: clean.backgroundStyle,
        backgroundImageUrl: clean.backgroundImageUrl,
        colorSchemes: clean.colorSchemes,
        elements: clean.elements,
        published: true,
        archived: false,
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posterTemplates/${clean.id}`);
    }
  }
}

export async function saveAdminPosterTemplate(templateInput, isNew) {
  const cleanId = String(templateInput.id || `tpl-${Date.now().toString(36)}`)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 128);
  const normalized = normalizePosterTemplateDoc({ ...templateInput, id: cleanId });
  const existingSnap = !isNew ? await getDoc(doc(db, 'posterTemplates', cleanId)) : null;

  const payload = {
    id: cleanId,
    title: normalized.title.slice(0, 160),
    category: normalized.category.slice(0, 80),
    format: normalized.format,
    width: normalized.width,
    height: normalized.height,
    backgroundColor: normalized.backgroundColor.slice(0, 40),
    accentColor: normalized.accentColor.slice(0, 40),
    backgroundStyle: normalized.backgroundStyle.slice(0, 40),
    backgroundImageUrl: normalized.backgroundImageUrl.slice(0, 200000),
    colorSchemes: normalized.colorSchemes,
    elements: normalized.elements,
    published: Boolean(templateInput.published),
    archived: Boolean(templateInput.archived),
    createdAt: existingSnap?.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'posterTemplates', cleanId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `posterTemplates/${cleanId}`);
  }
}

export async function updateAdminPosterTemplateFlags(template, patch) {
  const path = `posterTemplates/${template.id}`;
  try {
    const snap = await getDoc(doc(db, 'posterTemplates', template.id));
    if (!snap.exists()) return;
    const current = snap.data();
    await setDoc(doc(db, 'posterTemplates', template.id), {
      ...current,
      ...patch,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAdminPosterTemplate(templateId) {
  try {
    await deleteDoc(doc(db, 'posterTemplates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posterTemplates/${templateId}`);
  }
}
