# Imvest administrator asset management

## What the admin workspace does

The Management view includes an **Asset administration** workspace for accounts with the Firebase Authentication custom claim `admin: true`. Administrators can:

- Create, edit, publish, archive, search and delete marketplace asset listings.
- Set the asset category, code, title, unit price, target profit rate, minimum target rate, term, available/total inventory, operator region, risk label and description.
- Select a real JPG, PNG, WebP or AVIF image from their device. The binary image is uploaded to Firebase Storage with progress feedback; the app stores its resulting storage path and download URL. There is no manual image-URL field.
- Keep draft and archived listings hidden from public marketplace queries. Published Firestore listings are loaded into the marketplace and detail/compare flows.

All monetary values are stored as integer cents and profit-rate inputs as integer basis points. The target rate is an administrative assumption, not a guaranteed return, valuation, verified operator yield or promise to investors.

## Required Firebase deployment

1. Confirm the Firebase project used by `firebase-applet-config.json` has Cloud Firestore and Firebase Storage enabled and billing/quotas configured appropriately.
2. Install and authenticate the Firebase CLI in a trusted administrator workstation.
3. From the repository root deploy the included rules:

   ```bash
   firebase deploy --only firestore:rules,storage
   ```

4. Confirm the Firebase Storage bucket is set in the Firebase app configuration. If Storage is not enabled for the project, enable it in Firebase Console before deploying the rules.
5. Do not relax the rules to make uploads work. Asset writes require the Firebase ID token custom claim `admin: true`.

## Granting administrator access

Admin access is deliberately not self-service. A normal signed-in user cannot promote themselves through the app or by writing a Firestore document.

A trusted operator with Firebase Admin SDK credentials should assign the custom claim to a verified administrator UID using a secure server or private administrative workstation. Example Node.js code (run outside the browser; never commit service-account credentials):

```js
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

initializeApp({ credential: applicationDefault() });

const uid = process.env.IMVEST_ADMIN_UID;
if (!uid) throw new Error('Set IMVEST_ADMIN_UID to the verified administrator UID');

const auth = getAuth();
const user = await auth.getUser(uid);
const claims = { ...user.customClaims, admin: true };
await auth.setCustomUserClaims(uid, claims);
console.log(`Admin claim assigned to ${uid}; user must refresh their ID token.`);
```

To revoke access, set `admin: false` (or remove the claim) through the same trusted process. The user must sign out and back in or refresh their token. Keep the list of admin UIDs under organizational control and use MFA on administrator accounts.

## Data and financial safety

- Asset records are stored in Firestore collection `assets`.
- Uploaded image objects are stored under `assets/{assetId}/` in Firebase Storage.
- Firestore rules allow public reads only for records whose status is `published`; admins can read drafts and archived records.
- Firestore and Storage writes/deletes require the admin custom claim.
- The current administrator console manages catalogue records only. It does not create investment contracts, reserve inventory for investors, accept money, validate asset ownership, calculate realized operator cashflows, settle returns, or authorize payouts.
- Before an asset is made investable, add independent due diligence, ownership and operator evidence, insurance, financial model review, compliance approvals, versioned contract terms and server-side inventory reservation/settlement. A published marketplace card is not an investment offer approval.

## Operational checklist

- [ ] Deploy Firestore and Storage rules to the correct Firebase project.
- [ ] Enable Firebase Storage and verify its configured bucket.
- [ ] Grant the admin custom claim to an approved UID using Firebase Admin SDK.
- [ ] Sign out/in and confirm the Asset administration panel appears.
- [ ] Upload a small test image, save a draft, and verify it is absent from public marketplace.
- [ ] Publish the test record and verify it appears in marketplace, details and comparison.
- [ ] Verify a normal user cannot create/update/delete asset records or upload/delete asset images.
- [ ] Remove the test asset and image after validation.
