import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "./theme-provider";

export const metadata: Metadata = {
  title: "TCO to Byteplus - Cloud Cost Calculator",
  description: "Compare Total Cost of Ownership from AWS, GCP, Azure to Byteplus Cloud",
};

// Inline script to prevent FOUC (flash of unstyled content) — runs before paint
const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('tco-theme');
    if (stored === 'light') {
      document.documentElement.classList.add('light');
    } else if (stored === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.add(prefersDark ? 'dark' : 'light');
    }
  } catch(e) {
    document.documentElement.classList.add('dark');
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
