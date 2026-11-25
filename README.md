# StudyPalaceHub

MBBS-abroad consultancy website and Admin CMS built with Next.js, React, PostgreSQL and Drizzle.

**Running it on a new machine with the current content and images:** follow [db-seed/README.md](db-seed/README.md).

Start with the [documentation guides](docs/README.md), [codebase map](CODEBASE_MAP.md), and [agent safety rules](AGENTS.md). For setup see [development setup](docs/12-DEVELOPMENT-SETUP.md); tests require the isolated database/server described in [TESTING_MAP](TESTING_MAP.md). Production infrastructure remains owner-dependent; successful builds alone do not establish readiness.

## Existing bootstrap notes

The notes below are preserved from the original README. Its app/page.tsx path and deployment suggestion are generic scaffold guidance; use the project guides above for current routes and deployment requirements.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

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



for repo size testing use:
```bash
# public me top heavy files
find public -type f -exec du -h {} + | sort -rh | head -20

# type-wise breakdown
find public -type f | sed 's/.*\.//' | sort | uniq -c | sort -rn

# check .next / node_modules properly ignored h ya nhi
git check-ignore -v .next node_modules
```
 
