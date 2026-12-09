import Link from "next/link";
import { Armchair, Coffee, MapPin, ArrowRight, QrCode } from "lucide-react";
import { getTranslator } from "@/i18n/server";
import { formatEur } from "@/lib/money";
import { localized } from "@/features/menu/types";
import { Card } from "@/components/ui/primitives";
import { ProductVisual } from "@/components/customer/product-visual";
import { ModeLink } from "@/components/customer/mode-link";
import { loadPublishedMenu } from "@/services/menu-service";
import { getServiceState } from "@/services/settings-service";
import { resolveTableSession } from "@/services/table-service";

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t, locale, messages } = await getTranslator();
  const params = await searchParams;
  const [menu, state, table] = await Promise.all([loadPublishedMenu().catch(() => []), getServiceState().catch(() => null), resolveTableSession().catch(() => null)]);
  const all = menu.flatMap((c) => c.products);
  const featured = (all.filter((p) => p.featured).length ? all.filter((p) => p.featured) : all).slice(0, 4);
  const popular = all.filter((p) => p.popular).slice(0, 8);
  const error = params.error && ["invalid_table", "too_many_attempts"].includes(params.error) ? params.error : null;

  return (
    <div className="pb-8">
      {/* Hero */}
      <section className="relative -mx-4 overflow-hidden px-4 pb-14 pt-12 sm:-mx-6 sm:px-6 sm:pt-20">
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
          <div className="absolute -left-1/4 -top-1/3 h-[140%] w-[90%] animate-aurora rounded-full bg-[radial-gradient(closest-side,rgba(122,106,224,0.16),transparent_70%)] blur-3xl" />
          <div className="absolute -right-1/4 top-0 h-[120%] w-[80%] animate-aurora rounded-full bg-[radial-gradient(closest-side,rgba(125,154,74,0.18),transparent_70%)] blur-3xl [animation-delay:-7s]" />
          <div className="absolute bottom-0 left-1/3 h-2/3 w-1/2 animate-aurora rounded-full bg-[radial-gradient(closest-side,rgba(107,74,53,0.14),transparent_70%)] blur-3xl [animation-delay:-12s]" />
        </div>
        <p className="eyebrow">{t("home.eyebrow")}</p>
        <h1 className="display mt-4 max-w-3xl whitespace-pre-line text-5xl leading-[1.02] text-espresso-900 sm:text-7xl">{t("home.title")}</h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-charcoal-500">{t("home.subtitle")}</p>

        {error ? <p className="mt-6 inline-block rounded-full bg-ember-500/10 px-4 py-2 text-sm text-ember-500">{t(`errors.${error}` as "errors.invalid_table")}</p> : null}
        {table ? <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-matcha-100 px-4 py-2 text-sm font-medium text-matcha-700">{t("home.tableDetected", { n: table.tableNumber })}</p> : null}

        <div className="mt-10 grid max-w-2xl gap-3 sm:grid-cols-2">
          {table ? (
            <ModeLink mode="DINE_IN" href="/menu" className="group flex items-center gap-4 rounded-2xl bg-espresso-900 p-5 text-cream-50 shadow-lift transition hover:-translate-y-0.5">
              <Armchair className="size-6" />
              <span className="flex-1">
                <span className="block font-semibold">{t("home.dineIn")}</span>
                <span className="block text-sm text-cream-200">{t("order.table", { n: table.tableNumber })}</span>
              </span>
              <ArrowRight className="size-5 transition group-hover:translate-x-1" />
            </ModeLink>
          ) : (
            <div className="flex items-center gap-4 rounded-2xl bg-white/80 p-5 ring-1 ring-espresso-900/10">
              <QrCode className="size-6 text-espresso-700" />
              <span>
                <span className="block font-semibold text-charcoal-900">{t("home.dineIn")}</span>
                <span className="block text-sm text-charcoal-500">{t("home.dineInHint")}</span>
              </span>
            </div>
          )}
          <ModeLink mode="TAKEAWAY" href="/menu" className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-espresso-900/10 transition hover:-translate-y-0.5 hover:shadow-lift">
            <Coffee className="size-6 text-espresso-700" />
            <span className="flex-1">
              <span className="block font-semibold text-charcoal-900">{t("home.takeaway")}</span>
              <span className="block text-sm text-charcoal-500">{t("home.takeawayHint")}</span>
            </span>
            <ArrowRight className="size-5 text-charcoal-500 transition group-hover:translate-x-1" />
          </ModeLink>
        </div>
      </section>

      {/* Featured */}
      {featured.length > 0 ? (
        <section className="mt-6">
          <div className="mb-5 flex items-end justify-between">
            <h2 className="display text-3xl text-espresso-900">{t("home.featured")}</h2>
            <Link href="/menu" className="text-sm text-charcoal-500 hover:text-charcoal-900">
              {t("home.seeMenu")} →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {featured.map((p, i) => (
              <Link key={p.slug} href={`/product/${p.slug}`} className="group overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-espresso-900/[0.06] transition hover:-translate-y-0.5 hover:shadow-lift">
                <ProductVisual name={localized(p, locale)} categorySlug={p.categorySlug} imageUrl={p.imageUrl} className="aspect-[4/5] w-full" priority={i < 2} />
                <div className="flex items-center justify-between p-4">
                  <span className="font-medium">{localized(p, locale)}</span>
                  <span className="tabular text-sm text-espresso-700">{formatEur(p.basePriceCents, locale)}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {popular.length > 0 ? (
        <section className="mt-14">
          <h2 className="display mb-5 text-3xl text-espresso-900">{t("home.popular")}</h2>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
            {popular.map((p) => (
              <Link key={p.slug} href={`/product/${p.slug}`} className="w-40 shrink-0 overflow-hidden rounded-2xl bg-white ring-1 ring-espresso-900/[0.06]">
                <ProductVisual name={localized(p, locale)} categorySlug={p.categorySlug} imageUrl={p.imageUrl} className="aspect-square" />
                <p className="p-3 text-sm font-medium">{localized(p, locale)}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Hours & location */}
      <section className="mt-14 grid gap-4 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h2 className="display text-2xl">{t("home.hours")}</h2>
            {state ? (
              <span className={state.shopOpen ? "text-sm font-medium text-matcha-700" : "text-sm text-charcoal-500"}>
                {state.shopOpen ? t("home.openNow") : t("home.closedNow")}
                {state.shopOpen && !state.kitchenOpen ? ` · ${t("home.kitchenClosed")}` : ""}
              </span>
            ) : null}
          </div>
          {state ? (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-charcoal-500">
                  <th className="pb-2 font-medium" />
                  <th className="pb-2 font-medium">{t("home.shop")}</th>
                  <th className="pb-2 font-medium">{t("home.kitchen")}</th>
                </tr>
              </thead>
              <tbody className="tabular">
                {messages.weekdays.map((day, i) => {
                  const shop = state.hours.shop.find((h) => h.weekday === i + 1);
                  const kitchen = state.hours.kitchen.find((h) => h.weekday === i + 1);
                  const fmt = (h?: { opensAt: string; closesAt: string; closed?: boolean }) => (!h || h.closed ? "—" : `${h.opensAt}–${h.closesAt}`);
                  return (
                    <tr key={day} className="border-t hairline">
                      <td className="py-2 text-charcoal-700">{day}</td>
                      <td className="py-2">{fmt(shop)}</td>
                      <td className="py-2 text-charcoal-500">{fmt(kitchen)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : null}
        </Card>
        <Card className="flex flex-col justify-between p-6">
          <div>
            <h2 className="display text-2xl">{t("home.location")}</h2>
            <p className="mt-3 flex gap-2 text-charcoal-700">
              <MapPin className="mt-0.5 size-4 shrink-0" /> {t("brand.address")}
            </p>
            <p className="mt-1 pl-6 text-sm text-charcoal-500">Place de Clichy</p>
          </div>
          <a
            href="https://www.google.com/maps/search/?api=1&query=12+boulevard+des+Batignolles+75017+Paris"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-cream-200 px-4 py-2 text-sm font-medium hover:bg-cream-300"
          >
            Google Maps <ArrowRight className="size-4" />
          </a>
        </Card>
      </section>
    </div>
  );
}
