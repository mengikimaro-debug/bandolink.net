# BandoLink Firestore Security Specification

## 1. Data Invariants
1. **Workspace Isolation & PII Protection**: All operator billing data (`vouchers`, `routers`, `accessPoints`, `orders`, `sessions`, `settings`, `profile`, `subscriptions`, `subscriptionInvoices`) lives under `/workspaces/{ownerId}/...` and is strictly readable and writable only by the verified owner (`request.auth.uid == ownerId && request.auth.token.email_verified == true`) or a verified admin (`isAdmin()`).
2. **Public Catalog vs Private PII**: `/publicPlans/{planId}` contains zero PII and is publicly readable for the website and captive portal, while writes require a verified owner or admin. `/leads/{leadId}` allows validated public `create` (for website inquiries with `status == 'New'`) while `get`, `list`, `update`, and `delete` are strictly restricted to `isAdmin()`.
3. **Relational Integrity**: Every `AccessPoint` created under `/workspaces/{ownerId}/accessPoints/{apId}` must reference an existing `MikrotikRouter` document under `/workspaces/{ownerId}/routers/$(routerId)` (or explicit `'standalone'` mode).
4. **Terminal State Locking**: Once a `PaymentOrder` or `SubscriptionInvoice` reaches `'Paid'` or `'Failed'`, non-admin updates cannot alter its `status` or `amountTzs`. Once a `Voucher` is `'Used'` or `'Revoked'`, non-admin updates cannot revert it to `'Active'`.
5. **Temporal & Identity Immutability**: `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must match `request.time`. Monthly subscription fees are validated strictly against fixed tiers (`15000` or `30000` TZS/mo).

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-Tenant Voucher Read**: Authenticated user B reads `/workspaces/userA/vouchers/V1`.
2. **Shadow Field Injection on Plan**: Creating `/publicPlans/p1` with extra ghost field `isAdminPlan: true`.
3. **Identity Spoofing on Router**: User A creating `/workspaces/userA/routers/r1` with `ownerId: "userB"`.
4. **Unverified Admin Email Spoof**: User with `email: "mengikimaro@gmail.com"` and `email_verified: false` listing `/leads`.
5. **Lead PII Enumeration**: Standard signed-in user attempting `list` or `get` on `/leads`.
6. **Orphaned Access Point**: Creating an AP under `/workspaces/userA/accessPoints/ap1` pointing to a non-existent `routerId: "missing_router"`.
7. **ID Poisoning**: Creating a document with a 200-character invalid ID containing spaces/slashes.
8. **Negative Price Injection**: Creating a `publicPlans` doc with `priceTzs: -500` or tampering `monthlyFeeTzs` outside `[15000, 30000]`.
9. **Client Timestamp Forgery**: Creating a voucher or subscription profile with a backdated client timestamp instead of `serverTimestamp()`.
10. **Terminal Order / Invoice Mutation**: Updating a `Paid` order or subscription invoice back to `Pending` as non-admin.
11. **Value Poisoning on Update**: Updating `status` on an AccessPoint or Subscription to `"HackedStatus"` (outside enum).
12. **Immutable Field Overwrite**: Updating a `MikrotikRouter` or `OperatorSubscription` while changing `ownerId` or `createdAt`.
