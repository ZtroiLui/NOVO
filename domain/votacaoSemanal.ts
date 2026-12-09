import type { TmdbMovie } from "./filme.ts";

export type StatusVotacao = "INDICACAO" | "VOTACAO" | "ENCERRADA";

export const MAX_SELECIONADOS_PADRAO = 5;

export interface RegistroFilme {
  readonly userId: number;
  readonly filme: TmdbMovie;
}

export interface RegistroVotos<T extends RegistroFilme> {
  estaAtiva(): boolean;
  desativar(): void;
  registrar(registro: T): void;
}

export class IndicacaoFilme implements RegistroFilme {
  constructor(
    public readonly userId: number,
    public readonly filme: TmdbMovie,
  ) {}
}

export class Voto implements RegistroFilme {
  public readonly justificativa: string;

  constructor(
    public readonly userId: number,
    public readonly filme: TmdbMovie,
    justificativa: string,
  ) {
    const textoNormalizado = justificativa.trim();
    if (textoNormalizado.length === 0) {
      throw new Error("Justificativa é obrigatória para registrar o voto");
    }
    this.justificativa = textoNormalizado;
  }
}

export class Urna implements RegistroVotos<Voto> {
  private readonly votos: Voto[] = [];
  private ativa = true;

  estaAtiva(): boolean {
    return this.ativa;
  }

  desativar(): void {
    this.ativa = false;
  }

  registrar(novoVoto: Voto): void {
    if (!this.ativa) {
      throw new Error("Votação encerrada");
    }
    if (this.votos.some((v) => v.userId === novoVoto.userId)) {
      throw new Error("Usuário já votou");
    }
    this.votos.push(novoVoto);
  }

  getVotos(): readonly Voto[] {
    return [...this.votos];
  }

  getUsuariosQueVotaram(): readonly number[] {
    return this.votos.map((v) => v.userId);
  }

  usuarioJaVotou(userId: number): boolean {
    return this.votos.some((v) => v.userId === userId);
  }

  usuarioVotouNoFilme(userId: number, filmeId: number): boolean {
    return this.votos.some((v) => v.userId === userId && v.filme.id === filmeId);
  }

  restaurarEstado(votos: readonly Voto[], ativa: boolean): void {
    this.votos.length = 0;
    this.votos.push(...votos);
    this.ativa = ativa;
  }

  getMaisVotado(): TmdbMovie | undefined {
    const apuracao = new Map<number, { filme: TmdbMovie; nVotos: number }>();

    for (const voto of this.votos) {
      const atual = apuracao.get(voto.filme.id);
      if (atual) {
        atual.nVotos += 1;
      } else {
        apuracao.set(voto.filme.id, { filme: voto.filme, nVotos: 1 });
      }
    }

    let vencedor: TmdbMovie | undefined;
    let maiorContagem = 0;

    for (const { filme, nVotos } of apuracao.values()) {
      if (nVotos > maiorContagem) {
        maiorContagem = nVotos;
        vencedor = filme;
      }
    }

    return vencedor;
  }
}

export class Indicacao implements RegistroVotos<IndicacaoFilme> {
  private readonly indicados: IndicacaoFilme[] = [];
  private selecionados: TmdbMovie[] = [];
  private ativa = true;

  constructor(private readonly nSelecionados: number) {
    if (!Number.isInteger(nSelecionados) || nSelecionados <= 0) {
      throw new Error("Número de filmes selecionados deve ser um inteiro positivo");
    }
  }

  estaAtiva(): boolean {
    return this.ativa;
  }

  desativar(): void {
    this.ativa = false;
  }

  registrar(indicado: IndicacaoFilme): void {
    if (!this.ativa) {
      throw new Error("Período de indicações encerrado");
    }
    if (this.indicados.some((i) => i.userId === indicado.userId)) {
      throw new Error("Usuário já indicou um filme nesta votação");
    }
    if (this.indicados.some((i) => i.filme.id === indicado.filme.id)) {
      throw new Error("Este filme já foi indicado nesta votação");
    }
    this.indicados.push(indicado);
  }

  getIndicados(): readonly TmdbMovie[] {
    return this.indicados.map((i) => i.filme);
  }

  getUsuariosQueIndicaram(): readonly number[] {
    return this.indicados.map((i) => i.userId);
  }

  usuarioJaIndicou(userId: number): boolean {
    return this.indicados.some((i) => i.userId === userId);
  }

  usuarioIndicouFilme(userId: number, filmeId: number): boolean {
    return this.indicados.some(
      (i) => i.userId === userId && i.filme.id === filmeId,
    );
  }

  getSelecionados(): readonly TmdbMovie[] {
    return [...this.selecionados];
  }

  getFilmeSelecionado(id: number): TmdbMovie | undefined {
    return this.selecionados.find((f) => f.id === id);
  }

  getNSelecionados(): number {
    return this.nSelecionados;
  }

  restaurarEstado(
    indicados: readonly IndicacaoFilme[],
    selecionados: readonly TmdbMovie[],
    ativa: boolean,
  ): void {
    this.indicados.length = 0;
    this.indicados.push(...indicados);
    this.selecionados = [...selecionados];
    this.ativa = ativa;
  }

