import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { products as starterProducts } from './products.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AUTHORIZED_ADMIN_UID = 'EKi4xjwgWEQNyU0dNHlUqhCv4Uu1';
const PRIVATE_ASSETS_DIR = path.resolve(__dirname, 'private_assets');
const RECEIPT_SIGNING_SECRET = process.env.RECEIPT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

if (!fs.existsSync(PRIVATE_ASSETS_DIR)) {
  fs.mkdirSync(PRIVATE_ASSETS_DIR, { recursive: true });
}

interface VerifiedAdminRequest extends express.Request {
  adminUid?: string;
  adminEmail?: string | null;
}

interface FirestoreField {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
}

function parseFirestoreDoc(fields: Record<string, FirestoreField> | undefined) {
  if (!fields) return null;
  const num = (f?: FirestoreField) =>
    f?.doubleValue !== undefined ? Number(f.doubleValue) : f?.integerValue !== undefined ? Number(f.integerValue) : 0;
  return {
    id: fields.id?.stringValue ?? '',
    slug: fields.slug?.stringValue ?? '',
    title: fields.title?.stringValue ?? '',
    price: num(fields.price),
    published: Boolean(fields.published?.booleanValue),
    archived: Boolean(fields.archived?.booleanValue),
    comingSoon: Boolean(fields.comingSoon?.booleanValue),
    hasDigitalAsset: Boolean(fields.hasDigitalAsset?.booleanValue),
  };
}

async function fetchAuthoritativeProduct(productId: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
    return null;
  }

  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  const productRes = await fetch(
    `${baseUrl}/products/${encodeURIComponent(productId)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`
  );

  if (productRes.ok) {
    const docJson = (await productRes.json()) as { fields?: Record<string, FirestoreField> };
    return parseFirestoreDoc(docJson.fields);
  }

  // Only fall back to starter catalog if catalog has not been initialized in Firestore yet
  const metaRes = await fetch(
    `${baseUrl}/storeMeta/catalog?key=${encodeURIComponent(firebaseConfig.apiKey)}`
  );
  if (!metaRes.ok) {
    const starter = starterProducts.find((p) => p.id === productId);
    if (starter) {
      return {
        id: starter.id,
        slug: starter.slug,
        title: starter.title,
        price: Number(starter.price),
        published: true,
        archived: false,
        comingSoon: Boolean(starter.comingSoon),
        hasDigitalAsset: false,
      };
    }
  }

  return null;
}

function isCashfreeConfigured(): boolean {
  return Boolean(process.env.CASHFREE_APP_ID?.trim() && process.env.CASHFREE_SECRET_KEY?.trim());
}

function getCashfreeBaseUrl(): string {
  const env = (process.env.CASHFREE_ENV || 'sandbox').toLowerCase();
  return env === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
}

function signReceiptToken(orderId: string, productId: string): string {
  const payload = Buffer.from(JSON.stringify({ orderId, productId, exp: Date.now() + 1000 * 60 * 60 * 24 })).toString(
    'base64url'
  );
  const sig = crypto.createHmac('sha256', RECEIPT_SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyReceiptToken(token: string, expectedOrderId: string): { orderId: string; productId: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', RECEIPT_SIGNING_SECRET).update(payload).digest('base64url');
  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      orderId: string;
      productId: string;
      exp: number;
    };
    if (decoded.orderId !== expectedOrderId || Date.now() > decoded.exp) return null;
    return { orderId: decoded.orderId, productId: decoded.productId };
  } catch {
    return null;
  }
}

async function requireAdmin(req: VerifiedAdminRequest, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing authentication token' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.uid !== AUTHORIZED_ADMIN_UID) {
      res.status(403).json({ error: 'Unauthorized Admin' });
      return;
    }
    req.adminUid = decoded.uid;
    req.adminEmail = decoded.email ?? null;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Firebase authentication token' });
  }
}

