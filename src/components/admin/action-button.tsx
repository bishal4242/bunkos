"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

type Result = { ok: true; message?: string } | { ok: false; error: string };

/** Calls a Server Action, shows a toast, refreshes server data. Optional confirmation prompt. */
export function ActionButton({ action, confirmText, success = "Enregistré", children, ...props }: Omit<ButtonProps, "onClick" | "action"> & { action: () => Promise<Result>; confirmText?: string; success?: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <Button
      {...props}
      loading={pending}
      onClick={() => {
        if (confirmText && !window.confirm(confirmText)) return;
        start(async () => {
          const r = await action();
          if (r.ok) toast(r.message ?? success, "success");
          else toast(r.error, "error");
          router.refresh();
        });
      }}
    >
      {children}
    </Button>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="display text-3xl text-espresso-900 lg:text-4xl">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-charcoal-500">{description}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}
