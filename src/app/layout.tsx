import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ProposalAI — Government Contract Proposal Generator",
  description:
    "Generate winning government contract proposals. Scrape your website, parse capability statements and RFPs, then let Claude write the proposal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-gray-950 text-gray-100">
        {children}
      </body>
    </html>
  );
}
