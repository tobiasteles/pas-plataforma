import type { Metadata } from "next";
import { requireProfessor } from "@/lib/auth";

export const metadata: Metadata = { title: "Painel do professor", robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireProfessor(); // além do middleware: quem não é professor/admin volta para a página inicial
  return children;
}
