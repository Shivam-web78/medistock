# MediStock

## What is included
- **Admin** (team `admins` only): dashboard, inventory (search, filters, sort, pagination, add/edit/delete, bulk stock adjustment), Excel import (sheet pick, auto + manual column mapping, row validation, duplicate detection, preview, 4 import modes, confirmation, batched import, summary, error file, import history with undo), expiry/low/out-of-stock alerts with Excel and PDF export, 7 PDF reports (download or print), shop settings (licence details, per-field public approval, logo, private licence documents), QR code (PNG, SVG, printable poster), profile and password change.
- **Public site** (no login): search batch disclosures by medicine, salt, brand, manufacturer or batch number; shows manufacturer, brand, generic name, batch, expiry, availability status, PTR and PTC, plus shop information, privacy policy and terms.
- **Safety:** batch-level stock, unique batch identity enforced by the database, no negative quantity, expired stock never shown as available, append-only audit log and stock movements. Public data is mirrored to separate collections (`public_catalog`, `public_batches`, `public_shop`); batch disclosures do not include quantity, supplier or purchase price.

## Setup
1. Appwrite Console: create a project, add a **Web platform** (host `localhost`, later your Vercel domain).
2. Create an **API key** with scopes: databases, collections, attributes, indexes (read+write) and teams (read+write).
3. `cp .env.example .env` and fill `VITE_APPWRITE_PROJECT_ID` and `APPWRITE_API_KEY`.
4. `npm install` then `npm run setup:appwrite` (creates team `admins`, database, collections, indexes, permissions).
5. Console → **Auth → Users**: create your admin user (email + password). Then **Auth → Teams → Administrators → add that user**.
6. Console → **Auth → Security**: disable public sign-ups (nobody can register themselves).
7. `npm run dev` → open `/admin/login`.
8. Sign in → **Shop settings**: fill details, tick what may be public, **Save settings**. Then add medicines or use **Excel import**. PTR and PTC are separate optional fields; PTR imports do not expose purchase price. Open `/` to see the public site.

For an existing installation, rerun `npm run setup:appwrite` after upgrading to add PTR/PTC fields and `public_batches`. Then open **Admin → Shop settings → Rebuild public catalog** once to publish existing batches. Previously imported purchase costs are never copied into PTR automatically.

## Security notes
- Real enforcement is Appwrite permissions (`team:admins`); `RequireAdmin` is only a UI guard.
- `APPWRITE_API_KEY` is used only by the setup script. Never add it to Vercel or any `VITE_` variable. Revoke it after setup.
- `audit_logs` and `stock_movements` allow create+read only, so admins cannot edit or delete history.
- Duplicate batches are blocked by a unique index on `uniqueKey` (code or name + batch number).
- Public batch disclosures are limited to medicine, brand, generic, manufacturer, batch number, expiry, status, PTR and PTC. Quantity, supplier and purchase price remain private.

## Nightly refresh (recommended)
Public availability is recalculated whenever stock changes. A batch that *expires* does not change stock, so deploy `functions/daily-catalog-refresh` as an Appwrite Function (Node 18+), schedule `0 1 * * *`, give it scopes `documents.read` and `documents.write`, and set variable `DATABASE_ID=medistock`. Until then the public page already hides any entry whose earliest batch has expired, and **Shop settings → Rebuild public catalog** refreshes it on demand.

## Import recovery
Every import is recorded in `import_history`. Rows that failed are kept in `import_error_rows` and in the downloadable error file. **Import history → Undo** deletes the batches that import created and reverses the quantity changes it made (every change is in `stock_movements`). Re-importing the same file with the same mode is blocked unless you tick "Import again".

## Deploy (Vercel)
Import the GitHub repo, set the three `VITE_` variables, add the Vercel domain as a Web platform in Appwrite. `vercel.json` handles SPA routing.

## Known limits
- **Email/SMS alerts are not built.** Alerts appear in the app; nothing is sent, so nothing can be wrongly reported as sent.
- Licence documents can be uploaded and deleted here; open them from the Appwrite Console (private bucket `licence_docs`).
- PDFs print prices as "Rs" (standard PDF fonts lack the rupee sign).
- Dashboard "units in stock" sums quantities page by page; fine for thousands of batches.
- Imports run in the browser (up to 5 MB / 20,000 rows). Keep the tab open until it finishes; if it stops, check Import history.
- Privacy policy and terms are generic templates. Have them reviewed. Nothing here claims compliance with any government order: add and verify your own licence details.
- Written without running `npm install` here (no network). Syntax was checked; run `npm run build` once and send me any errors.
