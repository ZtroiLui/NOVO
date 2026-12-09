const LIMITE_BYTES = 120_000;
const LIMITE_ORIGINAL = 10 * 1024 * 1024;

/** Recorta em quadrado centralizado e converte a foto de perfil para JPEG leve. */
export async function prepararFotoPerfil(arquivo: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(arquivo.type)) {
    throw new Error("Escolha uma imagem JPEG, PNG, WebP, GIF ou AVIF.");
  }
  if (arquivo.size > LIMITE_ORIGINAL) {
    throw new Error("A imagem original deve ter até 10 MB.");
  }

  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = new Image();
    imagem.src = url;
    try {
      await imagem.decode();
    } catch {
      throw new Error("Não foi possível abrir a imagem selecionada.");
    }

    const largura = imagem.naturalWidth;
    const altura = imagem.naturalHeight;
    if (!largura || !altura) {
      throw new Error("Imagem inválida.");
    }

    // Recorte quadrado centralizado para o avatar não distorcer.
    const lado = Math.min(largura, altura);
    const origemX = Math.floor((largura - lado) / 2);
    const origemY = Math.floor((altura - lado) / 2);

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Não foi possível preparar a foto de perfil.");
    }

    for (const tamanho of [320, 240, 160]) {
      canvas.width = tamanho;
      canvas.height = tamanho;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, tamanho, tamanho);
      ctx.drawImage(imagem, origemX, origemY, lado, lado, 0, 0, tamanho, tamanho);

      for (const qualidade of [0.85, 0.7, 0.55, 0.4]) {
        const dados = canvas.toDataURL("image/jpeg", qualidade);
        const base64 = dados.split(",")[1] ?? "";
        const bytes =
          (base64.length * 3) / 4 -
          (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
        if (
          dados.startsWith("data:image/jpeg;base64,") &&
          bytes > 0 &&
          bytes <= LIMITE_BYTES
        ) {
          return dados;
        }
      }
    }

    throw new Error("Não foi possível reduzir a foto de perfil para 120 KB.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
