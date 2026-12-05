import { ImageResponse } from "next/og";

/** Imagem que aparece quando o link do site é compartilhado (WhatsApp, Telegram, redes). Gerada aqui: não depende de arquivo em public/. */
export const alt = "Triênio: questões do PAS/UnB com resolução, simulados e escore";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagem() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 88, background: "#0F4C3B", color: "#FAFCFA" }}>
        <div style={{ display: "flex", width: 120, height: 14, background: "#E8B923", borderRadius: 7, marginBottom: 36 }} />
        <div style={{ display: "flex", fontSize: 132, fontWeight: 800, letterSpacing: -3 }}>Triênio</div>
        <div style={{ display: "flex", fontSize: 46, marginTop: 20, color: "#EDF3EE" }}>Questões do PAS/UnB com resolução,</div>
        <div style={{ display: "flex", fontSize: 46, color: "#EDF3EE" }}>simulados no modelo Cebraspe e escore.</div>
      </div>
    ),
    size,
  );
}
