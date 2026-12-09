import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/menu", "/product/"], disallow: ["/admin", "/kitchen", "/staff", "/api", "/t/", "/order", "/checkout", "/cart"] }],
  };
}
