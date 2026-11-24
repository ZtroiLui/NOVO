
class Voto {
  userId: number;
  filme: TmdbMovie;
}

class Vencedor {
  idFilme: number | string = null;
  nVotos: number = -1;
}

class VotacaoSemanal {
  private idFilmesIndicados: TmdbMovie[] = []
  private urna: Voto[] = []

  constructor (
    public readonly id: string,
  ) {}

  registrarVoto(novoVoto: Voto) {
    if (this.urna.some(n => n.userId === novoVoto.userId )){
      throw new Error("Usuario já votou");
    }
    this.urna.push(novoVoto)
  }

  async filmeVencedor() {
    const resultado: number[] = []
    const apuracao = new Map<number, number>()
    for(const voto of urna) {
      apuracao.set(voto.filme.id, (apuracao.get(voto.filme.id) ?? 0) + 1)
    }
    let vencedor = new Vencedor
    for(const [idFilme, nVotos] of apuracao){
      if (nVotos > vencedor.nVotos) {
        vencedor.idFilme = idFilme
        vencedor.nVotos = nVotos
      }
    }
    const filmeVencedor = new TmdbMovie
    return filmeVencedor = buscarFilmeId(vencedor.idFilme)
  }
}