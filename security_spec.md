# ChatOAU Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Verified Ownership Only**: Every document under `/users/{userId}`, `/users/{userId}/chats/{chatId}`, and `/users/{userId}/chats/{chatId}/messages/{messageId}` requires `request.auth != null` and `request.auth.token.email_verified == true` and `request.auth.uid == userId`.
2. **PII Isolation**: User profile fields (`email`, `firstName`, `lastName`, `nickname`, `username`) are strictly owner-only (`get` only, no `list`, no cross-user reads). `email` must match `request.auth.token.email`. `PartnerRequest` documents containing `applicantEmail` and private submission details are readable only by their `ownerId` or the verified Admin (`ibrahimglory14@gmail.com`).
3. **Referential Integrity (Master Gate)**:
   - A `ChatThread` cannot be created or updated unless `/users/{userId}` exists (`exists(...)`).
   - A `ChatMessageDoc` cannot be created unless the parent `/users/{userId}/chats/{chatId}` exists after the write (`getAfter(...)`) and is owned by `request.auth.uid`.
   - A `PartnerRequest` cannot be created unless the verified requester has a `/users/{uid}` profile (`exists(...)`).
4. **Immutable Ownership & Timestamps**:
   - `uid`, `ownerId`, `id`, `chatId`, `requestId`, `publishedBy`, `applicantEmail`, and `createdAt` cannot be modified after creation.
   - `createdAt` and `updatedAt` must strictly equal `request.time` (server timestamp).
5. **Admin-Only Publishing & Approval**:
   - Only verified Admin (`request.auth.token.email == 'ibrahimglory14@gmail.com' && request.auth.token.email_verified == true`) can update `PartnerRequest.status` (`pending` -> `approved`/`rejected`) or create, edit, deactivate, or delete `/partnerListings/{listingId}`.
6. **Strict Schema & Size Limits**:
   - All document IDs (`userId`, `chatId`, `messageId`, `requestId`, `listingId`) must match `^[a-zA-Z0-9_-]+$` and be `<= 128` chars.
   - Shadow/unknown fields are rejected via `keys().hasAll(...) && keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
   - String lengths and `attachments` array (`<= 4` maps) are strictly bounded.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Profile**: Creating `/users/userA` while authenticated as `userB` -> `PERMISSION_DENIED`.
2. **Email Spoofing / Unverified Email**: Creating `/users/userA` or admin listing when `request.auth.token.email_verified == false` or `email != request.auth.token.email` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: Creating `/users/userA` with an extra field `"isAdmin": true` -> `PERMISSION_DENIED`.
4. **PII Cross-User Read**: `get` on `/users/userA` or `/partnerRequests/req1` as non-owner non-admin `userB` -> `PERMISSION_DENIED`.
5. **User Collection Scraping**: `list` on `/users` as any authenticated user -> `PERMISSION_DENIED`.
6. **Orphaned Chat Thread**: Creating `/users/userA/chats/chat1` before `/users/userA` exists -> `PERMISSION_DENIED`.
7. **Owner Hijack on Chat Thread Update**: Updating `ownerId` or `createdAt` on `/users/userA/chats/chat1` -> `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: Creating a chat, message, partner request, or listing with a client-forged `createdAt` timestamp != `request.time` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Creating a chat or partner request with a 500-char or slash/symbol-laden ID -> `PERMISSION_DENIED`.
10. **Self-Approving Partner Request**: Applicant creating `/partnerRequests/req1` with `status: 'approved'` or updating their own request status -> `PERMISSION_DENIED`.
11. **Non-Admin Partner Listing Injection**: Non-admin user creating or updating `/partnerListings/list1` directly -> `PERMISSION_DENIED`.
12. **Unscoped List Query**: Attempting `list` on `/partnerRequests` without filtering `ownerId == uid` (as non-admin) or `list` on `/partnerListings` including `active == false` drafts (as non-admin) -> `PERMISSION_DENIED`.
