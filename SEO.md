# Clutch Kitchen search and sharing

Use the combined Express deployment with SERVE_STOREFRONT=true. Set FRONTEND_URL to the public HTTPS origin without a trailing slash. Render's external address is used until a custom origin is configured. When changing domains, check sign-in, cookies and recovery links and redirect the old hostname to the preferred domain. Static previews deliberately request no indexing.

## Launch checks

1. Verify the phone, pickup location, Instagram and TikTok in frontend/seo.mjs against the owner profile. Update these public details there when they change.
2. Open /robots.txt and /sitemap.xml on the public site. The sitemap should list only home, menu, catering, about and policies with the correct hostname.
3. Verify domain ownership in Google Search Console and submit sitemap.xml. Inspect / and /menu using the live URL test. Check the homepage with Google's Rich Results Test.
4. Verify the Google Business Profile and keep its hours, pickup location, photos, menu and order links current.
5. Paste public links into a WhatsApp draft and check the preview. Never share private tracking or reset links for testing. If the card changes, use a new image filename in frontend/seo.mjs and update the route test to avoid stale previews.

## Repeatable checks

Build with npm run build --prefix frontend from the repository root. In backend run node --env-file=.env.local scripts/render-qa.js with the normal test configuration. The test uses a placeholder production hostname, checks the HTML before JavaScript runs and reads the configured storefront. It does not submit pages to Google or send messages.
