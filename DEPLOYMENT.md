# Deployment Guide — GitHub Pages + Cloudflare

This application builds into a pure static web bundle (`dist/`) with **zero backend, database, or runtime API dependencies**, and uses relative asset paths (`base: './'`) so the same build works seamlessly on both a GitHub Pages repository subpath (`https://<username>.github.io/<repo>/`) and a custom domain (`https://example.com/`).

---

## Important Privacy Notice Before Publishing

**GitHub Pages sites are generally public on the internet**, even if you use a private or obscure URL. A secret URL is **not** access control.

Before pushing personal names, love letters, relationship dates, or personal photographs in `src/config/personalization.ts` or `public/photos/`:

1. Decide what you are comfortable hosting publicly.
2. Notice `<meta name="robots" content="noindex, nofollow" />` is already included in `index.html` to discourage search-engine indexing, **but that does not prevent direct access**.
3. If you want genuine access control on your custom domain, put the site behind **Cloudflare Zero Trust → Access** (free tier supports email one-time PIN allowlisting — e.g. only his email address can view the site!).

---

## 1. Local Build Verification

```bash
npm ci
npm run build
npm run preview
```

---

## 2. GitHub Pages Setup (via GitHub Actions)

The included workflow [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) builds and publishes `dist/` automatically on pushes to `main`.

1. Push this repository to GitHub (`main` branch).
2. Open your repository on GitHub → **Settings** → **Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Trigger a push to `main` (or manually run the workflow under **Actions → Deploy to GitHub Pages → Run workflow**).

### Using a Custom Domain with GitHub Actions

If you connect a custom domain:

1. Create a file named `public/CNAME` (no file extension) containing **only** your domain name, e.g.:
   ```text
   christmas.yourdomain.com
   ```
   Because Vite copies everything inside `public/` into `dist/`, placing `CNAME` in `public/` prevents GitHub Actions deployments from wiping out your custom domain setting.
2. In GitHub **Settings → Pages → Custom domain**, enter the exact same domain and click **Save**.

---

## 3. Cloudflare DNS & HTTPS Configuration

In the Cloudflare Dashboard for your domain → **DNS → Records**:

### Option A — Subdomain (Recommended, e.g. `winter.yourdomain.com`)

| Type  | Name     | Target                  | Proxy Status |
|-------|----------|-------------------------|--------------|
| CNAME | `winter` | `<username>.github.io`  | Start **DNS only (grey)** until GitHub verifies HTTPS, then switch to **Proxied (orange)** |

### Option B — Apex / Root Domain (`yourdomain.com`)

Add GitHub Pages' official IPv4 `A` records (and optional IPv6 `AAAA` records):

- **A** `@` → `185.199.108.153`
- **A** `@` → `185.199.109.153`
- **A** `@` → `185.199.110.153`
- **A** `@` → `185.199.111.153`

Optional IPv6 **AAAA** `@`:
- `2606:50c0:8000::153`
- `2606:50c0:8001::153`
- `2606:50c0:8002::153`
- `2606:50c0:8003::153`

### SSL/TLS & Redirect Loop Prevention

1. Wait until GitHub Pages finishes issuing its Let's Encrypt certificate and **Enforce HTTPS** is checked in GitHub Settings → Pages (temporarily keeping the Cloudflare DNS record **DNS only / grey cloud** speeds this up).
2. Switch the Cloudflare DNS record to **Proxied (orange cloud)**.
3. In Cloudflare **SSL/TLS → Overview**, set encryption mode to **Full (strict)**.
   - *Never use "Flexible" while GitHub Pages enforces HTTPS — that causes an infinite `ERR_TOO_MANY_REDIRECTS` loop.*
4. In Cloudflare **SSL/TLS → Edge Certificates**, turn **Always Use HTTPS** **On** and **Automatic HTTPS Rewrites** **On**.

### Caching Recommendations (Cloudflare)

- Vite fingerprints JS/CSS assets inside `dist/assets/` (safe for long immutable caching).
- Keep `index.html` and `models/manifest.json` on standard / short cache TTL so personalization or newly added 3D models appear immediately after redeploying (or purge Cloudflare cache after updates).
- Binary `.glb` models in `public/models/` benefit from Cloudflare edge caching and Brotli/gzip transfer compression automatically when proxied.
