import { startGuestSession } from "@/app/_actions/guest-session";
import type { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Id do usuário da sessão atual (ou `null` sem sessão). */
export async function sessionUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
}

/**
 * Usuário da sessão atual, desde que já tenha o perfil com o nome salvo.
 * Uso exclusivo das Server Functions (lê os cookies da requisição).
 */
export async function currentPlayerId(admin: AdminClient): Promise<string | null> {
  const userId = await sessionUserId();
  if (!userId) return null;

  const { data: profile, error } = await admin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return profile ? userId : null;
}

/**
 * Jogador da sessão atual. Sem sessão (ou sem perfil), usa `savedName` (o nome guardado
 * no navegador) para criar a sessão anônima. Devolve `null` quando não há como identificar
 * o jogador e a tela precisa pedir o nome.
 */
export async function resolvePlayerId(
  admin: AdminClient,
  savedName?: string,
): Promise<string | null> {
  const userId = await currentPlayerId(admin);
  if (userId) return userId;
  if (!savedName) return null;

  const session = await startGuestSession(savedName);
  return session.ok ? session.userId : null;
}
