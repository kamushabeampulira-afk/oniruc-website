# ONIRUC Construction Limited Website

A premium marketing website for **ONIRUC Construction Limited** with a static frontend and a Node/Express backend for the AI assistant and contact form.

## Features

- Modern, responsive landing experience (hero, about, vision & mission, services, projects, why-choose-us, leadership, contact)
- Project gallery with lightbox viewing plus a full named track-record section
- Nine service disciplines, company story, and director profiles sourced from the company profile
- LocalBusiness JSON-LD structured data for SEO
- Contact form API (`/api/contact`) with email delivery via Nodemailer (when configured)
- RAG-powered AI assistant (`/api/chat`) using Pinecone, Hugging Face embeddings, and OpenRouter
- API hardening: origin allow-list, request-size caps, email validation, per-IP rate limits, and graceful shutdown
- Installable PWA icon set and a 1200×630 social sharing card
- Render Blueprint for free-plan deployment (`render.yaml`)

## Project Structure

```text
oniruc-website/
├── backend/
│   ├── data/
│   │   └── ONIRUC_INFO.txt
│   ├── .env.example
│   ├── ingest.js
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── images/            # only images used by the live site
│   ├── apple-touch-icon.png
│   ├── brand-mark.svg
│   ├── config.js
│   ├── favicon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── index.html
│   ├── manifest.webmanifest
│   ├── og-image.jpg
│   ├── robots.txt
│   ├── script.js
│   ├── sitemap.xml
│   └── style.css
├── source-images/         # archive of unused photos; not deployed
├── .gitignore
├── render.yaml
└── README.md
```

## Local Development

### 1. Backend setup

```bash
cd backend
npm install
cp .env.example .env
```

Fill in the required values in `backend/.env`:
- `PINECONE_API_KEY`
- `OPENROUTER_API_KEY`
- `HUGGINGFACEHUB_API_KEY`
- Optional for contact form: `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_RECEIVER`
  - `EMAIL_PASS` must be a Gmail **App Password**, not the normal account password.
  - `EMAIL_RECEIVER` defaults to `EMAIL_USER` when omitted.

Start the API:

```bash
npm start
```

The API runs at `http://localhost:5001` by default. Check it with:

```bash
curl http://localhost:5001/api/health
```

The response reports whether the chat and email features are configured. The API only accepts browser requests from the marketing site and local development origins; add extra origins with the optional comma-separated `CORS_ORIGINS` variable.

### 2. Ingest company knowledge (for chatbot)

Run once locally after configuring Pinecone/Hugging Face/OpenRouter keys:

```bash
cd backend
npm run ingest
```

### 3. Frontend

Open `frontend/index.html` in a browser (or serve the `frontend` folder with any static file server).
`frontend/config.js` automatically uses:
- `http://localhost:5001` for local development
- the deployed Render API URL for production

If your Render API service name differs, update `window.ONIRUC_API_URL` in `frontend/config.js`.

## Deploying to Render (Free Plan)

1. Push this repository to GitHub.
2. In [Render Dashboard](https://dashboard.render.com), click **New → Blueprint** and select the repository.
3. When prompted, add the secret environment variables for `oniruc-api`:
   - `PINECONE_API_KEY`
   - `OPENROUTER_API_KEY`
   - `HUGGINGFACEHUB_API_KEY`
   - `EMAIL_USER` (optional)
   - `EMAIL_PASS` (Gmail App Password, optional)
   - `EMAIL_RECEIVER` (optional)
4. Apply the blueprint. It creates:
   - **`oniruc-api`** (Node web service, `backend/`) — health check: `/api/health`
   - **`oniruc-website`** (static site, `frontend/`)
5. Verify the API: `https://oniruc-api.onrender.com/api/health`
6. Open the site: `https://oniruc-website.onrender.com`

The service names above are referenced by `frontend/config.js` and the sitemap. If Render assigns different URLs, update both files before going live.

> **Note:** On Render's free plan, services can sleep when idle. The first chat/contact request after inactivity may take longer while the service wakes up.

## API behaviour

- `/api/contact` accepts JSON `{ "name", "email", "message" }`; `name` ≤ 120, `email` ≤ 254, `message` ≤ 4000 characters.
- `/api/chat` accepts JSON `{ "question" }`; `question` ≤ 1000 characters.
- Both endpoints are rate-limited per IP (contact: 5 per 15 minutes, chat: 20 per 5 minutes) and return JSON errors with a `Retry-After` header when limited.
- Requests without the configured email credentials return a friendly `503` instead of failing silently.

## Customization Notes

- Update company details, services, and project content in `frontend/index.html` and `backend/data/ONIRUC_INFO.txt`.
- Add project photos to `frontend/images/`; unused source photos live in `source-images/` and are not published.
- After changing `backend/data/ONIRUC_INFO.txt`, re-run `npm run ingest` to refresh chatbot knowledge.
