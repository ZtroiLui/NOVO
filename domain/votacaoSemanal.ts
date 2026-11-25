import { buscarFilmes, TmdbMovie } from "../main.ts";
import { Usuario } from "./usuario.ts";

type StatusVotacao = "Indicacao" | "Votacao" | "Encerrada";

export class Voto {
  constructor(
    public readonly userId: number,
    public readonly filme: TmdbMovie,
  ) {}
}

interface registroVotos {
  estaAtiva(): boolean;
  desativar(): void;
  registrarVoto(voto: Voto): void;
}

class Urna implements registroVotos {
  private votos: Voto[] = [];
  private ativa: boolean = true;

  estaAtiva(): boolean {
    return this.ativa ? true : false;
  }

  desativar() {
    this.ativa = false;
  }

  registrarVoto(novoVoto: Voto) {
    if (this.votos.some((n) => n.userId === novoVoto.userId)) {
      throw new Error("Usuario já votou");
    }
    this.votos.push(novoVoto);
  }

  getMaisVotado(): TmdbMovie | null {
    if (!this.estaAtiva()) {
      throw new Error("VNao ha mais votado: votacao encerrada");
    }
    const apuracao = new Map<TmdbMovie, number>();
    for (const f of this.votos) {
      apuracao.set(f.filme, apuracao.get(f.filme) ?? 0);
    }
    const maisVotado = new MaisVotado();
    for (const [filme, nVotos] of apuracao) {
      if (nVotos > maisVotado.nVotos) {
        maisVotado.filme = filme;
        maisVotado.nVotos = nVotos;
      }
    }
    this.desativar();
    return maisVotado.filme;
  }
}

class Indicacao implements registroVotos {
  private indicados: Voto[] = []
  private selecionados: TmdbMovie[] = []
  private ativa: boolean = true

  constructor(private nSelecionados: number) {}

  estaAtiva(): boolean {
    return this.ativa;
  }

  desativar(): void {
    this.ativa = false;
  }

  registrarVoto(indicado: Voto) {
    if (this.indicados.some((n) => n.userId === indicado.userId)) {
      throw new Error("Usuario já indicou");
    }
    if (this.indicados.some((n) => n.filme === indicado.filme)) {
      throw new Error("Filme já indicado");
    }
    this.indicados.push(indicado);
  }

  getSelecionados() {
    if (!this.estaAtiva()) {
      throw new Error("Indicacoes encerradas");
    }

    const selecao = this.indicados
      .slice(0, this.nSelecionados)
      .map((voto) => voto.filme);

    this.desativar();
    this.selecionados = selecao
  }

  listarIndicados() {
    if(this.estaAtiva()){
      throw new Error("Nao e possivel exibir indicados com a indicao em curso");
    }
    for(const f of this.selecionados){
      console.log(` ${f.id}: ${f.title}`)
    }
  }
}

export class MaisVotado {
  filme: TmdbMovie | null = null;
  nVotos: number = -1;
}

export class VotacaoSemanal {
  private urna: Urna = new Urna();
  private urnaIndicacao: Indicacao;
  private status: StatusVotacao = "Indicacao"
  private aberta: boolean = true;

  constructor(
    public readonly id: number | null,
    nIndicados: number,
  ) {
    this.urnaIndicacao = new Indicacao(nIndicados);
  }

  estaStatusIndicacao() {
    return (this.status == "Indicacao") ? true : false
  }
  estaStatusVotacao() {
    return (this.status == "Votacao") ? true : false
  }

  estaAberta(): boolean {
    return this.aberta ? true : false;
  }

  fecharVotacao() {
    if(!this.estaStatusVotacao()) {
      throw new Error("Nao esta no periodo de Indicacao");
      
    }
    this.aberta = false;
    this.status = "Encerrada"
  }

  indicarFilme(indicacao: Voto) {
    if(!this.estaStatusIndicacao()) {
      throw new Error("Nao esta no periodo de Indicacao");
      
    }
    this.urnaIndicacao.registrarVoto(indicacao);
  }

  encerrarIndicacao() {
    this.urnaIndicacao.desativar()
  }

  registrarVoto(novoVoto: Voto) {
    if (!this.estaAberta()) {
      throw new Error("Nao é possivel registrar voto: votacao encerrada");
    }
    this.urna.registrarVoto(novoVoto);
  }

  encerrar() {
    if (!this.estaAberta()) {
      throw new Error("Votacao ja esta encerrada");
    }
    const filme = this.urna.getMaisVotado();
    console.log(
      `Votacao encerrada e o filme ganhador é ${filme?.title ?? "nenhum filme"}`,
    );
    this.fecharVotacao();
  }

  listarIndicados(){
    this.urnaIndicacao.listarIndicados()
  }

}

async function votoUsuario(usuario: Usuario, votacao: VotacaoSemanal) {
  if(!usuario.estaLogado()) {
    throw new Error("Usuario nao esta logado");
    
  }
  if(votacao.estaStatusIndicacao()){
    const pesquisa = prompt("Qual nome do filme: ")
    if (pesquisa == null) {
      throw new Error("Nome invalido");
    }
    const filmeEncontrado = await buscarFilmes(pesquisa);
    console.log(`${filmeEncontrado.id}: ${filmeEncontrado.title}`);
    const id = Number(prompt("Qual id do filme voce deseja indicar?"));
    const filme = filmeEncontrado.id === id ? filmeEncontrado : undefined;
    if (!filme) {
      throw new Error("Filme invalido");
    }
    const voto = usuario.gerarVoto(filme);
    votacao.indicarFilme(voto);
  } else if (votacao.estaStatusVotacao()) {

  }
}
