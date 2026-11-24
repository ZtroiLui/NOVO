import { TmdbMovie } from "../main.ts";
import { Voto } from "./votacaoSemanal.ts";

export class Usuario {
  private userId: number | null = null
  
  sair(){
    this.userId = null
  }
  logar(id: number){
    this.userId = id
  }
  gerarVoto(filme: TmdbMovie): Voto{
    if (this.userId === null) {
      throw new Error("Usuario não logado");
    }
    const novoVoto = new Voto( this.userId, filme)
    return novoVoto
  }
}