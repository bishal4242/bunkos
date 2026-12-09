import Link from "next/link";
import { Card } from "@/components/ui/primitives";

export default function ForbiddenPage() {
  return (
    <Card className="p-6 text-center">
      <h1 className="text-lg font-semibold">Accès refusé</h1>
      <p className="mt-2 text-sm text-charcoal-500">Votre rôle ne permet pas d&apos;accéder à cette page.</p>
      <Link href="/kitchen" className="mt-4 inline-block text-sm font-medium text-violet-700">
        Retour à la cuisine
      </Link>
    </Card>
  );
}
