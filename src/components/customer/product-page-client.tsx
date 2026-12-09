"use client";

import { useRouter } from "next/navigation";
import type { MenuProduct } from "@/features/menu/types";
import { ProductCustomizer } from "./product-customizer";

export function ProductPageClient({ product }: { product: MenuProduct }) {
  const router = useRouter();
  return <ProductCustomizer product={product} onDone={() => router.push("/menu")} />;
}
