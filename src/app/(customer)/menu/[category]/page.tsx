import { notFound } from "next/navigation";
import { MenuBrowser } from "@/components/customer/menu-browser";
import { loadPublishedMenu } from "@/services/menu-service";

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  const categories = await loadPublishedMenu();
  if (!categories.some((c) => c.slug === category)) notFound();
  return <MenuBrowser categories={categories} initialCategory={category} />;
}
