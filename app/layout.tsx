import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PEP Brands | Purchase Order Workspace",
  description:
    "A clear, controlled workflow for creating and reviewing PEP Brands purchase orders.",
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
