// Quantos e-mails que podem esperar ainda cabem hoje (public.email_cota_restante): guarda
// uma parte do limite do Resend para a confirmação de cadastro e a troca de senha.

/** Erro de leitura = 0: na dúvida, a campanha espera e a confirmação passa. */
// deno-lint-ignore no-explicit-any
export async function cotaRestante(supabase: any): Promise<number> {
  const { data, error } = await supabase.rpc('email_cota_restante');
  if (error || !Number.isFinite(data)) {
    console.error('[email] cota do dia não lida:', error?.message || data);
    return 0;
  }
  return Math.max(0, data);
}
