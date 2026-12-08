import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";
import { getAllDocs } from "@/lib/docs/source";

export default function sitemap(): MetadataRoute.Sitemap {
  const docs = getAllDocs().map((doc) => ({
    url: `${SITE_URL}${doc.href}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...docs,
  ];
}
