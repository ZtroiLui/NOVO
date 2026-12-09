import { UserRound } from "lucide-react";
import * as React from "react";
import { urlFotoPerfil } from "@/api/client";
import { cn } from "@/lib/utils";

interface AvatarUsuarioProps {
  userId: number;
  nome: string;
  fotoAtualizadaEm?: string | null;
  previewSrc?: string | null;
  tamanho?: "sm" | "md" | "lg";
  className?: string;
}

const TAMANHOS = {
  sm: { caixa: "size-8", icone: "size-4" },
  md: { caixa: "size-10", icone: "size-5" },
  lg: { caixa: "size-20", icone: "size-10" },
} as const;

export function AvatarUsuario({
  userId,
  nome,
  fotoAtualizadaEm,
  previewSrc,
  tamanho = "md",
  className,
}: AvatarUsuarioProps) {
  const src = previewSrc !== undefined
    ? previewSrc
    : urlFotoPerfil(userId, fotoAtualizadaEm);
  const [falhou, setFalhou] = React.useState(false);

  React.useEffect(() => {
    setFalhou(false);
  }, [src]);

  const estilo = TAMANHOS[tamanho];

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-base border-2 border-border bg-sand",
        estilo.caixa,
        className,
      )}
    >
      {src && !falhou ? (
        <img
          src={src}
          alt={`Foto de perfil de ${nome}`}
          className="h-full w-full object-cover"
          onError={() => setFalhou(true)}
        />
      ) : (
        <UserRound className={estilo.icone} />
      )}
    </div>
  );
}
