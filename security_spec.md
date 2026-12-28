# Security Specification — SIDRetail Cloud

## 1. Data Invariants
- Every store workspace document `/stores/{storeId}` and all nested subcollections are owned exclusively by the authenticated Firebase user whose `uid == storeId` (with `email_verified == true` for writes).
- Every document in every subcollection MUST carry `ownerId == request.auth.uid`, immutable after creation.
- All document IDs (`storeId`, `branchId`, `productId`, etc.) must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
- All timestamps (`createdAt`, `updatedAt`) are strictly validated against `request.time`.
- Every string field has an explicit `.size()` upper bound; every array field has a bounded `.size() <= MAX` check and validates element 0 when non-empty.
- Strict key allowlisting (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) blocks shadow fields.
- Terminal `tutup` shifts cannot be edited after closing (except by verified admin).
- Extended ERP/POS `moduleRecords` documents strictly enforce an allowlist of 37 module keys (including `promo_rule`, `sales_order`, `trade_in`, `perakitan`, `konsinyasi_in`, `konsinyasi_out`, `shipping`, `serial_number`, `price_history`, `item_inout`, `numbering_cfg`), and employee `permissions` lists are capped at `<= 60`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Cross-Tenant Read**: User B attempts `get /stores/USER_A/products/p1` -> `PERMISSION_DENIED`.
2. **Cross-Tenant List**: User B attempts `list /stores/USER_A/sales` -> `PERMISSION_DENIED`.
3. **Owner Spoofing**: User A creates product with `ownerId: "USER_B"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A creates product with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: User A writes `/stores/USER_A/products/<1500 char string>` -> `PERMISSION_DENIED`.
6. **Unverified Email Write**: User with `email_verified: false` attempts `create` on `/stores/USER_A/sales/s1` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A creates category with `createdAt` set to past string/number instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: User A updates product modifying `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Value Poisoning**: User A updates `sellPrice` to a string `"gratis"` -> `PERMISSION_DENIED`.
10. **Unbounded Array**: User A creates sale with 1000 items (`items.size() > 50`) -> `PERMISSION_DENIED`.
11. **Terminal Shift Reopen**: User A updates a shift whose status is already `tutup` -> `PERMISSION_DENIED`.
12. **Blanket Unauthenticated Access**: Anonymous unauthenticated client reads `/stores/USER_A` -> `PERMISSION_DENIED`.
