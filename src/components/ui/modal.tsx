"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Accessible modal / bottom sheet. On phones it slides up as a sheet; on larger screens it is
 * a centred dialog. Escape closes, focus moves into the dialog and returns on close.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  closeLabel = "Fermer",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  className?: string;
  closeLabel?: string;
}) {
  const reduce = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => panel.current?.focus());
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
          <motion.div
            className="absolute inset-0 bg-espresso-900/35 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            tabIndex={-1}
            className={cn(
              "relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-[1.75rem] bg-cream-50 shadow-lift focus:outline-none sm:max-w-lg sm:rounded-[1.75rem]",
              className,
            )}
            initial={reduce ? { opacity: 0 } : { y: 48, opacity: 0, scale: 0.985 }}
            animate={reduce ? { opacity: 1 } : { y: 0, opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 32, opacity: 0, scale: 0.99 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
          >
            <button
              onClick={onClose}
              aria-label={closeLabel}
              className="absolute right-4 top-4 z-10 grid size-9 place-items-center rounded-full bg-white/90 text-charcoal-700 shadow-soft transition hover:bg-white"
            >
              <X className="size-4" />
            </button>
            {children}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
