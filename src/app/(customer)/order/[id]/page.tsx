import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderTracker } from "@/components/customer/order-tracker";
import { uuidSchema } from "@/lib/validation/schemas";

export const metadata: Metadata = { title: "Suivi de commande", robots: { index: false } };

/** Status comes from the API (webhook-confirmed), never from Stripe's redirect parameters. */
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  return <OrderTracker orderId={id} />;
}
