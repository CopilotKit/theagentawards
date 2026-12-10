import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Hanken_Grotesk } from "next/font/google";
import "@copilotkit/react-core/v2/styles.css";
import "./globals.css";

const display = Big_Shoulders({ variable: "--font-display", subsets: ["latin"] });
const sans = Hanken_Grotesk({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "The Agent Awards",
  description:
    "Six categories. Vote by hand, or let your agent vote for you over WebMCP.",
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
