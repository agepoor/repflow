---
paths:
  - '/*.html'
  - 'robots.txt'
  - 'sitemap.xml'
  - 'icons/**'
---

# Pages, search engines and link previews

- `index.html` is the app; `privacy.html` is the privacy policy, a static page without scripts.
- Each page names its `https://punchpace.app/…` address as canonical (the old addresses serve the same files).
- `index.html` has the Open Graph tags; `robots.txt` and `sitemap.xml` sit at the root.
  Add a new page to the sitemap.
- `favicon.ico` and the preview image `og-image.png` (1200×630) are base64 in `icons/`, like the install icons; `build.sh` decodes them.
