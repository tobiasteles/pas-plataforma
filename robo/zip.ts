import zlib from "node:zlib";
/** Leitor mínimo de .zip (docx): nome → conteúdo. Sem depender de biblioteca. */
export function lerZip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  const fim = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (fim < 0) throw new Error("não é um arquivo .zip/.docx válido");
  let p = buf.readUInt32LE(fim + 16);
  for (let n = buf.readUInt16LE(fim + 10); n > 0; n--) {
    const metodo = buf.readUInt16LE(p + 10), tam = buf.readUInt32LE(p + 20), nome = buf.subarray(p + 46, p + 46 + buf.readUInt16LE(p + 28)).toString();
    const local = buf.readUInt32LE(p + 42), ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const dados = buf.subarray(ini, ini + tam);
    out.set(nome, metodo === 8 ? zlib.inflateRawSync(dados) : dados);
    p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}
