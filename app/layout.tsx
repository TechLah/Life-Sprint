import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Life Sprint | 刻意精进",
  description: "把每日经历转化为个人经验、模式与原则。",
  applicationName: "Life Sprint",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Life Sprint",
  },
  formatDetection: { telephone: false },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#f4f6f2",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hans">
      <body>{children}</body>
    </html>
  );
}
