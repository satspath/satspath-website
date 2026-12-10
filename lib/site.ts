import type { Metadata } from "next";

export const SITE_URL = "https://satspath.com";
export const SITE_NAME = "SatsPath";
export const SITE_DESCRIPTION =
  "Share one Bitcoin identity. SatsPath is an open-source payment discovery and routing protocol for Lightning, on-chain Bitcoin, and Ark.";
export const SOURCE_URL = "https://github.com/Truja503/satspath";

export function buildPageMetadata(
  title: string,
  description: string,
  path: string,
  type: "website" | "article" = "website",
): Metadata {
  const socialImage = "/satspath-social.jpg";
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type,
      url: path,
      siteName: SITE_NAME,
      title,
      description,
      images: [{ url: socialImage, width: 1200, height: 630, alt: "SatsPath Bitcoin payment network" }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage],
    },
  };
}
