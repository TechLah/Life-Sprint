import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "刻意精进 | Life Sprint",
  description: "用每日复盘驱动持续改进。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
