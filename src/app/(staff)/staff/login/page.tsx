import type { Metadata } from "next";
import { LoginForm } from "@/components/employee/login-form";

export const metadata: Metadata = { title: "Connexion équipe", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <LoginForm initialError={error === "no_access" ? "Ce compte n'a pas (ou plus) accès à BUNA OS." : null} />;
}
