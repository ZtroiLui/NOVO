import { buscarFilmesId, TmdbMovie } from "../main.ts";
export class Voto {
  constructor(
    public readonly userId: number,
    public readonly filme: TmdbMovie
  ){}
}

export class Vencedor {
  idFilme: number = -1;
  nVotos: number = -1;
}

export class VotacaoSemanal {
  private idFilmesIndicados: TmdbMovie[] = []
  private urna: Voto[] = []

  constructor (
    public readonly id: number | null
  ) {}

  registrarVoto(novoVoto: Voto) {
    if (this.urna.some(n => n.userId === novoVoto.userId )){
      throw new Error("Usuario já votou");
    }
    this.urna.push(novoVoto)
  }

  filmeVencedor() {
    const apuracao = new Map<number, number>()
    for(const voto of this.urna) {
      apuracao.set(voto.filme.id, (apuracao.get(voto.filme.id) ?? 0) + 1)
    }
    const vencedor = new Vencedor
    for(const [idFilme, nVotos] of apuracao){
      if (nVotos > vencedor.nVotos) {
        vencedor.idFilme = idFilme
        vencedor.nVotos = nVotos
      }
    }
    return buscarFilmesId(vencedor.idFilme)
  }
  
  async encerrar(){
    const filme = await this.filmeVencedor()
    console.log(`Votacao encerrada e o filme ganhador é ${filme[0]?.titulo ?? "nenhum filme"}`)
  }
}