"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Search, Plus } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/client";
import { formatEur } from "@/lib/money";
import { cn } from "@/lib/cn";
import { localized, localizedDescription, type MenuCategory, type MenuProduct } from "@/features/menu/types";
import { ProductCustomizer } from "./product-customizer";
import { ProductVisual } from "./product-visual";

function normalize(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function fromPrice(p: MenuProduct) {
  return p.variants.length ? Math.min(...p.variants.filter((v) => v.isAvailable).map((v) => v.priceCents)) : p.basePriceCents;
}

export function MenuBrowser({ categories, initialCategory }: { categories: MenuCategory[]; initialCategory?: string }) {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const [active, setActive] = useState(initialCategory ?? categories[0]?.slug);
  const [open, setOpen] = useState<MenuProduct | null>(null);
  const sections = useRef<Record<string, HTMLElement | null>>({});

  const filtered = useMemo(() => {
    const q = normalize(deferred.trim());
    if (!q) return categories;
    return categories
      .map((c) => ({ ...c, products: c.products.filter((p) => normalize(`${p.nameFr} ${p.nameEn} ${p.descriptionFr ?? ""}`).includes(q)) }))
      .filter((c) => c.products.length > 0);
  }, [categories, deferred]);

  // Highlight the category in view (scroll spy).
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id.replace("cat-", ""));
      },
      { rootMargin: "-120px 0px -60% 0px" },
    );
    Object.values(sections.current).forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [filtered]);

  useEffect(() => {
    if (initialCategory) sections.current[initialCategory]?.scrollIntoView({ behavior: "instant" as ScrollBehavior, block: "start" });
  }, [initialCategory]);

  if (categories.length === 0) return <EmptyState title={t("menu.empty")} />;

  return (
    <div>
      <div className="sticky top-16 z-30 -mx-4 space-y-3 bg-cream-100/90 px-4 pb-3 pt-4 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <label className="relative block">
          <span className="sr-only">{t("menu.search")}</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-charcoal-500" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("menu.search")}
            className="h-12 w-full rounded-full bg-white pl-11 pr-4 text-[0.95rem] ring-1 ring-espresso-900/10 transition focus:outline-none focus:ring-2 focus:ring-violet-500/50"
          />
        </label>
        <nav className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" aria-label={t("menu.title")}>
          {filtered.map((c) => (
            <button
              key={c.slug}
              onClick={() => sections.current[c.slug]?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })}
              className={cn(
                "relative shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors",
                active === c.slug ? "text-cream-50" : "text-charcoal-700 hover:bg-espresso-900/5",
              )}
              aria-current={active === c.slug ? "true" : undefined}
            >
              {active === c.slug ? <motion.span layoutId="cat-pill" className="absolute inset-0 -z-0 rounded-full bg-espresso-900" transition={{ type: "spring", stiffness: 420, damping: 36 }} /> : null}
              <span className="relative">{localized(c, locale)}</span>
            </button>
          ))}
        </nav>
      </div>

      {filtered.length === 0 ? <EmptyState title={t("menu.noResults")} /> : null}

      <div className="space-y-12 pb-24 pt-4">
        {filtered.map((category) => (
          <section key={category.slug} id={`cat-${category.slug}`} ref={(el) => void (sections.current[category.slug] = el)} className="scroll-mt-40">
            <div className="mb-4 flex items-end justify-between">
              <h2 className="display text-3xl text-espresso-900">{localized(category, locale)}</h2>
              <Link href={`/menu/${category.slug}`} className="text-xs text-charcoal-500 hover:text-charcoal-900">
                {category.products.length}
              </Link>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {category.products.map((p, i) => {
                const unavailable = !p.isAvailable || p.outOfStock;
                return (
                  <motion.li
                    key={p.slug}
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.45, delay: Math.min(i, 6) * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <button
                      onClick={() => setOpen(p)}
                      className={cn("group block w-full overflow-hidden rounded-2xl bg-white text-left ring-1 ring-espresso-900/[0.06] shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-lift", unavailable && "opacity-55")}
                    >
                      <ProductVisual name={localized(p, locale)} categorySlug={p.categorySlug} imageUrl={p.imageUrl} imageAlt={p.imageAlt} className="aspect-square w-full transition duration-500 group-hover:scale-[1.02]" />
                      <div className="space-y-1 p-3.5">
                        <p className="font-medium leading-snug text-charcoal-900">{localized(p, locale)}</p>
                        {localizedDescription(p, locale) ? <p className="line-clamp-2 text-xs leading-relaxed text-charcoal-500">{localizedDescription(p, locale)}</p> : null}
                        <div className="flex items-center justify-between pt-1.5">
                          <span className="tabular text-sm font-semibold text-espresso-900">
                            {p.variants.length ? <span className="mr-1 text-xs font-normal text-charcoal-500">{t("menu.from")}</span> : null}
                            {formatEur(fromPrice(p), locale)}
                          </span>
                          {unavailable ? (
                            <span className="text-xs text-charcoal-500">{t("menu.unavailable")}</span>
                          ) : (
                            <span className="grid size-8 place-items-center rounded-full bg-espresso-900 text-cream-50 transition group-hover:bg-violet-700">
                              <Plus className="size-4" />
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </motion.li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <Modal open={open !== null} onClose={() => setOpen(null)} title={open ? localized(open, locale) : ""}>
        {open ? <ProductCustomizer product={open} onDone={() => setOpen(null)} /> : null}
      </Modal>
    </div>
  );
}
