import Link from "next/link";
import { I18nProvider } from "@/i18n/client";
import { getTranslator } from "@/i18n/server";
import { ToastProvider } from "@/components/ui/toast";
import { CartProvider } from "@/components/customer/cart-provider";
import { SiteHeader } from "@/components/customer/site-header";
import { NetworkBanner } from "@/components/customer/network-banner";
import { loadPublishedMenu } from "@/services/menu-service";
import { resolveTableSession } from "@/services/table-service";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

export default async function CustomerLayout({ children }: { children: React.ReactNode }) {
  const { locale, t } = await getTranslator();
  const [menu, table] = await Promise.all([
    loadPublishedMenu().catch((error) => {
      log.error("menu_load_failed", { error });
      return [];
    }),
    resolveTableSession().catch(() => null),
  ]);
  const products = menu.flatMap((c) => c.products);

  return (
    <I18nProvider locale={locale}>
      <ToastProvider>
        <CartProvider products={products}>
          <SiteHeader tableNumber={table?.tableNumber ?? null} />
          <NetworkBanner />
          <main className="mx-auto max-w-6xl px-4 sm:px-6">{children}</main>
          <footer className="mx-auto mt-16 flex max-w-6xl flex-col gap-2 border-t hairline px-4 py-8 text-xs text-charcoal-500 sm:flex-row sm:justify-between sm:px-6 no-print">
            <span>
              {t("footer.rights")} · {t("brand.address")}
            </span>
            <span className="flex gap-4">
              <a href="mailto:contact@buna-cs.fr" className="hover:text-charcoal-900">
                {t("footer.contact")}
              </a>
              <Link href="/privacy" className="hover:text-charcoal-900">
                {t("privacy.link")}
              </Link>
            </span>
          </footer>
        </CartProvider>
      </ToastProvider>
    </I18nProvider>
  );
}
