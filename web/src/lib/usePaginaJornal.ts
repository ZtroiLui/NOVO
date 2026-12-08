import * as React from "react";
import type { PaginaJornalDTO } from "@/api/client";

export function usePaginaJornal<T extends PaginaJornalDTO>(buscar: (antes?: number) => Promise<T>) {
  const [dados, setDados] = React.useState<T | null>(null);
  const [carregando, setCarregando] = React.useState(true);
  const [erro, setErro] = React.useState<string | null>(null);
  const geracao = React.useRef(0);
  const emCurso = React.useRef(false);

  const carregar = React.useCallback(async (antes?: number) => {
    if (antes !== undefined && emCurso.current) return;
    const pedido = ++geracao.current;
    emCurso.current = true;
    setCarregando(true); setErro(null);
    try {
      const pagina = await buscar(antes);
      if (pedido !== geracao.current) return;
      setDados(anterior => antes === undefined || !anterior ? pagina : {
        ...pagina, publicacoes: [...anterior.publicacoes, ...pagina.publicacoes],
      });
    } catch (err) {
      if (pedido === geracao.current) setErro(err instanceof Error ? err.message : "Erro ao carregar o Jornal.");
    } finally {
      if (pedido === geracao.current) { setCarregando(false); emCurso.current = false; }
    }
  }, [buscar]);

  React.useEffect(() => {
    setDados(null);
    void carregar();
    return () => { geracao.current++; emCurso.current = false; };
  }, [carregar]);

  return { dados, carregando, erro, carregar };
}
