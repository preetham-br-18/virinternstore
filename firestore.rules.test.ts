/**
 * Adversarial Security Rules Verification Specification (Dirty Dozen)
 * Intended for execution with @firebase/rules-unit-testing against Firestore Emulator.
 */
export const AUTHORIZED_ADMIN_UID = 'EKi4xjwgWEQNyU0dNHlUqhCv4Uu1';

export const dirtyDozenCases = [
  { name: '1. Non-admin product create', expect: 'PERMISSION_DENIED' },
  { name: '2. Unauthenticated category delete', expect: 'PERMISSION_DENIED' },
  { name: '3. Public unpublished product read', expect: 'PERMISSION_DENIED' },
  { name: '4. Public unfiltered product list scrape', expect: 'PERMISSION_DENIED' },
  { name: '5. Public productSecrets read', expect: 'PERMISSION_DENIED' },
  { name: '6. Public orders list PII scrape', expect: 'PERMISSION_DENIED' },
  { name: '7. Price tampering on order create', expect: 'PERMISSION_DENIED' },
  { name: '8. Payment status spoofing (paid) on order create', expect: 'PERMISSION_DENIED' },
  { name: '9. Order create on coming-soon/unpublished product', expect: 'PERMISSION_DENIED' },
  { name: '10. Non-admin order paymentStatus update', expect: 'PERMISSION_DENIED' },
  { name: '11. Shadow field injection on product/order write', expect: 'PERMISSION_DENIED' },
  { name: '12. Path ID poisoning or oversized payload', expect: 'PERMISSION_DENIED' },
];
