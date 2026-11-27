import type { TmdbMovie } from "./filme.ts";

export class Voto {
  constructor(
    public readonly userId: number,
    public readonly filme: TmdbMovie,
  ) {}
}

export class Vencedor {
  idFilme = -1;
  nVotos = -1;
}

export class VotacaoSemanal {
  private filmesIndicados: TmdbMovie[] = [];
  private urna: Voto[] = [];
  private aberta = 1;

  constructor(
    public readonly id: number | null,
  ) {}

  adicionarIndicados(filme: TmdbMovie): void {
    this.filmesIndicados.push(filme);
  }

  getFilmeIndicado(id: number): TmdbMovie | undefined {
    return this.filmesIndicados.find((n) => n.id === id);
  }

  getIndicados(): readonly TmdbMovie[] {
    return [...this.filmesIndicados];
  }

  registrarVoto(novoVoto: Voto): void {
    if (!this.estaAberta()) {
      throw new Error("Votação encerrada");
    }
    if (this.urna.some((n) => n.userId === novoVoto.userId)) {
      throw new Error("Usuario já votou");
    }
    this.urna.push(novoVoto);
  }

  filmeVencedor(): TmdbMovie | undefined {
    const apuracao = new Map<number, number>();
    for (const voto of this.urna) {
      apuracao.set(voto.filme.id, (apuracao.get(voto.filme.id) ?? 0) + 1);
    }
    const vencedor = new Vencedor();
    for (const [idFilme, nVotos] of apuracao) {
      if (nVotos > vencedor.nVotos) {
        vencedor.idFilme = idFilme;
        vencedor.nVotos = nVotos;
      }
    }
    return this.getFilmeIndicado(vencedor.idFilme);
  }

  estaAberta(): boolean {
    return Boolean(this.aberta);
  }

  encerrar(): TmdbMovie | undefined {
    const filme = this.filmeVencedor();
    console.log(
      `Votacao encerrada e o filme ganhador é ${filme?.title ?? "nenhum filme"}`,
    );
    this.aberta = 0;
    return filme;
  }

  listarIndicados(): void {
    for (const f of this.filmesIndicados) {
      console.log(`${f.id}: ${f.title} → ${f.poster_path ?? "sem poster"}`);
    }
  }
}
