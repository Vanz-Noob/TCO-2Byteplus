import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TCO to Byteplus - Cloud Cost Calculator",
  description: "Compare Total Cost of Ownership from AWS, GCP, Azure to Byteplus Cloud",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
