# Layout PDF Inverter

A fast, 100% client-side web tool to invert PDF colors (**Negative Mode**), convert PDFs to crisp vector **Mono** grayscale, create **N-Up** layouts (`1, 2, 3, 4, 6, 8` pages per sheet), balance **Auto Margins**, rotate pages, add headers/footers/annotations, and filter pages directly in the browser.

## Run Locally

```bash
npm install
npm run dev
```

## Deploy Live via GitHub

### Option 1: GitHub Pages (Included Workflow)
1. Push the contents of this `web` folder to a new GitHub repository (`main` branch).
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. The workflow in `.github/workflows/deploy.yml` will build and publish your site automatically at `https://<your-username>.github.io/<repo-name>/`.

### Option 2: Vercel / Netlify / Cloudflare Pages (Recommended for Custom Domain & Fast SEO)
1. Connect your GitHub repository to **Vercel**, **Netlify**, or **Cloudflare Pages**.
2. Build command: `npm run build`
3. Output directory: `dist`

## Google Search Indexing (SEO)
1. Once live, update `public/sitemap.xml` and `public/robots.txt` (and optionally add `<link rel="canonical" href="https://your-live-url/" />` in `index.html`) with your real live URL.
2. Open **Google Search Console**, add your site URL, verify ownership, and submit `sitemap.xml` + request indexing for your homepage.
