import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <p className="eyebrow">404</p>
        <h1 className="display mt-3 text-5xl text-espresso-900">Page introuvable</h1>
        <p className="mt-3 text-charcoal-500">Cette page n&apos;existe pas ou plus.</p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-full bg-espresso-900 px-5 text-cream-50">
          Retour à l&apos;accueil
        </Link>
      </div>
    </div>
  );
}
