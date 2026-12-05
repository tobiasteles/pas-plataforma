/** Dados estruturados (JSON-LD) para o buscador. O "<" é escapado para o texto nunca fechar a tag <script>. */
export default function JsonLd({ dados }: { dados: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, "\\u003c") }} />;
}
