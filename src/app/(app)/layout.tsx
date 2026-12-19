import type { Metadata, Viewport } from 'next';
import { Albert_Sans } from 'next/font/google';
import { STATUS_BAR_COLORS, THEME_SCRIPT } from '@/lib/theme';
import '../globals.css';

const albertSans = Albert_Sans({
  subsets: ['latin'],
  variable: '--font-albert-sans',
});

export const metadata: Metadata = {
  title: 'KetoLog — Conversational Keto Tracker',
  description:
    'Mobile-first keto food logging PWA powered by Gemini and Google Health.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    // The top bar is pale in light mode, where translucent's white text would vanish
    statusBarStyle: 'default',
    title: 'KetoLog',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: STATUS_BAR_COLORS.light },
    { media: '(prefers-color-scheme: dark)', color: STATUS_BAR_COLORS.dark },
  ],
  colorScheme: 'light dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Keeps the food input above the on-screen keyboard on Android
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // THEME_SCRIPT adds data-theme before React starts
    <html lang="en" className={albertSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh font-sans">
        {children}
      </body>
    </html>
  );
}
