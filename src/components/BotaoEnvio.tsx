"use client";
import { useFormStatus } from "react-dom";

type Acao = (fd: FormData) => void | Promise<void>;

/** Botão de formulário que se desativa enquanto o servidor trabalha e pode pedir confirmação antes. */
export function BotaoEnvio({ children, formAction, confirmar, className = "btn", name, value, disabled }: {
  children: React.ReactNode; formAction?: Acao; confirmar?: string; className?: string; name?: string; value?: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending || disabled} formAction={formAction} name={name} value={value}
      onClick={(e) => { if (confirmar && !window.confirm(confirmar)) e.preventDefault(); }}>{children}</button>
  );
}

export function AvisoTrabalhando() {
  const { pending } = useFormStatus();
  return pending ? <p className="text-sm font-bold text-orange-800" role="status">Trabalhando… isso pode levar alguns minutos. Não feche esta página.</p> : null;
}
