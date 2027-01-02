This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Palette evaluation

Run `npm run evaluate` to measure the current generator on the fixed palette
corpus. See the [baseline and design audit](docs/palette-audit.md) for the
results, metric definitions and machine-readable output options.

### Interactive comparison

Run `npm run lab`, then open `tools/palette-lab.html` in a current browser.
The file works offline. Start with a locked hex color or switch to hue and
chroma. Select a shade to compare its values, expand the contrast matrix, or
choose an example below the charts to see where an experiment gains or loses
the most. The aggregate results use the same corpus as `npm run evaluate`.
The baseline uses separate spacing on each side of the brand. Redistributed
steps runs the app's default algorithm, including its per-gamut checks.

The alternative studies remain isolated from the app. The build also writes
`tools/palette-lab-results.json`. After editing only the HTML template, use
`npm run lab -- --render` to reuse those measurements. Run the full command
after changing the generator, sample set, measurements or experiments.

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
