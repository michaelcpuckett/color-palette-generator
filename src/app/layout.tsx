import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Color Palette Generator",
  description:
    "Create OKLCH color palettes and export CSS variables for sRGB and Display P3.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
          try {
            const theme = new URLSearchParams(location.hash.slice(1)).get("theme");
            const mode = theme === "light" || theme === "dark" ? theme : localStorage.getItem("palette-theme");
            if (mode === "light" || mode === "dark") document.documentElement.dataset.theme = mode;
          } catch {}
        `,
          }}
        />
        <meta
          name="description"
          content="Create color palettes and export CSS variables for sRGB and Display P3."
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
