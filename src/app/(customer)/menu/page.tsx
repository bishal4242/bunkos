import type { Metadata } from "next";
import { MenuBrowser } from "@/components/customer/menu-browser";
import { loadPublishedMenu } from "@/services/menu-service";

export const metadata: Metadata = { title: "Carte" };

export default async function MenuPage() {
  const categories = await loadPublishedMenu();
  return <MenuBrowser categories={categories} />;
}