function resolveSafeAssetPath(assetId: string): string | null {
  if (!/^[a-zA-Z0-9_.-]{1,160}$/.test(assetId)) return null;
  const resolved = path.resolve(PRIVATE_ASSETS_DIR, assetId);
  if (!resolved.startsWith(PRIVATE_ASSETS_DIR + path.sep)) return null;
  return resolved;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Raw body capture for Cashfree webhook signature verification
  app.use('/api/checkout/webhook', express.raw({ type: 'application/json', limit: '1mb' }));
  app.use(express.json({ limit: '12mb' }));

  // Admin verification endpoint
  app.get('/api/admin/verify', requireAdmin, (req: VerifiedAdminRequest, res) => {
    res.json({
      authorized: true,
      uid: req.adminUid,
      email: req.adminEmail,
    });
  });

  app.get('/api/admin/status', requireAdmin, (_req, res) => {
    res.json({
      cashfreeConfigured: isCashfreeConfigured(),
      cashfreeEnv: (process.env.CASHFREE_ENV || 'sandbox').toLowerCase(),
      firebaseStorageEnabled: false,
      storageLimitationNote:
        'Firebase Cloud Storage requires upgrading to the Blaze pay-as-you-go billing plan. Cover images use compressed Firestore thumbnails or HTTPS image URLs on the free Spark plan.',
    });
  });

  app.get('/api/admin/firestore-rules', requireAdmin, (_req, res) => {
    const rulesPath = path.resolve(__dirname, 'firestore.rules');
    const rules = fs.existsSync(rulesPath) ? fs.readFileSync(rulesPath, 'utf-8') : '';
    res.json({ projectId: firebaseConfig.projectId, rules });
  });

  // Protected private digital asset upload (Admin only)
  app.post('/api/admin/upload-asset', requireAdmin, (req, res) => {
    const { productId, fileName, contentBase64 } = req.body as {
      productId?: unknown;
      fileName?: unknown;
      contentBase64?: unknown;
    };

    if (
      typeof productId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(productId) ||
      typeof fileName !== 'string' ||
      fileName.trim().length === 0 ||
      fileName.length > 120 ||
      typeof contentBase64 !== 'string' ||
      contentBase64.length === 0
    ) {
      res.status(400).json({ error: 'Invalid asset payload' });
      return;
    }

    const base64Clean = contentBase64.includes(',') ? contentBase64.split(',')[1] : contentBase64;
    const fileBuffer = Buffer.from(base64Clean, 'base64');
    if (fileBuffer.length === 0 || fileBuffer.length > 8 * 1024 * 1024) {
      res.status(400).json({ error: 'Digital asset file must be between 1 byte and 8 MB' });
      return;
    }

    const safeExt = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12) || '.bin';
    const assetId = `${productId}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    const targetPath = resolveSafeAssetPath(assetId);
    if (!targetPath) {
      res.status(400).json({ error: 'Invalid asset filename' });
      return;
    }

    fs.writeFileSync(targetPath, fileBuffer);
    res.json({
      serverAssetId: assetId,
      fileName: path.basename(fileName).slice(0, 120),
      sizeBytes: fileBuffer.length,
    });
  });

  // Protected admin preview download of private digital asset
  app.get('/api/admin/download-asset/:assetId', requireAdmin, (req, res) => {
    const assetPath = resolveSafeAssetPath(String(req.params.assetId || ''));
    if (!assetPath || !fs.existsSync(assetPath)) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    res.download(assetPath);
  });

  // Public customer checkout order initialization (NO customer login required)
  app.post('/api/checkout/create-order', async (req, res) => {
    try {
      const { productId, customerName, customerEmail, customerPhone } = req.body as {
        productId?: unknown;
        customerName?: unknown;
        customerEmail?: unknown;
        customerPhone?: unknown;
      };

      if (
        typeof productId !== 'string' ||
        typeof customerName !== 'string' ||
        typeof customerEmail !== 'string' ||
        typeof customerPhone !== 'string'
      ) {
        res.status(400).json({ error: 'Missing required customer or product details' });
        return;
      }

      const cleanName = customerName.trim();
      const cleanEmail = customerEmail.trim();
      const cleanPhone = customerPhone.replace(/[^0-9+]/g, '').trim();

      if (cleanName.length < 1 || cleanName.length > 120) {
        res.status(400).json({ error: 'Please enter a valid name' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 160) {
        res.status(400).json({ error: 'Please enter a valid email address' });
        return;
      }
      if (cleanPhone.length < 7 || cleanPhone.length > 24) {
        res.status(400).json({ error: 'Please enter a valid phone number' });
        return;
      }

      const product = await fetchAuthoritativeProduct(productId);
      if (!product || !product.published || product.archived || product.comingSoon) {
        res.status(404).json({ error: 'This product is currently unavailable for purchase' });
        return;
      }

      const orderId = `VIR_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      if (!isCashfreeConfigured()) {
        res.json({
          orderId,
          productId: product.id,
          productTitle: product.title,
          amount: product.price,
          currency: 'INR',
          cashfreeConfigured: false,
          cashfreeEnv: (process.env.CASHFREE_ENV || 'sandbox').toLowerCase(),
          message:
            'Store setup: connect your verified Cashfree credentials (CASHFREE_APP_ID and CASHFREE_SECRET_KEY) on the server before accepting live payments.',
        });
        return;
      }

      const originHeader = req.headers.origin || `${req.protocol}://${req.get('host')}`;
      const returnUrl = `${originHeader}/product/${encodeURIComponent(product.slug)}?order_id=${encodeURIComponent(orderId)}`;

      const cfResponse = await fetch(`${getCashfreeBaseUrl()}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-version': '2023-08-01',
          'x-client-id': process.env.CASHFREE_APP_ID!.trim(),
          'x-client-secret': process.env.CASHFREE_SECRET_KEY!.trim(),
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: product.price,
          order_currency: 'INR',
          customer_details: {
            customer_id: `guest_${crypto.createHash('sha256').update(cleanEmail.toLowerCase()).digest('hex').slice(0, 16)}`,
            customer_name: cleanName,
            customer_email: cleanEmail,
            customer_phone: cleanPhone,
          },
          order_meta: {
            return_url: returnUrl,
          },
          order_note: `VirIntern Store: ${product.title}`.slice(0, 200),
        }),
      });

      const cfData = (await cfResponse.json()) as {
        cf_order_id?: string;
        payment_session_id?: string;
        message?: string;
      };

      if (!cfResponse.ok || !cfData.payment_session_id) {
        res.status(502).json({
          error: cfData.message || 'Unable to initialize Cashfree payment session',
        });
        return;
      }

      res.json({
        orderId,
        productId: product.id,
        productTitle: product.title,
        amount: product.price,
        currency: 'INR',
        cashfreeConfigured: true,
        cashfreeEnv: (process.env.CASHFREE_ENV || 'sandbox').toLowerCase(),
        paymentSessionId: cfData.payment_session_id,
        cashfreeOrderId: String(cfData.cf_order_id || orderId),
      });
    } catch {
      res.status(500).json({ error: 'Checkout initialization failed' });
    }
  });

  // Server-side Cashfree order verification
  app.post('/api/checkout/verify', async (req, res) => {
    const { orderId, productId } = req.body as { orderId?: unknown; productId?: unknown };
    if (typeof orderId !== 'string' || !/^[a-zA-Z0-9_-]{4,128}$/.test(orderId)) {
      res.status(400).json({ error: 'Invalid orderId' });
      return;
    }

    if (!isCashfreeConfigured()) {
      res.json({ verified: false, paymentStatus: 'not_configured' });
      return;
    }

    try {
      const cfRes = await fetch(`${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}`, {
        headers: {
          'x-api-version': '2023-08-01',
          'x-client-id': process.env.CASHFREE_APP_ID!.trim(),
          'x-client-secret': process.env.CASHFREE_SECRET_KEY!.trim(),
        },
      });
      if (!cfRes.ok) {
        res.status(502).json({ error: 'Unable to verify order with Cashfree' });
        return;
      }
      const cfOrder = (await cfRes.json()) as { order_status?: string; cf_order_id?: string };
      const isPaid = cfOrder.order_status === 'PAID';
      const downloadToken =
        isPaid && typeof productId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(productId)
          ? signReceiptToken(orderId, productId)
          : null;

      res.json({
        verified: isPaid,
        paymentStatus: isPaid ? 'paid' : cfOrder.order_status === 'ACTIVE' ? 'pending' : 'failed',
        cashfreeOrderId: String(cfOrder.cf_order_id || orderId),
        downloadToken,
      });
    } catch {
      res.status(500).json({ error: 'Order verification failed' });
    }
  });

  // Cashfree webhook signature verification endpoint
  app.post('/api/checkout/webhook', (req, res) => {
    if (!isCashfreeConfigured()) {
      res.status(503).json({ error: 'Cashfree webhook not configured' });
      return;
    }
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    if (typeof signature !== 'string' || typeof timestamp !== 'string' || !Buffer.isBuffer(req.body)) {
      res.status(400).json({ error: 'Missing webhook signature headers' });
      return;
    }

    const signedPayload = `${timestamp}${req.body.toString('utf-8')}`;
    const expectedSignature = crypto
      .createHmac('sha256', process.env.CASHFREE_SECRET_KEY!.trim())
      .update(signedPayload)
      .digest('base64');

    if (
      signature.length !== expectedSignature.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
    ) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    res.status(200).json({ received: true });
  });

  // Protected customer download endpoint (requires verified payment receipt token)
  app.get('/api/download/:orderId/:assetId', (req, res) => {
    const { orderId, assetId } = req.params;
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const verified = verifyReceiptToken(token, orderId);
    if (!verified) {
      res.status(403).json({ error: 'Valid verified payment receipt required to access digital files' });
      return;
    }
    const assetPath = resolveSafeAssetPath(assetId);
    if (!assetPath || !fs.existsSync(assetPath)) {
      res.status(404).json({ error: 'Digital product file not found' });
      return;
    }
    res.download(assetPath);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`VirIntern Store running on http://0.0.0.0:${port}`);
  });
}

startServer();