  /** Encerra as indicações e sorteia aleatoriamente até nSelecionados filmes (Fisher-Yates). */
  encerrarESortear(sorteador: () => number = Math.random): readonly TmdbMovie[] {
    if (!this.ativa) {
      throw new Error("Indicações já foram encerradas");
    }
    if (this.indicados.length === 0) {
      throw new Error("Não é possível sortear opções sem filmes indicados");
    }

    const candidatos = this.indicados.map((i) => i.filme);
    for (let i = candidatos.length - 1; i > 0; i--) {
      const j = Math.floor(sorteador() * (i + 1));
      [candidatos[i], candidatos[j]] = [candidatos[j], candidatos[i]];
    }

    this.selecionados = candidatos.slice(0, this.nSelecionados);
    this.desativar();
    return this.getSelecionados();
  }
}

export class VotacaoSemanal {
  private readonly urnaIndicacao: Indicacao;
  private readonly urnaVotacao: Urna = new Urna();
  private status: StatusVotacao = "INDICACAO";

  constructor(
    public readonly id: number | null,
    nSelecionados: number = MAX_SELECIONADOS_PADRAO,
  ) {
    this.urnaIndicacao = new Indicacao(nSelecionados);
  }

  getStatus(): StatusVotacao {
    return this.status;
  }

  estaEmIndicacao(): boolean {
    return this.status === "INDICACAO";
  }

  estaEmVotacao(): boolean {
    return this.status === "VOTACAO";
  }

  estaAberta(): boolean {
    return this.status !== "ENCERRADA";
  }

  indicarFilme(indicacao: IndicacaoFilme): void {
    if (!this.estaEmIndicacao()) {
      throw new Error("A votação não está no período de indicações");
    }
    this.urnaIndicacao.registrar(indicacao);
  }

  encerrarIndicacoes(
    sorteador: () => number = Math.random,
  ): readonly TmdbMovie[] {
    if (!this.estaEmIndicacao()) {
      throw new Error("A votação não está no período de indicações");
    }
    const sorteados = this.urnaIndicacao.encerrarESortear(sorteador);
    this.status = "VOTACAO";
    return sorteados;
  }

  registrarVoto(novoVoto: Voto): void {
    if (!this.estaEmVotacao()) {
      throw new Error("A votação não está aberta para votos no momento");
    }
    if (!this.getFilmeSelecionado(novoVoto.filme.id)) {
      throw new Error("Filme não está entre as opções sorteadas para votação");
    }
    this.urnaVotacao.registrar(novoVoto);
  }

  encerrar(): TmdbMovie | undefined {
    if (!this.estaEmVotacao()) {
      throw new Error(
        this.status === "ENCERRADA"
          ? "Votação já está encerrada"
          : "Encerre as indicações antes de encerrar a votação",
      );
    }
    const vencedor = this.urnaVotacao.getMaisVotado();
    this.urnaVotacao.desativar();
    this.status = "ENCERRADA";
    return vencedor;
  }

  getIndicados(): readonly TmdbMovie[] {
    return this.urnaIndicacao.getIndicados();
  }

  getUsuariosQueIndicaram(): readonly number[] {
    return this.urnaIndicacao.getUsuariosQueIndicaram();
  }

  usuarioJaIndicou(userId: number): boolean {
    return this.urnaIndicacao.usuarioJaIndicou(userId);
  }

  usuarioIndicouFilme(userId: number, filmeId: number): boolean {
    return this.urnaIndicacao.usuarioIndicouFilme(userId, filmeId);
  }

  getSelecionados(): readonly TmdbMovie[] {
    return this.urnaIndicacao.getSelecionados();
  }

  getFilmeSelecionado(id: number): TmdbMovie | undefined {
    return this.urnaIndicacao.getFilmeSelecionado(id);
  }

  getVotos(): readonly Voto[] {
    return this.urnaVotacao.getVotos();
  }

  getUsuariosQueVotaram(): readonly number[] {
    return this.urnaVotacao.getUsuariosQueVotaram();
  }

  usuarioJaVotou(userId: number): boolean {
    return this.urnaVotacao.usuarioJaVotou(userId);
  }

  usuarioVotouNoFilme(userId: number, filmeId: number): boolean {
    return this.urnaVotacao.usuarioVotouNoFilme(userId, filmeId);
  }

  filmeVencedor(): TmdbMovie | undefined {
    return this.urnaVotacao.getMaisVotado();
  }

  getNSelecionados(): number {
    return this.urnaIndicacao.getNSelecionados();
  }

  restaurarEstado(
    status: StatusVotacao,
    indicados: readonly IndicacaoFilme[],
    selecionados: readonly TmdbMovie[],
    votos: readonly Voto[],
  ): void {
    this.status = status;
    this.urnaIndicacao.restaurarEstado(
      indicados,
      selecionados,
      status === "INDICACAO",
    );
    this.urnaVotacao.restaurarEstado(votos, status !== "ENCERRADA");
  }
}
