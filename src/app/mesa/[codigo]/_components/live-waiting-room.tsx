"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { RoomView } from "@/app/_actions/room-view";
import {
  addBot,
  getRoomView,
  leaveRoom,
  movePlayer,
  removePlayer,
  setBotLevel,
  setReady,
  startMatch,
  updateRules,
  type RoomActionResult,
} from "@/app/_actions/waiting-room";
import { RoomMessage } from "@/app/mesa/_components/room-message";
import {
  CANCEL_NOTICE,
  browserStorage,
  clearCancelNotice,
  hasCancelNotice,
} from "@/lib/match/cancel-notice";
import { withPresence } from "@/lib/room/room-snapshot";
import { createClient } from "@/lib/supabase/client";
import { WaitingRoom } from "./waiting-room";

type WaitingView = Extract<RoomView, { kind: "waiting" }>;

/** Evento de broadcast que pede para todos na mesa recarregarem o estado. */
const SYNC_EVENT = "sync";
const ERROR_TIMEOUT_MS = 6000;

/**
 * Sala de espera ligada ao Supabase. Recarrega o estado quando:
 * - muda algo em `room_players` ou `rooms` (Postgres Changes, filtrado pelo RLS);
 * - outro jogador avisa por broadcast que mudou a mesa (cobre quem foi removido, que deixa
 *   de receber as mudanças do banco).
 * A Presence mostra quem está com a mesa aberta.
 */
export function LiveWaitingRoom({ code, initialView }: { code: string; initialView: WaitingView }) {
  const router = useRouter();
  const [view, setView] = useState(initialView);
  const [online, setOnline] = useState<ReadonlySet<string> | null>(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Aviso de que o anfitrião cancelou a partida (só para quem foi trazido de volta). */
  const [notice, setNotice] = useState<string | null>(null);
  const channel = useRef<RealtimeChannel | null>(null);
  const loading = useRef(false);
  const reloadAgain = useRef(false);

  const { roomId, viewerId } = initialView;

  const apply = useCallback(
    (next: RoomView) => {
      if (next.kind === "waiting") setView(next);
      else if (next.kind === "outsider") setRemoved(true);
      // Partida começou ou mesa fechou: a página do servidor mostra a tela certa.
      else router.refresh();
    },
    [router],
  );

  /** Recarrega o estado; pedidos que chegam durante uma carga viram uma carga só depois. */
  const reload = useCallback(() => {
    if (loading.current) {
      reloadAgain.current = true;
      return;
    }
    loading.current = true;
    void (async () => {
      do {
        reloadAgain.current = false;
        try {
          apply(await getRoomView(code));
        } catch (cause) {
          console.error("Falha ao atualizar a sala:", cause);
        }
      } while (reloadAgain.current);
      loading.current = false;
    })();
  }, [apply, code]);

  useEffect(() => {
    const supabase = createClient();
    let room: RealtimeChannel | null = null;

    // Inscreve no próximo ciclo: no Strict Mode o efeito monta, desmonta e monta de novo na
    // hora, e recriar o mesmo canal logo depois de removê-lo deixa a inscrição sem eventos.
    const timer = setTimeout(() => {
      const current = supabase.channel(`mesa:${code}`, {
        config: { presence: { key: viewerId }, broadcast: { self: false } },
      });

      current
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "room_players", filter: `room_id=eq.${roomId}` },
          reload,
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
          reload,
        )
        .on("broadcast", { event: SYNC_EVENT }, reload)
        .on("presence", { event: "sync" }, () => {
          setOnline(new Set(Object.keys(current.presenceState())));
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          void current.track({ online_at: new Date().toISOString() });
          // Pega o que mudou entre a carga da página e a inscrição no canal.
          reload();
        });

      room = current;
      channel.current = current;
    }, 0);

    return () => {
      clearTimeout(timer);
      channel.current = null;
      if (room) void supabase.removeChannel(room);
    };
  }, [code, roomId, viewerId, reload]);

  // Mostra uma vez o aviso deixado pela tela da partida. Só apaga quando mostra: no Strict
  // Mode o efeito roda duas vezes, e a primeira é desfeita antes do tempo.
  useEffect(() => {
    const storage = browserStorage();
    if (!hasCancelNotice(storage, roomId)) return;
    const timer = setTimeout(() => {
      clearCancelNotice(storage, roomId);
      setNotice(CANCEL_NOTICE);
    }, 0);
    return () => clearTimeout(timer);
  }, [roomId]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), ERROR_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), ERROR_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [error]);

  function notifyOthers() {
    void channel.current?.send({ type: "broadcast", event: SYNC_EVENT, payload: {} });
  }

  async function run(action: () => Promise<RoomActionResult>) {
    try {
      const result = await action();
      apply(result.view);
      if (result.error) setError(result.error);
      else notifyOthers();
    } catch {
      setError("Não foi possível atualizar a mesa agora. Tente de novo.");
    }
  }

  if (removed) {
    return (
      <RoomMessage title="Você não está mais nesta mesa.">
        <p className="text-[15px] text-sage">
          O anfitrião pode ter removido você. Para voltar, entre de novo com o código.
        </p>
      </RoomMessage>
    );
  }

  const viewer = view.room.players.find((player) => player.userId === viewerId);

  return (
    <>
      <WaitingRoom
        room={withPresence(view.room, online, viewerId)}
        viewerId={viewerId}
        onMovePlayer={(userId, team) => run(() => movePlayer(code, userId, team))}
        onRemovePlayer={(userId) => run(() => removePlayer(code, userId))}
        onToggleReady={() => run(() => setReady(code, !viewer?.isReady))}
        onRulesChange={(rules) => run(() => updateRules(code, rules))}
        onStart={() => run(() => startMatch(code))}
        onAddBot={(team, level) => run(() => addBot(code, team, level))}
        onSetBotLevel={(userId, level) => run(() => setBotLevel(code, userId, level))}
        onLeave={async () => {
          const result = await leaveRoom(code);
          if (!result.ok) {
            setError("Não foi possível sair da mesa agora. Tente de novo.");
            return;
          }
          notifyOthers();
          router.push("/");
        }}
      />
      {notice && !error && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-[420px] rounded-lg border border-mustard bg-field px-4 py-3 text-center text-[14px] font-medium text-cream shadow-lg"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-[420px] rounded-lg border border-danger bg-field px-4 py-3 text-center text-[14px] font-medium text-cream shadow-lg"
        >
          {error}
        </p>
      )}
    </>
  );
}
