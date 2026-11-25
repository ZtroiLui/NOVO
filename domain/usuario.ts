import type { TmdbMovie } from "../main.ts";
import { Voto, type VotacaoSemanal } from "./votacaoSemanal.ts";

export class Usuario {
  private userId: number | null = null
  
  sair(){
    this.userId = null
  }
  logar(id: number){
    this.userId = id
  }
  estaLogado(){
    return (this.userId != null) ? true : false
  }
  gerarVoto(filme: TmdbMovie): Voto{
    if (this.userId === null) {
      throw new Error("Usuario não logado");
    }
    if (filme === undefined) {
      throw new Error("Filme indicado não encontrado")
    }
    const novoVoto = new Voto( this.userId, filme)
    return novoVoto
  }
}