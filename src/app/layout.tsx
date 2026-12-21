import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "The Pixel | Personalized Photo Fridge Magnets",
  description: "Turn your favourite photographs into beautiful 50 × 50 mm personalized fridge magnets.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
