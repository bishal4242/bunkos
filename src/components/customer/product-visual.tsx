import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Product imagery. Real photos are shown only when BUNA has uploaded them with rights
 * confirmed. Otherwise an original typographic composition is used — never stock photos
 * presented as BUNA's products.
 */
const PALETTES: Record<string, [string, string, string]> = {
  classiques: ["#3d2a1e", "#6b4a35", "#e2d4bb"],
  atypiques: ["#5545b8", "#c9a6e8", "#f8f3ea"],
  "iced-drinks": ["#4f6a26", "#b9d48a", "#fdfbf7"],
  "thes-infusions": ["#7d9a4a", "#efe6d6", "#3d2a1e"],
  "jus-presses": ["#c8553d", "#f2c86b", "#fdfbf7"],
  patisseries: ["#8a5a10", "#efd9b0", "#3d2a1e"],
  "sandwichs-salades": ["#4f6a26", "#e7efd8", "#241811"],
  "pancakes-toasts": ["#b27a2c", "#f4e2bf", "#241811"],
  "bagels-oeufs": ["#6b4a35", "#f3e7d3", "#241811"],
  breakfast: ["#241811", "#d4972f", "#f8f3ea"],
};

export function ProductVisual({
  name,
  categorySlug,
  imageUrl,
  imageAlt,
  className,
  priority,
  size = "card",
}: {
  name: string;
  categorySlug: string;
  imageUrl: string | null;
  imageAlt?: string | null;
  className?: string;
  priority?: boolean;
  size?: "card" | "hero" | "thumb";
}) {
  if (imageUrl) {
    return (
      <div className={cn("relative overflow-hidden bg-cream-200", className)}>
        <Image src={imageUrl} alt={imageAlt ?? name} fill sizes={size === "hero" ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 50vw"} className="object-cover" priority={priority} />
      </div>
    );
  }
  const [deep, soft, paper] = PALETTES[categorySlug] ?? PALETTES.classiques!;
  const initials = name
    .replace(/[^\p{L}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <div
      className={cn("relative isolate overflow-hidden", className)}
      style={{ background: `radial-gradient(120% 90% at 20% 10%, ${soft} 0%, transparent 55%), radial-gradient(90% 80% at 90% 100%, ${deep} 0%, transparent 60%), ${paper}` }}
      role="img"
      aria-label={name}
    >
      <svg className="absolute inset-0 h-full w-full opacity-[0.18]" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <circle cx="140" cy="150" r="70" fill="none" stroke={deep} strokeWidth="0.6" />
        <circle cx="140" cy="150" r="52" fill="none" stroke={deep} strokeWidth="0.6" />
        <circle cx="140" cy="150" r="34" fill="none" stroke={deep} strokeWidth="0.6" />
      </svg>
      <span
        className={cn("display absolute left-[8%] top-[6%] font-light leading-none", size === "hero" ? "text-[9rem]" : size === "thumb" ? "text-2xl" : "text-6xl")}
        style={{ color: deep, opacity: 0.88 }}
        aria-hidden
      >
        {initials}
      </span>
    </div>
  );
}
