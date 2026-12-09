import type { Metadata } from "next";
import { CartView } from "@/components/customer/cart-view";
import { resolveTableSession } from "@/services/table-service";

export const metadata: Metadata = { title: "Panier", robots: { index: false } };

export default async function CartPage() {
  const table = await resolveTableSession().catch(() => null);
  return <CartView tableNumber={table?.tableNumber ?? null} />;
}
