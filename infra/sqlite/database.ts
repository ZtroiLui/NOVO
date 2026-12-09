import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Abre o banco SQLite (arquivo local ou :memory:), ativa chaves estrangeiras
 * e garante a existência do schema de usuários e sessões.
 */
export function abrirBancoSqlite(dbPath: string): DatabaseSync {
  if (dbPath !== ":memory:") {
    const dir = dirname(dbPath);
    if (dir && dir !== ".") {
      Deno.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      papel TEXT NOT NULL CHECK (papel IN ('membro', 'organizador')),
      criado_em TEXT NOT NULL,
      foto_perfil BLOB,
      foto_perfil_atualizada_em TEXT
    );

    CREATE TABLE IF NOT EXISTS sessoes (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      criada_em TEXT NOT NULL,
      expira_em TEXT NOT NULL,
      revogada_em TEXT,
      FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS portfolio_filmes (
      tmdb_id INTEGER PRIMARY KEY,
      titulo TEXT NOT NULL,
      poster TEXT,
      sinopse TEXT NOT NULL,
      data_lancamento TEXT,
      diretor TEXT,
      status TEXT NOT NULL CHECK (status IN ('DISPONIVEL', 'EXIBIDO', 'REMOVIDO')),
      adicionado_por_id INTEGER NOT NULL,
      adicionado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL,
      FOREIGN KEY (adicionado_por_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS votacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      status TEXT NOT NULL CHECK (status IN ('INDICACAO', 'VOTACAO', 'ENCERRADA')),
      n_selecionados INTEGER NOT NULL,
      criada_em TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS votacao_indicacoes (
      votacao_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      selecionado INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (votacao_id, user_id),
      UNIQUE (votacao_id, tmdb_id),
      FOREIGN KEY (votacao_id) REFERENCES votacoes(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES usuarios(id),
      FOREIGN KEY (tmdb_id) REFERENCES portfolio_filmes(tmdb_id)
    );

    CREATE TABLE IF NOT EXISTS jornal_publicacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      autor_id INTEGER NOT NULL,
      texto TEXT NOT NULL,
      pai_id INTEGER,
      criada_em TEXT NOT NULL,
      filme_tmdb_id INTEGER,
      filme_titulo TEXT,
      filme_poster TEXT,
      FOREIGN KEY (autor_id) REFERENCES usuarios(id),
      FOREIGN KEY (pai_id) REFERENCES jornal_publicacoes(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS jornal_publicacoes_autor_id_idx
      ON jornal_publicacoes(autor_id, id);
    CREATE INDEX IF NOT EXISTS jornal_publicacoes_pai_id_idx
      ON jornal_publicacoes(pai_id, id);

    CREATE TABLE IF NOT EXISTS jornal_imagens (
      publicacao_id INTEGER NOT NULL,
      ordem INTEGER NOT NULL,
      conteudo BLOB NOT NULL,
      PRIMARY KEY (publicacao_id, ordem),
      FOREIGN KEY (publicacao_id) REFERENCES jornal_publicacoes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS votacao_votos (
      votacao_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      justificativa TEXT NOT NULL,
      PRIMARY KEY (votacao_id, user_id),
      FOREIGN KEY (votacao_id) REFERENCES votacoes(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES usuarios(id),
      FOREIGN KEY (tmdb_id) REFERENCES portfolio_filmes(tmdb_id)
    );

    CREATE TABLE IF NOT EXISTS sessoes_presenciais (
      votacao_id INTEGER PRIMARY KEY,
      tmdb_id INTEGER NOT NULL,
      codigo_acesso TEXT NOT NULL UNIQUE,
      ativa INTEGER NOT NULL DEFAULT 1,
      criada_em TEXT NOT NULL,
      FOREIGN KEY (votacao_id) REFERENCES votacoes(id) ON DELETE CASCADE,
      FOREIGN KEY (tmdb_id) REFERENCES portfolio_filmes(tmdb_id)
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      votacao_id INTEGER NOT NULL,
      tmdb_id INTEGER NOT NULL,
      codigo_ticket TEXT NOT NULL UNIQUE,
      selo TEXT NOT NULL DEFAULT 'PLATEIA',
      obtido_em TEXT NOT NULL,
      UNIQUE (votacao_id, user_id),
      FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE,
      FOREIGN KEY (votacao_id) REFERENCES votacoes(id) ON DELETE CASCADE,
      FOREIGN KEY (tmdb_id) REFERENCES portfolio_filmes(tmdb_id)
    );

    CREATE INDEX IF NOT EXISTS tickets_user_id_idx
      ON tickets(user_id, id);
  `);

  // Migração segura para bancos SQLite criados antes das colunas de foto de perfil.
  const colunasUsuarios = db
    .prepare("PRAGMA table_info(usuarios)")
    .all()
    .map((coluna) => String(coluna.name));
  if (!colunasUsuarios.includes("foto_perfil")) {
    db.exec("ALTER TABLE usuarios ADD COLUMN foto_perfil BLOB;");
  }
  if (!colunasUsuarios.includes("foto_perfil_atualizada_em")) {
    db.exec("ALTER TABLE usuarios ADD COLUMN foto_perfil_atualizada_em TEXT;");
  }

  // Migração segura para bancos SQLite criados antes das colunas de filme mencionado no Jornal.
  const colunasJornal = db
    .prepare("PRAGMA table_info(jornal_publicacoes)")
    .all()
    .map((coluna) => String(coluna.name));
  if (!colunasJornal.includes("filme_tmdb_id")) {
    db.exec("ALTER TABLE jornal_publicacoes ADD COLUMN filme_tmdb_id INTEGER;");
  }
  if (!colunasJornal.includes("filme_titulo")) {
    db.exec("ALTER TABLE jornal_publicacoes ADD COLUMN filme_titulo TEXT;");
  }
  if (!colunasJornal.includes("filme_poster")) {
    db.exec("ALTER TABLE jornal_publicacoes ADD COLUMN filme_poster TEXT;");
  }

  // Migração segura para bancos SQLite criados antes da coluna selo em tickets.
  const colunasTickets = db
    .prepare("PRAGMA table_info(tickets)")
    .all()
    .map((coluna) => String(coluna.name));
  if (!colunasTickets.includes("selo")) {
    db.exec(
      "ALTER TABLE tickets ADD COLUMN selo TEXT NOT NULL DEFAULT 'PLATEIA';",
    );
  }

  return db;
}
