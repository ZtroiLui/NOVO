import { Voto, type VotacaoSemanal } from "./votacaoSemanal.ts";

export class Usuario {
  private userId: number | null = null
  
  sair(){
    this.userId = null
  }
  logar(id: number){
    this.userId = id
  }
  gerarVoto(id: number, votacao: VotacaoSemanal): Voto{
    if (this.userId === null) {
      throw new Error("Usuario não logado");
    }
    const filme = votacao.getFilmeIndicado(id)
    if (filme === undefined) {
      throw new Error("Filme indicado não encontrado")
    }
    const novoVoto = new Voto( this.userId, filme)
    return novoVoto
  }
}