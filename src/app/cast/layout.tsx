import type { Metadata } from 'next';
import './display.css';

export const metadata: Metadata = {
  title: 'KetoLog on your display',
  robots: { index: false },
};

/**
 * The page a Nest display opens. It has its own layout because it shares
 * nothing with the phone app: no theme, no sign-in and no app styles.
 */
export default function CastLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* Google's code has to be there before the page starts */}
        <script src="https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
