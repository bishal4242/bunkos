import type { Metadata } from "next";
import { CheckoutView } from "@/components/customer/checkout-view";
import { resolveTableSession } from "@/services/table-service";

export const metadata: Metadata = { title: "Paiement", robots: { index: false } };

export default async function CheckoutPage() {
  const table = await resolveTableSession().catch(() => null);
  return <CheckoutView tableNumber={table?.tableNumber ?? null} />;
}
