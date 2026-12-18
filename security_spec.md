# SmartPoblacion AI — Firestore Security Specification

## 1. Data Invariants
1. **Master Source of Truth**: `/incidents/{incidentId}` holds privacy-safe barangay incident records (`isPublic == true`). No reporter email, phone number, or real name is stored in any incident document.
2. **Identity Integrity**: Every created incident sets `ownerId == request.auth.uid`, `createdAt == request.time`, and `updatedAt == request.time`. Users must have a verified email (`request.auth.token.email_verified == true`).
3. **Immutability**: `ownerId`, `id`, `ticketCode`, and `createdAt` can never change on update.
4. **Action-Based Updates**: Every update matches an explicit allowlisted action (`admin`, `owner`, `confirm`, `feedback`, `reopen`, or `resolve`) with `affectedKeys().hasOnly(...)` and wraps the entire update in `isValidIncident(incoming())`.
5. **Bounded Arrays & Safe Media**: `beforeBlurRegions.size() <= 12`, `timeline.size() <= 25`, `beforeImageUrl.size() <= 400`, no raw base64 blobs stored in Firestore.
6. **Admin Bootstrapping**: Admin privileges require `email_verified == true` AND either email matching the provisioned owner (`ivansky1997@gmail.com`) or existence of `/admins/$(request.auth.uid)`. Clients cannot write to `/admins`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated Create**: Create `/incidents/inc-evil` without auth -> `PERMISSION_DENIED`.
2. **Spoofed Owner UID**: Create `/incidents/inc-evil` with `ownerId: "other-uid"` -> `PERMISSION_DENIED`.
3. **Unverified Admin Email Spoof**: Request with `email: "ivansky1997@gmail.com"` and `email_verified: false` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field**: Create/update with extra key `isAdminApproved: true` -> `PERMISSION_DENIED`.
5. **Client Timestamp Forgery**: Create with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Create `/incidents/bad id with spaces!!!` or >128 chars -> `PERMISSION_DENIED`.
7. **Base64 Image Bomb**: Create with `beforeImageUrl` > 400 characters -> `PERMISSION_DENIED`.
8. **Unbounded Timeline Overflow**: Update with `timeline` containing 40 entries -> `PERMISSION_DENIED`.
9. **Owner Takeover**: Update `ownerId` on an existing incident -> `PERMISSION_DENIED`.
10. **Self-Assigned Admin**: Create `/admins/{uid}` from client SDK -> `PERMISSION_DENIED`.
11. **Private Record Scraping**: List `/incidents` without `where('isPublic', '==', true)` -> `PERMISSION_DENIED`.
12. **Out-of-Range Coordinates/Score**: Update `urgencyScore: 999` or `status: "deleted"` -> `PERMISSION_DENIED`.
