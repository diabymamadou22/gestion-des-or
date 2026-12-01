# Security Specification — SanuGold Mali

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are denied (`allow read, write: if false`).
2. **Shop Ownership & Membership**: Every sub-resource under `/shops/{shopId}` belongs to an existing parent shop (`exists(/databases/$(database)/documents/shops/$(shopId))`), carries matching `shopId` and `ownerId`, and restricts access exclusively to the shop `ownerId`, bounded `memberUids` (`size() <= 20`), or a verified platform admin.
3. **Zero Self-Escalation**: Users cannot create or elevate their own role to `admin` in `/users/{userId}` unless they are already an admin, nor can an employee add themselves to a shop's `memberUids` or overwrite `ownerId`.
4. **PII Isolation**: Email, phone, and PIN hash reside strictly in `/users/{userId}/private/{docId}` readable/writable only by `isOwner(userId)` or `isAdmin()`.
5. **Terminal & Audit Immutability**: Once a `GoldTransaction` is `cancelled`, non-admins cannot re-activate or modify it. `AuditLog` entries are append-only (no `update` or `delete` by non-admins).
6. **Temporal Integrity**: `createdAt` and `updatedAt` are strictly enforced via `request.time` on create/update, and `createdAt` is immutable on update.
7. **ID & Payload Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string/array field enforces explicit `.size()` limits to prevent resource exhaustion.
8. **Equipment & Supply Threshold Integrity**: Every `SupplyStockItem` under `/shops/{shopId}/supplyItems/{itemId}` enforces non-negative `quantity` and `minThreshold`, valid category enum, and strict shop membership ownership.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Ghost Field Shadow Write on Shop**: `{ id: "s1", name: "Test", ..., isVerified: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Privilege Escalation on User Create**: Non-admin creates `/users/u2` with `role: "admin"` -> Blocked by role gate.
3. **Identity Spoofing on Transaction**: Employee creates transaction with `createdByUid: "otherUid"` -> Blocked by `createdByUid == request.auth.uid`.
4. **ID Poisoning**: Document ID `"a".repeat(200)` or `"bad/id$"` -> Blocked by `isValidId()`.
5. **Client-Side Timestamp Forgery**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> Blocked by `incoming().createdAt == request.time`.
6. **Cross-Tenant Read/List**: Signed-in user B lists `/shops/shopA/transactions` where `ownerId != B` and `B not in memberUids` -> Blocked by `allow list`.
7. **PII Snooping**: User B reads `/users/userA/private/info` -> Blocked by `isOwner(userId)`.
8. **Employee Rate Manipulation**: Employee updates `/shops/shopA` `buyPrice24kXof` -> Blocked by owner/admin-only shop update rule.
9. **Terminal State Bypass**: Employee updates cancelled transaction back to `status: "active"` -> Blocked by terminal state lock.
10. **Audit Log Tampering**: User deletes or updates `/shops/shopA/auditLogs/log1` -> Blocked by append-only audit rule.
11. **Unbounded Array Injection**: Shop created with `memberUids` of 25 strings or non-string element -> Blocked by `size() <= 20` and element type guard.
12. **Unverified Email Spoof**: Token with `email: "diaby607622@gmail.com"` or `"diabymamadou3344@gmail.com"` and `email_verified: false` -> Blocked by `request.auth.token.email_verified == true`.
