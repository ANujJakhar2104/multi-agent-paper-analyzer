import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Research Brief — Multi-Agent Paper Analyzer",
  description: "Boss Agent orchestrates Analyzer, Summarizer, Citation, and Insights agents with automated review & iteration.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
