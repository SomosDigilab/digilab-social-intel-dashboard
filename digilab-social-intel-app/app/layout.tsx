import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "digilab-social-intel Dashboard",
  description:
    "Production-ready social media intelligence dashboard for Instagram, TikTok, YouTube, and Facebook.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
