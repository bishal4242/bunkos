"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, ClipboardCheck, FolderTree, Coffee, Armchair, QrCode, Users, Boxes, Receipt, CreditCard, BarChart3, Settings, ScrollText, ChefHat, LogOut } from "lucide-react";
import { cn } from "@/lib/cn";
import { supabaseBrowser } from "@/lib/auth/supabase-browser";

const NAV = [
  { href: "/admin", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { href: "/admin/menu", label: "Validation du menu", icon: ClipboardCheck },
  { href: "/admin/categories", label: "Catégories", icon: FolderTree },
  { href: "/admin/products", label: "Produits", icon: Coffee },
  { href: "/admin/inventory", label: "Stock", icon: Boxes },
  { href: "/admin/tables", label: "Tables", icon: Armchair },
  { href: "/admin/qr-codes", label: "QR codes", icon: QrCode },
  { href: "/admin/orders", label: "Commandes", icon: Receipt },
  { href: "/admin/payments", label: "Paiements", icon: CreditCard },
  { href: "/admin/reports", label: "Rapports", icon: BarChart3 },
  { href: "/admin/employees", label: "Équipe", icon: Users },
  { href: "/admin/audit-logs", label: "Journal d'audit", icon: ScrollText },
  { href: "/admin/settings", label: "Paramètres", icon: Settings, ownerOnly: true },
];

export function AdminSidebar({ name, role, canSettings }: { name: string; role: string; canSettings: boolean }) {
  const path = usePathname();
  const router = useRouter();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r hairline bg-cream-50/80 px-3 py-5 backdrop-blur md:flex">
      <div className="mb-6 px-3">
        <p className="display text-2xl font-semibold text-espresso-900">BUNA <span className="text-sm font-normal text-charcoal-500">OS</span></p>
        <p className="mt-1 text-xs text-charcoal-500">
          {name} · {role === "OWNER" ? "Propriétaire" : "Administrateur"}
        </p>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto">
        {NAV.filter((n) => !n.ownerOnly || canSettings).map((n) => {
          const active = n.exact ? path === n.href : path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn("flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition", active ? "bg-espresso-900 text-cream-50" : "text-charcoal-700 hover:bg-espresso-900/5")}
            >
              <n.icon className="size-4" />
              {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-0.5 border-t hairline pt-3">
        <Link href="/kitchen/orders" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-charcoal-700 hover:bg-espresso-900/5">
          <ChefHat className="size-4" /> Écran cuisine
        </Link>
        <button
          onClick={async () => {
            await supabaseBrowser().auth.signOut();
            router.replace("/staff/login");
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-charcoal-700 hover:bg-espresso-900/5"
        >
          <LogOut className="size-4" /> Déconnexion
        </button>
      </div>
    </aside>
  );
}
