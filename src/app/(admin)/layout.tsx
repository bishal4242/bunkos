import { requireStaffPage } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { ToastProvider } from "@/components/ui/toast";
import { AdminSidebar } from "@/components/admin/sidebar";

export const dynamic = "force-dynamic";

/** Admin area: ADMIN and OWNER only, MFA (AAL2) enforced by requireStaffPage. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage("menu:manage");
  return (
    <ToastProvider>
      <div className="flex min-h-dvh bg-cream-100">
        <AdminSidebar name={staff.displayName} role={staff.role} canSettings={hasPermission(staff.role, "settings:manage")} />
        <main className="min-w-0 flex-1 px-5 py-6 lg:px-10 lg:py-8">{children}</main>
      </div>
    </ToastProvider>
  );
}
