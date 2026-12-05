import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Atkinson_Hyperlegible, Literata } from "next/font/google";
import Nav from "@/components/Nav";
import Analytics, { PreferenciasCookies } from "@/components/Analytics";
import WhatsAppFlutuante from "@/components/WhatsAppFlutuante";
import TamanhoDoTexto from "@/components/TamanhoDoTexto";

// UI: Atkinson Hyperlegible (desenhada para máxima legibilidade). Textos de prova: Literata (desenhada para leitura longa).
const ui = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-ui", display: "swap" });
const leitura = Literata({ subsets: ["latin"], variable: "--font-leitura", display: "swap" });

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Triênio: questões do PAS e da UnB com resolução e escore", template: "%s | Triênio" },
  description:
    "Resolva questões do PAS/UnB por etapa, matéria e obra, monte simulados no modelo Cebraspe e acompanhe seu escore. Plataforma independente, sem vínculo com a UnB ou o Cebraspe.",
  applicationName: "Triênio",
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "pt_BR", siteName: "Triênio", url: "/" },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#EDF3EE" }, { media: "(prefers-color-scheme: dark)", color: "#0E1613" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${ui.variable} ${leitura.variable}`} suppressHydrationWarning>
      <head>
        {/* aplica o tamanho de texto escolhido ANTES de pintar a página (sem "pulo"); só lê um valor guardado no próprio navegador */}
        <script dangerouslySetInnerHTML={{ __html: 'try{var t=localStorage.getItem("tamanho-texto");if(t==="m")document.documentElement.style.fontSize="112.5%";else if(t==="g")document.documentElement.style.fontSize="125%"}catch(e){}' }} />
      </head>
      <body>
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-mata focus:px-4 focus:py-2 focus:font-bold focus:text-papel">Pular para o conteúdo</a>
        <Nav />
        <main id="conteudo" tabIndex={-1} className="mx-auto max-w-5xl space-y-4 p-4 focus:outline-none">{children}</main>
        <footer className="mx-auto mt-10 max-w-5xl border-t border-linha px-4 pb-24 pt-6 text-sm text-suave md:pb-10">
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/contato" className="underline-offset-4 hover:text-grafite hover:underline">Contato</Link>
            <Link href="/termos" className="underline-offset-4 hover:text-grafite hover:underline">Termos de Uso</Link>
            <Link href="/privacidade" className="underline-offset-4 hover:text-grafite hover:underline">Política de Privacidade</Link>
            <PreferenciasCookies />
          </nav>
          <div className="mt-4 text-sm"><TamanhoDoTexto /></div>
          <p className="mt-4 max-w-2xl text-xs">Triênio é uma plataforma independente de estudos. Não tem vínculo com a Universidade de Brasília nem com o Cebraspe.</p>
        </footer>
        <WhatsAppFlutuante />
        <Analytics />
      </body>
    </html>
  );
}
