import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "UniConnect Admin Portal",

  description:
    "AI-Assisted University Announcement Management System for North Eastern Mindanao State University",

  keywords: [
    "UniConnect",
    "AI-Assisted University Announcements",
    "University Announcement Management System",
    "North Eastern Mindanao State University",
    "NEMSU",
    "Student Announcements",
    "Thesis Project",
  ],

  authors: [
    { name: "UniConnect Development Team" },
  ],

  openGraph: {
    title: "UniConnect Admin Portal",
    description:
      "AI-Assisted University Announcement Management System for North Eastern Mindanao State University",
    siteName: "UniConnect",
    type: "website",
  },

  twitter: {
    card: "summary",
    title: "UniConnect Admin Portal",
    description:
      "AI-Assisted University Announcement Management System",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
        <SonnerToaster />
      </body>
    </html>
  );
}
