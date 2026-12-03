import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VIRTUAL LAB — Interactive Science Laboratory',
  description: 'Explore science through an interactive 3D virtual laboratory.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uz"><body>{children}</body></html>;
}
