# Clutch Kitchen frontend

Run npm ci and npm run dev with the Express backend on 127.0.0.1:3001. Vite proxies /api locally. On Vercel set VITE_API_URL to the Render HTTPS origin without a trailing slash. Do not put database or payment secrets here.

The storefront reads the sample catalog from Supabase via Express, with local fallback. /architecture shows the supplied target design. The bag is stored for the current tab. Without test configuration checkout uses a simulation. With test settings it redirects to Paystack and checks status via Express. The admin dashboard requires API authentication. Menu edits and submitted catering requests persist in Supabase. Demo references use tab storage. CK references use server-side tracking.

The storefront chat is a guided assistant, not a generative AI or a live human agent. It reads the current menu and catering packages, can add a standard serving to the existing bag, and links customers to checkout for customization and payment. Pickup times are confirmed by the kitchen; emoji feedback is shared with the configured WhatsApp contact when available.
