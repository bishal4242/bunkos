import type { Metadata } from "next";
import { getTranslator } from "@/i18n/server";
import { PrivacyRequestForm } from "@/components/customer/privacy-request-form";

export const metadata: Metadata = { title: "Confidentialité" };

/**
 * Privacy notice (GDPR art. 13). The wording below describes what the software does; BUNA
 * management must complete the controller details and have it reviewed before launch.
 */
export default async function PrivacyPage() {
  const { locale } = await getTranslator();
  const fr = locale === "fr";
  return (
    <article className="prose-sm mx-auto max-w-2xl space-y-5 py-10 text-charcoal-700">
      <h1 className="display text-4xl text-espresso-900">{fr ? "Confidentialité" : "Privacy"}</h1>
      <p>
        {fr
          ? "Responsable du traitement : BUNA Coffee Shop, 12 boulevard des Batignolles, 75017 Paris — contact@buna-cs.fr."
          : "Data controller: BUNA Coffee Shop, 12 boulevard des Batignolles, 75017 Paris — contact@buna-cs.fr."}
      </p>
      <h2 className="display text-2xl text-espresso-900">{fr ? "Ce que nous collectons" : "What we collect"}</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>{fr ? "Le contenu de votre commande, son montant, sa table ou son numéro de retrait." : "Your order contents, amount, table or collection number."}</li>
        <li>{fr ? "Une note facultative que vous saisissez (effacée après la durée de conservation)." : "An optional note you type (erased after the retention period)."}</li>
        <li>
          {fr
            ? "Des identifiants techniques pseudonymisés (empreinte de l'adresse IP, de l'appareil Wi-Fi) pour la sécurité et la limitation des abus."
            : "Pseudonymised technical identifiers (hashed IP address and Wi-Fi device) for security and abuse prevention."}
        </li>
      </ul>
      <p>
        {fr
          ? "Aucun compte, nom, e-mail ou téléphone n'est demandé pour commander. Les données de carte sont traitées exclusivement par Stripe (certifié PCI DSS) ; BUNA n'y a jamais accès."
          : "No account, name, email or phone number is required to order. Card data is processed exclusively by Stripe (PCI DSS certified); BUNA never has access to it."}
      </p>
      <h2 className="display text-2xl text-espresso-900">{fr ? "Cookies" : "Cookies"}</h2>
      <p>
        {fr
          ? "Uniquement des cookies strictement nécessaires : session de table, session Wi-Fi invités, langue. Votre panier et vos commandes récentes sont conservés dans votre navigateur. Aucun cookie publicitaire ni de mesure d'audience."
          : "Only strictly necessary cookies: table session, guest Wi-Fi session, language. Your cart and recent orders are kept in your browser. No advertising or analytics cookies."}
      </p>
      <h2 className="display text-2xl text-espresso-900">{fr ? "Conservation" : "Retention"}</h2>
      <p>
        {fr
          ? "Les sessions techniques sont supprimées après 30 jours. Les pièces comptables (commandes, paiements, remboursements) sont conservées pendant la durée légale de 10 ans."
          : "Technical sessions are deleted after 30 days. Accounting records (orders, payments, refunds) are kept for the legal period of 10 years."}
      </p>
      <h2 className="display text-2xl text-espresso-900">{fr ? "Vos droits" : "Your rights"}</h2>
      <p>
        {fr
          ? "Vous pouvez demander l'accès, la rectification ou l'effacement de vos données, et introduire une réclamation auprès de la CNIL (www.cnil.fr)."
          : "You may request access to, correction or erasure of your data, and lodge a complaint with the CNIL (www.cnil.fr)."}
      </p>
      <PrivacyRequestForm />
    </article>
  );
}
