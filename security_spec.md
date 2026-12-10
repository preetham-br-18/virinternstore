# Security Specification — VirIntern Store

## 1. Data Invariants
1. **Strict Single-Admin Authorization**: Only the Firebase Authentication account with UID `EKi4xjwgWEQNyU0dNHlUqhCv4Uu1` is authorized to read or mutate admin resources (`/products` writes, `/categories` writes, `/productSecrets` read/write, `/orders` read/update/delete, `/storeMeta` writes).
2. **Public Catalog Scoping**: Anonymous/public visitors can read only `/products/{productId}` documents where `published == true && archived == false`, and `/categories/{categoryId}`. Unpublished or archived products are hidden at the Firestore rules layer.
3. **Private Digital Asset Isolation**: Download links and server asset keys live exclusively in `/productSecrets/{productId}` (and server-side `./private_assets/`), completely inaccessible to public visitors.
4. **Price & Payment Integrity**: Public checkout order creation (`orders/{orderId}`) must reference an existing published, non-archived, non-coming-soon product, must match `product.price` exactly, and can only initialize `paymentStatus` to `'pending'` or `'not_configured'` and `fulfillmentStatus` to `'pending'`. Public visitors cannot read, list, update, or delete orders.
5. **Immutable Identity & Server Timestamps**: `id`, `orderId`, `productId`, `amount`, and `createdAt` cannot be modified after creation, and `createdAt`/`updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Non-Admin Product Create**: Signed-in user with UID `attacker_uid_123` attempts `setDoc(doc(db, 'products', 'hacked'), validProduct)` -> `PERMISSION_DENIED`.
2. **Unauthenticated Category Delete**: Anonymous visitor attempts `deleteDoc(doc(db, 'categories', 'tech'))` -> `PERMISSION_DENIED`.
3. **Public Unpublished Product Read**: Anonymous visitor attempts `getDoc` on a product with `published: false` -> `PERMISSION_DENIED`.
4. **Public Archive Scrape (`list`)**: Anonymous visitor queries `collection(db, 'products')` without filtering `published == true && archived == false` -> `PERMISSION_DENIED`.
5. **Public Secret Asset Exfiltration**: Anonymous or non-admin user attempts `getDoc(doc(db, 'productSecrets', 'interview-1000'))` -> `PERMISSION_DENIED`.
6. **Public Order PII Scrape**: Anonymous or non-admin signed-in user attempts `getDocs(collection(db, 'orders'))` -> `PERMISSION_DENIED`.
7. **Price Tampering on Order Create**: Visitor attempts to create an order for a ₹49 product with `amount: 1` -> `PERMISSION_DENIED`.
8. **Payment Status Spoofing on Order Create**: Visitor attempts to create an order with `paymentStatus: 'paid'` or `fulfillmentStatus: 'fulfilled'` -> `PERMISSION_DENIED`.
9. **Coming-Soon / Unpublished Product Order**: Visitor attempts to create an order referencing a `comingSoon: true` or `published: false` product -> `PERMISSION_DENIED`.
10. **Order Payment Status Update by Non-Admin**: Non-admin user attempts `updateDoc(doc(db, 'orders', 'ord_1'), { paymentStatus: 'paid' })` -> `PERMISSION_DENIED`.
11. **Shadow Field Injection**: Admin or visitor attempts to write an undeclared field `{ isAdminOverride: true }` onto `/products` or `/orders` -> `PERMISSION_DENIED`.
12. **ID Poisoning / Oversized Payload**: Attempt to write `/products/../../evil` or a 2MB `description` string -> `PERMISSION_DENIED`.

## 3. Test Runner Reference
See `firestore.rules.test.ts` for the verification suite testing all 12 adversarial payloads against the Firebase Emulator (`@firebase/rules-unit-testing`).
