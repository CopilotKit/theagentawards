import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Hanken_Grotesk } from "next/font/google";
import "@copilotkit/react-core/v2/styles.css";
import "./globals.css";

const display = Big_Shoulders({ variable: "--font-display", subsets: ["latin"] });
const sans = Hanken_Grotesk({ variable: "--font-sans", subsets: ["latin"] });

// The same line as the ballot's opening, so a shared link reads like the page.
const description =
  "Let's celebrate the agents, models and moments that defined 2026. Tap your picks, or ask your agent to cast them.";

// The icon and the link preview image are the files beside this one:
// icon.svg, apple-icon.png, opengraph-image.png and twitter-image.png.
export const metadata: Metadata = {
  metadataBase: new URL("https://taa.copilotkit.ai"),
  title: "The Agent Awards",
  description,
  openGraph: {
    title: "The Agent Awards",
    description,
    url: "/",
    siteName: "The Agent Awards",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "The Agent Awards", description },
};

export const viewport: Viewport = { themeColor: "#000000", viewportFit: "cover" };

/*
 * Direction: an awards-night ballot in the manner of The Game Awards.
 * World: black ground, white type, one baroque gold. Gold is only for frames,
 *   the pick, and the winner.
 * Structure: a title card for each category, then its nominees as image tiles,
 *   two across on a phone, in chamfered deco frames.
 * Moment: a pick opens its gold frame from the centre like a pair of wings,
 *   over a short sunburst. An agent's ballot lands category by category.
 * Not here: glows, gradient type, rounded cards, borrowed Game Awards art.
 */
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${sans.variable} ${display.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}
