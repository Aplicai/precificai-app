// Cota de IA por conta (auditoria de segurança 18/12/2026, item 12).
// Contas em massa: os tetos diários são do projeto inteiro, então cada conta
// nova gasta a cota de todos. Conta criada há menos de 24 h ganha metade da
// cota diária (arredondada para cima, mínimo 1). O teto do projeto continua.
// Sem dependências do Deno: roda também no node (__tests__/cotaConta.test.mjs).

export const CONTA_NOVA_MS = 24 * 60 * 60 * 1000;

export function limiteDaConta(max: number, criadaEm: string | null | undefined, agora: number = Date.now()): number {
  const base = Math.max(1, Math.floor(Number(max) || 0));
  const t = criadaEm ? Date.parse(criadaEm) : NaN;
  // Data ausente ou inválida: trata como conta nova (falha para o lado seguro).
  const nova = !Number.isFinite(t) || agora - t < CONTA_NOVA_MS;
  return nova ? Math.max(1, Math.ceil(base / 2)) : base;
}

// Login Google/OAuth já vem com email_confirmed_at preenchido.
export function emailConfirmado(user: { email_confirmed_at?: string | null } | null | undefined): boolean {
  return !!user?.email_confirmed_at;
}
