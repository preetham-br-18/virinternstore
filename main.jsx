import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  GraduationCap,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { products as initialProducts, categories as initialCategories, formatPrice } from './products';
import {
  createGuestOrderRecord,
  fetchPublishedCatalog,
  fetchPublishedProductBySlug,
} from './storeService';
import { ErrorBoundary } from './ErrorBoundary';
import AdminLogin from './AdminLogin';
import AdminDashboard from './AdminDashboard';
import './styles.css';

function Logo() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark">V</span>
      <span>
        VirIntern<span className="brand-light"> Store</span>
      </span>
    </Link>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  return (
    <header className="header">
      <div className="container nav">
        <Logo />
        <nav className={open ? 'nav-links open' : 'nav-links'}>
          <a href="/#products" onClick={() => setOpen(false)}>
            Explore products
          </a>
          <a href="/#about" onClick={() => setOpen(false)}>
            About
          </a>
          <a className="nav-cta" href="/#products" onClick={() => setOpen(false)}>
            Browse store <ArrowUpRight size={15} />
          </a>
        </nav>
        <button
          className="mobile-menu"
          onClick={() => setOpen(!open)}
          aria-label="Toggle menu"
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}

function isSafeImageSrc(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('data:image/jpeg;base64,') ||
    url.startsWith('data:image/png;base64,') ||
    url.startsWith('data:image/webp;base64,')
  );
}

function Cover({ type, imageUrl = '', title = '', small = false }) {
  if (isSafeImageSrc(imageUrl)) {
    return (
      <div className={`cover cover-photo-wrap ${small ? 'cover-small' : ''}`}>
        <img src={imageUrl} alt={title || 'Product cover'} className="cover-photo" />
      </div>
    );
  }

  const config =
    {
      'interview-ebook': {
        eyebrow: 'CAREER PLAYBOOK',
        title: 'THE\nINTERVIEW\nPLAYBOOK',
        sub: '1000 QUESTIONS + ANSWERS',
        symbol: '01',
      },
      'resume-kit': {
        eyebrow: 'CAREER TOOLKIT',
        title: 'YOUR\nRESUME\nSTARTS HERE',
        sub: 'A STUDENT STARTER KIT',
        symbol: '02',
      },
      'developer-kit': {
        eyebrow: 'TECH TOOLKIT',
        title: 'BUILD\nYOUR NEXT\nPROJECT',
        sub: 'THE DEVELOPER TOOLKIT',
        symbol: '03',
      },
    }[type] || {
      eyebrow: 'VIRINTERN',
      title: 'LEARN.\nPREPARE.\nGROW.',
      sub: 'DIGITAL RESOURCE',
      symbol: 'V',
    };

  return (
    <div className={`cover cover-${type} ${small ? 'cover-small' : ''}`}>
      <div className="cover-top">
        <span>VIRINTERN / STORE</span>
        <span>{config.symbol}</span>
      </div>
      <div className="cover-main">
        <span className="cover-eyebrow">{config.eyebrow}</span>
        <div className="cover-title">
          {config.title.split('\n').map((line, i) => (
            <React.Fragment key={line}>
              {line}
              {i !== 2 && <br />}
            </React.Fragment>
          ))}
        </div>
        <div className="cover-rule" />
        <span className="cover-sub">{config.sub}</span>
      </div>
      <div className="cover-bottom">
        <span>LEARN • PREPARE • GROW</span>
        <BookOpen size={small ? 17 : 22} />
      </div>
    </div>
  );
}

