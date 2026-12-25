# ChatOAU

Smart campus companion for **Obafemi Awolowo University (OAU), Ile-Ife**.

Founded by **Ibrahim Glory Bosede**.

## Key Features
- **AI Campus Assistant**: Fast answers for OAU campus life, courses, fresher clearance, the 5.0 GPA scale, and verified academic calendar updates.
- **Interactive Campus Map**: Step-by-step campus navigation across hostels, lecture halls, cafeterias, and sponsored local spots.
- **OAU Campus Directory**: Official offices, facilities, and verified campus partner listings with shop photos/flyers, WhatsApp, Call, Website, and Map actions.
- **Free OAU Updates & Admin Snapshot**: Students can opt in to free campus update alerts, while the admin dashboard tracks live student, subscriber, and partner counts.
- **Voluntary Support**: Optional Paystack checkout/link and direct bank transfer support options.

## Environment Variables
Copy `.env.example` and configure these in your hosting environment (never commit real keys):
- `GEMINI_API_KEY` — Gemini API key for server-side `/api/chat`
- `APP_URL` — Deployed app URL (e.g., `https://your-app.vercel.app`)
- `VITE_PUBLIC_URL` — Optional public URL used by Share buttons
- `VITE_GOOGLE_MAPS_API_KEY` — Google Maps key (restrict to your domain in Google Cloud Console)
- `PAYSTACK_SECRET_KEY` / `PAYSTACK_PAYMENT_URL` — Optional Paystack checkout or payment link
- `SUPPORT_BANK_NAME`, `SUPPORT_ACCOUNT_NUMBER`, `SUPPORT_ACCOUNT_NAME` — Optional bank transfer details
- `SUPPORT_WHATSAPP` — Optional WhatsApp number (country code + digits)

## Scripts
- `npm run dev` — Start local development server
- `npm run build` — Build production bundle
- `npm run lint` — Type-check the project
