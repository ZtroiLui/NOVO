const LIMITE_BYTES = 250_000;
const LIMITE_ORIGINAL = 20 * 1024 * 1024;

/** Redimensiona e converte a foto localmente; não depende de serviços externos. */
export async function prepararImagemJornal(arquivo: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(arquivo.type)) {
    throw new Error("Escolha uma foto JPEG, PNG, WebP, GIF ou AVIF.");
  }
  if (arquivo.size > LIMITE_ORIGINAL) throw new Error("A foto original deve ter até 20 MB.");
  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = new Image();
    imagem.src = url;
    try { await imagem.decode(); } catch { throw new Error("Não foi possível abrir a foto."); }
    if (!imagem.naturalWidth || !imagem.naturalHeight) throw new Error("Foto inválida.");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a foto.");
    for (const maximo of [1600, 1200, 900, 640, 400]) {
      const escala = Math.min(1, maximo / Math.max(imagem.naturalWidth, imagem.naturalHeight));
      canvas.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
      canvas.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(imagem, 0, 0, canvas.width, canvas.height);
      for (const qualidade of [0.85, 0.7, 0.55, 0.4]) {
        const dados = canvas.toDataURL("image/jpeg", qualidade);
        const base64 = dados.split(",")[1] ?? "";
        const bytes = base64.length * 3 / 4 - (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
        if (dados.startsWith("data:image/jpeg;base64,") && bytes > 0 && bytes <= LIMITE_BYTES) return dados;
      }
    }
    throw new Error("Não foi possível reduzir a foto para 250 KB.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