function ProductCard({ product }) {
  return (
    <article className="product-card">
      <Link to={`/product/${product.slug}`} className="cover-link">
        <Cover type={product.cover} imageUrl={product.coverImageUrl} title={product.title} />
        {product.badge && (
          <span className={`product-badge ${product.comingSoon ? 'muted' : ''}`}>
            {product.badge}
          </span>
        )}
      </Link>
      <div className="product-info">
        <div className="product-category">{product.category}</div>
        <Link to={`/product/${product.slug}`} className="product-title">
          {product.title}
        </Link>
        <div className="product-bottom">
          <div>
            <strong>{formatPrice(product.price)}</strong>
            {product.oldPrice > 0 && <del>₹{product.oldPrice}</del>}
          </div>
          <Link
            className="round-arrow"
            to={`/product/${product.slug}`}
            aria-label={`View ${product.title}`}
          >
            <ArrowUpRight size={18} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function Home() {
  const [category, setCategory] = useState('All products');
  const [search, setSearch] = useState('');
  const [catalogProducts, setCatalogProducts] = useState(initialProducts);
  const [catalogCategories, setCatalogCategories] = useState(initialCategories);

  useEffect(() => {
    let active = true;
    fetchPublishedCatalog()
      .then((res) => {
        if (!active) return;
        setCatalogProducts(res.products);
        setCatalogCategories(res.categories);
      })
      .catch(() => {
        // Fallback remains rendered if transient network error occurs
      });
    return () => {
      active = false;
    };
  }, []);

  const shown = useMemo(
    () =>
      catalogProducts.filter(
        (p) =>
          (category === 'All products' || p.category === category) &&
          p.title.toLowerCase().includes(search.toLowerCase())
      ),
    [catalogProducts, category, search]
  );

  return (
    <>
      <section className="hero">
        <div className="hero-glow" />
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-dot" /> THE VIRINTERN STORE
            </div>
            <h1>
              Small steps.
              <br />
              <span>Big futures.</span>
            </h1>
            <p>
              Thoughtful digital resources to help you learn new skills, prepare with confidence
              and move closer to your goals.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#products">
                Explore products <ArrowRight size={17} />
              </a>
              <a className="text-link" href="#about">
                Discover our approach <ChevronRight size={16} />
              </a>
            </div>
            <div className="hero-proof">
              <div className="proof-icon">
                <ShieldCheck size={17} />
              </div>
              <span>Useful resources. Clear pricing. Secure checkout.</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <div className="hero-book">
              <Cover type="interview-ebook" />
            </div>
            <div className="floating-note note-one">
              <Sparkles size={15} /> Made for your next step
            </div>
            <div className="floating-note note-two">
              <Check size={15} /> Learn at your pace
            </div>
          </div>
        </div>
      </section>

      <section className="benefits">
        <div className="container benefits-grid">
          <div>
            <BookOpen />
            <span>
              <b>Practical resources</b>
              <small>Made to be useful</small>
            </span>
          </div>
          <div>
            <GraduationCap />
            <span>
              <b>Student-friendly</b>
              <small>Clear and approachable</small>
            </span>
          </div>
          <div>
            <ShieldCheck />
            <span>
              <b>Simple experience</b>
              <small>Browse with confidence</small>
            </span>
          </div>
        </div>
      </section>

      <section className="section products-section" id="products">
        <div className="container">
          <div className="section-heading">
            <div>
              <div className="eyebrow dark-eyebrow">THE COLLECTION</div>
              <h2>
                Resources for your <span>next move.</span>
              </h2>
              <p>Explore guides and tools designed to help you move forward.</p>
            </div>
            <span className="collection-count">
              {catalogProducts.length.toString().padStart(2, '0')} RESOURCES
            </span>
          </div>
          <div className="filters">
            <div className="category-tabs">
              {catalogCategories.map((c) => (
                <button
                  key={c}
                  className={category === c ? 'active' : ''}
                  onClick={() => setCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>
            <label className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search resources"
              />
            </label>
          </div>
          <div className="product-grid">
            {shown.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
          {shown.length === 0 && (
            <div className="empty-state">No products match your search.</div>
          )}
        </div>
      </section>

      <section className="about-section" id="about">
        <div className="container about-grid">
          <div className="about-symbol">
            V<span>.</span>
          </div>
          <div>
            <div className="eyebrow">WHY VIRINTERN STORE</div>
            <h2>
              Make your next step
              <br />a <span>confident one.</span>
            </h2>
            <p>
              VirIntern Store brings together practical digital resources for students and
              early-career learners. No clutter. Just useful material to support your journey.
            </p>
            <a className="text-link light-link" href="#products">
              Find your resource <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </section>

      <section className="closing">
        <div className="container closing-inner">
          <div>
            <div className="eyebrow dark-eyebrow">YOUR JOURNEY STARTS HERE</div>
            <h2>Ready for what's next?</h2>
            <p>Find a resource that helps you take the next step.</p>
          </div>
          <a className="button button-dark" href="#products">
            Explore the store <ArrowRight size={17} />
          </a>
        </div>
      </section>
    </>
  );
}

function loadCashfreeSdk() {
  return new Promise((resolve, reject) => {
    if (window.Cashfree) {
      resolve(window.Cashfree);
      return;
    }
    const existing = document.querySelector('script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Cashfree));
      existing.addEventListener('error', () => reject(new Error('Failed to load Cashfree SDK')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    script.async = true;
    script.onload = () => resolve(window.Cashfree);
    script.onerror = () => reject(new Error('Failed to load Cashfree SDK'));
    document.head.appendChild(script);
  });
}

function ProductPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [p, setP] = useState(() => initialProducts.find((x) => x.slug === slug) || null);
  const [loading, setLoading] = useState(true);

  // Guest checkout modal state (no customer login required)
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutNotice, setCheckoutNotice] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [returnVerification, setReturnVerification] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchPublishedProductBySlug(slug)
      .then((found) => {
        if (!active) return;
        setP(found);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    const orderId = searchParams.get('order_id');
    if (!orderId || !p?.id) return;
    fetch('/api/checkout/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, productId: p.id }),
    })
      .then((r) => r.json())
      .then((data) => {
        setReturnVerification({ orderId, ...data });
      })
      .catch(() => {
        setReturnVerification({ orderId, verified: false, paymentStatus: 'pending' });
      });
  }, [searchParams, p?.id]);

  if (loading && !p) {
    return (
      <main className="container product-page">
        <p>Loading product...</p>
      </main>
    );
  }

  if (!p) {
    return (
      <main className="container not-found">
        <h1>Product not found</h1>
        <p>This resource may have moved.</p>
        <Link className="button button-dark" to="/">
          Back to store
        </Link>
      </main>
    );
  }

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    setCheckoutError('');
    setCheckoutNotice('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/checkout/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: p.id,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
        }),
      });
      const isJson = res.headers.get('content-type')?.includes('application/json');
      if (!isJson) {
        setCheckoutNotice(
          'Store setup: connect your verified Cashfree server endpoint (/api/checkout/create-order) before accepting live payments. No payment has been initiated.'
        );
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error || 'Unable to start checkout.');
        return;
      }

      // Record pending order in Firestore (price & status strictly validated by firestore.rules)
      await createGuestOrderRecord({
        orderId: data.orderId,
        productId: data.productId,
        productTitle: data.productTitle,
        amount: data.amount,
        customerName,
        customerEmail,
        customerPhone,
        paymentStatus: data.cashfreeConfigured ? 'pending' : 'not_configured',
        cashfreeOrderId: data.cashfreeOrderId || '',
      });

      if (!data.cashfreeConfigured) {
        setCheckoutNotice(
          `Order reference ${data.orderId} saved. ${data.message}`
        );
        return;
      }

      const CashfreeFactory = await loadCashfreeSdk();
      const cashfree = CashfreeFactory({
        mode: data.cashfreeEnv === 'production' ? 'production' : 'sandbox',
      });
      await cashfree.checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: '_self',
      });
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="container product-page">
      <button className="back-link" onClick={() => navigate(-1)}>
        ← Back to store
      </button>

      {returnVerification && (
        <div
          className={`checkout-status-box ${
            returnVerification.verified ? 'success' : 'info'
          }`}
        >
          <ShieldCheck size={18} />
          <div>
            <strong>
              {returnVerification.verified
                ? `Payment verified for order ${returnVerification.orderId}`
                : `Order ${returnVerification.orderId} status: ${returnVerification.paymentStatus}`}
            </strong>
            <p>
              {returnVerification.verified
                ? 'Thank you for your purchase! Your digital order has been confirmed.'
                : 'If you completed payment, confirmation will reflect once verified by Cashfree.'}
            </p>
          </div>
        </div>
      )}

      <div className="product-detail-grid">
        <div className="detail-cover">
          <Cover type={p.cover} imageUrl={p.coverImageUrl} title={p.title} />
        </div>
        <div className="detail-copy">
          <div className="eyebrow dark-eyebrow">{p.category.toUpperCase()}</div>
          <h1>{p.title}</h1>
          <div className="detail-price">
            <strong>{formatPrice(p.price)}</strong>
            {p.oldPrice > 0 && <del>₹{p.oldPrice}</del>}
            <span>{p.format}</span>
          </div>
          <p className="detail-description">{p.description}</p>
          <h3>What's included</h3>
          <ul className="highlights">
            {p.highlights.map((h) => (
              <li key={h}>
                <Check size={17} />
                {h}
              </li>
            ))}
          </ul>
          <button
            className="button button-dark buy-button"
            onClick={() => {
              if (!p.comingSoon) {
                setCheckoutNotice('');
                setCheckoutError('');
                setCheckoutOpen(true);
              }
            }}
            disabled={p.comingSoon}
          >
            {p.comingSoon ? 'Coming soon' : 'Continue to purchase'} <ArrowRight size={17} />
          </button>
          <div className="secure-note">
            <ShieldCheck size={16} /> Secure guest checkout via Cashfree. No account required.
          </div>
        </div>
      </div>

      {checkoutOpen && (
        <div className="checkout-backdrop">
          <div className="checkout-modal">
            <div className="checkout-modal-head">
              <div>
                <div className="eyebrow dark-eyebrow">GUEST CHECKOUT</div>
                <h2>{p.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Close checkout"
              >
                <X size={20} />
              </button>
            </div>

            <div className="checkout-summary">
              <span>Total payable</span>
              <strong>{formatPrice(p.price)}</strong>
            </div>

            {checkoutError && <div className="checkout-alert error">{checkoutError}</div>}
            {checkoutNotice && <div className="checkout-alert info">{checkoutNotice}</div>}

            <form onSubmit={handleCheckoutSubmit} className="checkout-form">
              <label>
                <span>Full Name *</span>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your full name"
                />
              </label>
              <label>
                <span>Email Address (for order delivery) *</span>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <label>
                <span>Phone Number (required by Cashfree) *</span>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 9876543210"
                />
              </label>

              <button
                type="submit"
                className="button button-dark checkout-submit"
                disabled={submitting}
              >
                {submitting ? 'Preparing checkout...' : `Pay ${formatPrice(p.price)} with Cashfree`}{' '}
                <ArrowRight size={16} />
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-main">
        <div>
          <Logo />
          <p>Useful resources for your next step.</p>
        </div>
        <div className="footer-links">
          <a href="/#products">Products</a>
          <a href="/#about">About</a>
          <a href="mailto:support@virintern.com">Contact</a>
          <Link to="/admin/login" className="footer-admin-link">Admin Login</Link>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} VirIntern Store. All rights reserved.</span>
        <span>Learn. Prepare. Grow.</span>
      </div>
    </footer>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/product/:slug" element={<ProductPage />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route
            path="/admin/poster-studio"
            element={<AdminDashboard initialTab="poster-studio" denyUnauthenticated />}
          />
          <Route
            path="/poster-studio"
            element={<AdminDashboard initialTab="poster-studio" denyUnauthenticated />}
          />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route
            path="*"
            element={
              <main className="container not-found">
                <h1>Page not found</h1>
                <p>This page may have moved.</p>
                <Link className="button button-dark" to="/">
                  Back to store
                </Link>
              </main>
            }
          />
        </Routes>
        <Footer />
      </ErrorBoundary>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
