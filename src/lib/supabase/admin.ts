import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/**
 * Cliente administrativo do Supabase (chave secreta, ignora o RLS).
 *
 * Use só em Server Functions, e sempre depois de validar a ação com a lógica pura do
 * jogo. O import de `server-only` quebra o build se este módulo chegar ao navegador.
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!secretKey) {
    throw new Error(
      "Variável SUPABASE_SECRET_KEY ausente: defina-a no .env.local (veja .env.example).",
    );
  }

  return createClient<Database>(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
