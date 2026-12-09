import type { Metadata } from "next";
import { requireStaffPage } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { listKitchenOrders } from "@/services/order-service";
import { KitchenBoard } from "@/components/employee/kitchen-board";

export const metadata: Metadata = { title: "Cuisine", robots: { index: false } };

export default async function KitchenOrdersPage() {
  const staff = await requireStaffPage("kitchen:view");
  const orders = await listKitchenOrders();
  return (
    <KitchenBoard
      initialOrders={orders}
      staffName={staff.displayName}
      canCancel={hasPermission(staff.role, "orders:cancel")}
      isManager={staff.role !== "EMPLOYEE"}
    />
  );
}
