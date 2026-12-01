/**
 * Recorte da questão = a imagem do item como está na prova (guardada em questions.crop_image).
 * Regra do site: se o enunciado está VAZIO, o recorte aparece no lugar do texto; nos demais casos
 * em que existe recorte, um botão "Ver na prova original" o abre embaixo da questão.
 * Sem "use client": serve tanto em página de servidor quanto em componente de cliente.
 */
export const textoVazio = (t: string | null | undefined) => !t || !t.trim();

/** questions.crop_image guarda só o nome (sem "api/img/"); o preview do lote já manda o endereço completo. */
export const urlRecorte = (crop: string | null | undefined) => (crop ? (crop.startsWith("api/") ? crop : `api/img/${crop}`) : null);

export function EnunciadoEmImagem({ src, numero }: { src: string; numero: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/${src}`} alt={`Enunciado do item ${numero}, como está na prova`} loading="lazy" decoding="async" className="max-w-full rounded-md border border-linha bg-white" />;
}

export function VerNaProva({ src, numero }: { src: string; numero: number }) {
  return (
    <details className="text-sm">
      <summary className="inline-block cursor-pointer font-bold text-azul underline decoration-azul/30 underline-offset-4 hover:decoration-azul">Ver na prova original</summary>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/${src}`} alt={`Item ${numero} como está na prova`} loading="lazy" decoding="async" className="mt-2 max-w-full rounded-md border border-linha bg-white" />
    </details>
  );
}
