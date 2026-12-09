import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductPageClient } from "@/components/customer/product-page-client";
import { loadPublishedProduct } from "@/services/menu-service";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const product = await loadPublishedProduct((await params).slug);
  return { title: product?.nameFr ?? "Produit" };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const product = await loadPublishedProduct((await params).slug);
  if (!product) notFound();
  return (
    <div className="mx-auto max-w-xl py-6">
      <div className="overflow-hidden rounded-[1.75rem] bg-cream-50 shadow-lift ring-1 ring-espresso-900/[0.06]">
        <ProductPageClient product={product} />
      </div>
    </div>
  );
}
