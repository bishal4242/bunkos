import { forwardRef } from "react";
import { cn } from "@/lib/cn";

/* Card ─────────────────────────────────────────────────────────── */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl bg-white/85 ring-1 ring-espresso-900/[0.06] shadow-soft", className)} {...props} />;
}

/* Badge ────────────────────────────────────────────────────────── */
type Tone = "neutral" | "matcha" | "violet" | "amber" | "ember" | "espresso";
const tones: Record<Tone, string> = {
  neutral: "bg-cream-200 text-charcoal-700",
  matcha: "bg-matcha-100 text-matcha-700",
  violet: "bg-violet-100 text-violet-700",
  amber: "bg-amber-500/15 text-[#8a5a10]",
  ember: "bg-ember-500/12 text-ember-500",
  espresso: "bg-espresso-900 text-cream-50",
};
export function Badge({ tone = "neutral", className, ...props }: React.HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone], className)} {...props} />;
}

/* Status dot ───────────────────────────────────────────────────── */
export function StatusDot({ tone = "matcha", pulse = false }: { tone?: "matcha" | "amber" | "ember" | "violet" | "neutral"; pulse?: boolean }) {
  const color = { matcha: "bg-matcha-500", amber: "bg-amber-500", ember: "bg-ember-500", violet: "bg-violet-500", neutral: "bg-charcoal-500" }[tone];
  return (
    <span className="relative inline-flex size-2.5" aria-hidden>
      {pulse ? <span className={cn("absolute inset-0 animate-ping rounded-full opacity-60", color)} /> : null}
      <span className={cn("relative inline-flex size-2.5 rounded-full", color)} />
    </span>
  );
}

/* Form controls ────────────────────────────────────────────────── */
const field =
  "w-full rounded-xl bg-white px-4 py-3 text-[0.95rem] text-charcoal-900 ring-1 ring-espresso-900/10 placeholder:text-charcoal-500/70 transition focus:outline-none focus:ring-2 focus:ring-violet-500/60";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(field, className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(field, "min-h-24 resize-y", className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...props }, ref) {
  return <select ref={ref} className={cn(field, "appearance-none pr-10", className)} {...props} />;
});

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-charcoal-700">
        {label}
      </label>
      {children}
      {error ? <p className="text-sm text-ember-500">{error}</p> : hint ? <p className="text-xs text-charcoal-500">{hint}</p> : null}
    </div>
  );
}

export function Toggle({ name, defaultChecked, label, description }: { name: string; defaultChecked?: boolean; label: string; description?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium text-charcoal-900">{label}</span>
        {description ? <span className="block text-xs text-charcoal-500">{description}</span> : null}
      </span>
      <span className="relative mt-0.5 inline-flex">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} className="peer sr-only" />
        <span className="h-6 w-10 rounded-full bg-cream-300 transition peer-checked:bg-matcha-700 peer-focus-visible:ring-2 peer-focus-visible:ring-violet-500" />
        <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

/* Skeleton ─────────────────────────────────────────────────────── */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-xl", className)} aria-hidden />;
}

/* Empty state ──────────────────────────────────────────────────── */
export function EmptyState({ icon, title, children }: { icon?: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      {icon ? <div className="grid size-14 place-items-center rounded-full bg-cream-200 text-espresso-500">{icon}</div> : null}
      <p className="display text-xl text-espresso-900">{title}</p>
      {children ? <div className="max-w-sm text-sm text-charcoal-500">{children}</div> : null}
    </div>
  );
}

/* Stat tile ────────────────────────────────────────────────────── */
export function Stat({ label, value, hint, accent }: { label: string; value: string; hint?: string; accent?: "matcha" | "violet" | "espresso" }) {
  const bar = { matcha: "bg-matcha-500", violet: "bg-violet-500", espresso: "bg-espresso-500" }[accent ?? "espresso"];
  return (
    <Card className="relative overflow-hidden p-5">
      <span className={cn("absolute inset-x-0 top-0 h-0.5", bar)} aria-hidden />
      <p className="text-xs font-medium uppercase tracking-wider text-charcoal-500">{label}</p>
      <p className="tabular mt-2 text-2xl font-semibold text-charcoal-900">{value}</p>
      {hint ? <p className="mt-1 text-xs text-charcoal-500">{hint}</p> : null}
    </Card>
  );
}
