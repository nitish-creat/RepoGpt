import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";

export const brandSans = Geist({
  subsets: ["latin"],
  variable: "--font-next-brand-sans",
  display: "swap",
});

export const brandMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-next-brand-mono",
  display: "swap",
});

export const brandSerif = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin"],
  variable: "--font-next-brand-serif",
  display: "swap",
});

export const brandFontVariablesClass = `${brandSans.variable} ${brandMono.variable} ${brandSerif.variable}`;
