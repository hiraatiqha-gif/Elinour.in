This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Backend setup (Supabase + Meta CAPI)

1. Create a Supabase project. Copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key and service-role key. Add the same vars in Vercel → Project → Settings → Environment Variables.
2. In the Supabase SQL editor, run the files in `supabase/migrations/` in order (`0001`, `0002`, `0003`).
3. Products are managed in the admin dashboard (the original catalogue has already been imported, and its photos live in the `product-images` Storage bucket).
4. Create the admin user: Supabase → Authentication → Users → *Add user* (email + password). Then run in the SQL editor:
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'you@example.com';
   ```
5. Sign in at `/admin`.
6. Meta: set `NEXT_PUBLIC_META_PIXEL_ID` and `META_CAPI_ACCESS_TOKEN` (Events Manager → your Pixel → Settings → *Generate access token*). While testing, set `META_TEST_EVENT_CODE` and watch Events Manager → Test Events. Remove it in production.

Products are cached with the `products` tag and revalidated automatically whenever something is saved in the admin.

To test every admin action end to end (uses a temporary admin and test product, cleans up after itself):

```bash
npm run build && npm start
node --env-file=.env.local scripts/test-admin-actions.mjs
```

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
