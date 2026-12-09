import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/theme/ThemeProvider';

const inter = Inter({ subsets: ['latin', 'cyrillic'] });
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

export const metadata: Metadata = {
  title: 'МоиРасходы — Персональный трекер финансов',
  description:
    'PWA-трекер личных финансов для Сбербанка, Альфа-Банка, Халвы, Яндекс Пэй и Яндекс Сплита',
  manifest: `${basePath}/manifest.json`,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'МоиРасходы',
  },
  icons: {
    icon: `${basePath}/icons/icon-192.svg`,
    apple: `${basePath}/icons/icon-192.svg`,
  },
};

export const viewport: Viewport = {
  themeColor: '#07080D',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-accent="emerald" className="dark">
      <body className={`${inter.className} antialiased bg-[#07080D] text-[#F4F6FB]`}>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
