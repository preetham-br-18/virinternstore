# VirIntern Store — starter website

A clean, responsive React + Vite storefront starter for `virinternstore.vercel.app`.

## What's included
- Responsive homepage and product catalogue
- Category filters and product search
- Product detail pages (`/product/<slug>`)
- Sample editable product data in `src/products.js`
- Designed sample ebook covers (CSS artwork; no external image assets required)
- Vercel-ready Vite build configuration

## Run locally
1. Install Node.js (LTS).
2. In this folder run `npm install`.
3. Run `npm run dev`.
4. Open the local URL printed by Vite.

## Deploy to Vercel
1. Upload this project to a new GitHub repository.
2. Import that repository into Vercel.
3. Framework preset: **Vite** (usually detected automatically).
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Deploy and connect `virinternstore.vercel.app` to the new Vercel project.

## Add or edit products
Edit `src/products.js`. Each product has an `id`, `slug`, `title`, `category`, `price`, `description`, `highlights`, and `cover`.

For a new product, add an object to the `products` array. Use a unique `slug`; its product page will be `/product/<slug>`. Available sample cover keys are `interview-ebook`, `resume-starter`, and `developer-toolkit`. You can add more cover styles in `src/styles.css` and `Cover` in `src/main.jsx`.

## Important: payments and downloads are not enabled yet
This starter is a frontend foundation. The purchase button intentionally shows a setup notice and **does not collect money or claim a purchase succeeded**. Before selling, connect a secure backend that:
- creates Cashfree orders server-side using secret environment variables;
- verifies payment status using Cashfree's server-side API/webhook;
- grants access only after verified payment;
- serves files from private Supabase Storage using short-lived signed URLs or an authenticated download endpoint.

Never put Cashfree secret keys or Supabase service-role keys in frontend code or variables prefixed with `VITE_`. Do not trust product prices or payment status sent by the browser.

## Suggested next step with Google AI Studio
Connect this GitHub repository to your AI Studio workflow and ask it to inspect the existing project before adding Firebase Authentication, Firestore product management, Supabase private file storage, and Cashfree checkout. Keep this storefront separate from the main VirIntern project and preserve the security notes above.
