import type { Metadata } from "next";
import { OrderHistory } from "@/components/customer/order-history";

export const metadata: Metadata = { title: "Mes commandes", robots: { index: false } };

export default function OrderHistoryPage() {
  return <OrderHistory />;
}
