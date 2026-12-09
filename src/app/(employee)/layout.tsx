import { requireStaffPage } from "@/lib/auth/session";
import { ToastProvider } from "@/components/ui/toast";

export const dynamic = "force-dynamic";

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  await requireStaffPage("kitchen:view");
  return (
    <ToastProvider>
      <div className="min-h-dvh bg-[#f3ede3]">{children}</div>
    </ToastProvider>
  );
}
