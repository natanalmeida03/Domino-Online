"use server";

import { validatePlayerName } from "@/lib/player-name";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type GuestSessionResult =
  | { ok: true; name: string; userId: string }
  | { ok: false; error: string };

const GENERIC_ERROR = "Não foi possível entrar agora. Tente de novo em instantes.";

/**
 * Cria (ou reaproveita) a sessão anônima do jogador e salva o nome no perfil.
 *
 * O nome é validado aqui no servidor; o perfil é gravado com o cliente administrativo,
 * porque os clientes não têm permissão de escrita na tabela `profiles`.
 */
export async function startGuestSession(rawName: string): Promise<GuestSessionResult> {
  const validation = validatePlayerName(rawName);
  if (!validation.ok) return validation;

  const displayName = validation.name;

  try {
    const supabase = await createClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    let userId = claimsData?.claims.sub;

    if (userId) {
      const { error } = await supabase.auth.updateUser({
        data: { display_name: displayName },
      });
      if (error) throw error;
    } else {
      const { data, error } = await supabase.auth.signInAnonymously({
        options: { data: { display_name: displayName } },
      });
      if (error || !data.user) throw error ?? new Error("Sessão anônima sem usuário.");
      userId = data.user.id;
    }

    const { error: profileError } = await createAdminClient()
      .from("profiles")
      .upsert({ id: userId, display_name: displayName });
    if (profileError) throw profileError;

    return { ok: true, name: displayName, userId };
  } catch (error) {
    console.error("Falha ao iniciar a sessão anônima:", error);
    return { ok: false, error: GENERIC_ERROR };
  }
}
