"use client";

import Link from "next/link";
import { useCart, type OrderMode } from "./cart-provider";

/** Link that also records the chosen order mode (dine-in / takeaway). */
export function ModeLink({ mode, ...props }: React.ComponentProps<typeof Link> & { mode: OrderMode }) {
  const { setMode } = useCart();
  return <Link {...props} onClick={() => setMode(mode)} />;
}
