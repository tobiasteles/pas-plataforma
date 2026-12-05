"use client";
import { useFormStatus } from "react-dom";

type Acao = (fd: FormData) => void | Promise<void>;

/** Botão de formulário que se desativa enquanto o servidor trabalha e pode pedir confirmação antes. (Sem name/value: com formAction de função o React os sobrescreve; para levar um valor use action.bind(null, valor).) */
export function BotaoEnvio({ children, formAction, confirmar, className = "btn", disabled }: {
  children: React.ReactNode; formAction?: Acao; confirmar?: string; className?: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending || disabled} formAction={formAction}
      onClick={(e) => { if (confirmar && !window.confirm(confirmar)) e.preventDefault(); }}>{children}</button>
  );
}

export function AvisoTrabalhando() {
  const { pending } = useFormStatus();
  return pending ? <p className="text-sm font-bold text-duvida-texto" role="status">Trabalhando… isso pode levar alguns minutos. Não feche esta página.</p> : null;
}
