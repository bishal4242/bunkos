import { ToastProvider } from "@/components/ui/toast";

export const dynamic = "force-dynamic";

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <div className="grid min-h-dvh place-items-center bg-cream-100 px-4 py-10">
        <div className="w-full max-w-sm">
          <p className="display mb-8 text-center text-3xl font-semibold text-espresso-900">
            BUNA <span className="text-base font-normal text-charcoal-500">OS</span>
          </p>
          {children}
        </div>
      </div>
    </ToastProvider>
  );
}
