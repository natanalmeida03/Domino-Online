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
  swapPlayers,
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
import { pickBotName } from "@/lib/game/bot";
import {
  addBotPlayer,
  movePlayerToTeam,
  normalizeHouseRules,
  removePlayer as removePlayerFromList,
  setBotLevelOf,
  setPlayerReady,
  swapPlayers as swapPlayersInList,
  type RoomPlayer,
  type WaitingRoomState,
} from "@/lib/room/waiting-room";
import { createClient } from "@/lib/supabase/client";
import { WaitingRoom } from "./waiting-room";

type WaitingView = Extract<RoomView, { kind: "waiting" }>;

/** Evento de broadcast que pede para todos na mesa recarregarem o estado. */
const SYNC_EVENT = "sync";
const ERROR_TIMEOUT_MS = 6000;
/**
 * Janela para juntar os eventos que chegam quase juntos (uma troca mexe em duas linhas de
 * `room_players` e na `rooms`) numa recarga só.
 */
const RELOAD_DEBOUNCE_MS = 120;

/** Mudança mostrada na hora, enquanto o servidor confirma a ação. */
type PendingChange = {
  id: number;
  apply: (room: WaitingRoomState) => WaitingRoomState;
};

/** Mudança otimista só nos jogadores da mesa. */
function onPlayers(
  change: (room: WaitingRoomState) => readonly RoomPlayer[],
): PendingChange["apply"] {
  return (room) => ({ ...room, players: [...change(room)] });
}

/**
 * Sala de espera ligada ao Supabase. Recarrega o estado quando:
 * - muda algo em `room_players` ou `rooms` (Postgres Changes, filtrado pelo RLS);
 * - o anfitrião avisa por broadcast que removeu alguém (quem foi removido deixa de receber
 *   as mudanças do banco).
 * Os eventos que chegam juntos viram uma recarga só. As ações do próprio jogador aparecem
 * na hora (estado otimista), e a resposta do servidor traz o estado confirmado.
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
  /** Mudanças otimistas ainda sem resposta do servidor, aplicadas por cima de `view`. */
  const [pending, setPending] = useState<readonly PendingChange[]>([]);
  const nextPendingId = useRef(0);
  /** Conta as respostas de ações aplicadas: uma recarga que cruza com uma delas é refeita. */
  const actionResults = useRef(0);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
        const resultsBefore = actionResults.current;
        try {
          // A mesa está aberta e mudando: não precisa da limpeza das mesas paradas.
          const next = await getRoomView(code, { closeStale: false });
          // Uma ação respondeu no meio: esta leitura pode ser de antes dela. Lê de novo.
          if (actionResults.current !== resultsBefore) reloadAgain.current = true;
          else apply(next);
        } catch (cause) {
          console.error("Falha ao atualizar a sala:", cause);
        }
      } while (reloadAgain.current);
      loading.current = false;
    })();
  }, [apply, code]);

  /** Recarga pedida por evento: as que chegam juntas viram uma só. */
  const requestReload = useCallback(() => {
    if (reloadTimer.current) return;
    reloadTimer.current = setTimeout(() => {
      reloadTimer.current = null;
      reload();
    }, RELOAD_DEBOUNCE_MS);
  }, [reload]);

  useEffect(
    () => () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
    },
    [],
  );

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
          requestReload,
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
          requestReload,
        )
        .on("broadcast", { event: SYNC_EVENT }, requestReload)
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
  }, [code, roomId, viewerId, reload, requestReload]);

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

  /**
   * Roda a ação no servidor. Com `optimistic`, a mudança aparece na hora e some quando o
   * servidor responde: fica o estado devolvido por ele (com a mudança, ou sem ela e com a
   * mensagem de erro, se ele recusou). Os outros jogadores recebem a mudança pelo banco; o
   * broadcast só vai com `notify` (quem foi removido deixa de receber o banco).
   */
  async function run(
    action: () => Promise<RoomActionResult>,
    optimistic?: PendingChange["apply"],
    { notify = false }: { notify?: boolean } = {},
  ) {
    const id = nextPendingId.current++;
    if (optimistic) setPending((current) => [...current, { id, apply: optimistic }]);
    try {
      const result = await action();
      actionResults.current += 1;
      apply(result.view);
      if (result.error) setError(result.error);
      else if (notify) notifyOthers();
    } catch {
      setError("Não foi possível atualizar a mesa agora. Tente de novo.");
    } finally {
      if (optimistic) setPending((current) => current.filter((change) => change.id !== id));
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
  const room = pending.reduce<WaitingRoomState>((current, change) => change.apply(current), view.room);

  return (
    <>
      <WaitingRoom
        room={withPresence(room, online, viewerId)}
        viewerId={viewerId}
        onMovePlayer={(userId, team) =>
          run(
            () => movePlayer(code, userId, team),
            onPlayers((current) =>
              movePlayerToTeam(current.players, userId, team, current.rules.format),
            ),
          )
        }
        onSwapPlayers={(userId, otherId) =>
          run(
            () => swapPlayers(code, userId, otherId),
            onPlayers((current) => swapPlayersInList(current.players, userId, otherId)),
          )
        }
        onRemovePlayer={(userId) =>
          run(
            () => removePlayer(code, userId),
            onPlayers((current) => removePlayerFromList(current.players, userId)),
            { notify: true },
          )
        }
        onToggleReady={() => {
          const isReady = !viewer?.isReady;
          void run(
            () => setReady(code, isReady),
            onPlayers((current) => setPlayerReady(current.players, viewerId, isReady)),
          );
        }}
        onRulesChange={(rules) =>
          run(
            () => updateRules(code, rules),
            (current) => ({ ...current, rules: normalizeHouseRules(rules) }),
          )
        }
        onStart={() => run(() => startMatch(code))}
        onAddBot={(team, level) => {
          const used = room.players.filter((player) => player.botLevel).map((player) => player.name);
          const name = pickBotName(used, Math.random);
          const key = `bot:pendente-${nextPendingId.current}`;
          void run(
            () => addBot(code, team, level, name),
            onPlayers((current) =>
              addBotPlayer(current.players, { key, name, team, level }, current.rules.format),
            ),
          );
        }}
        onSetBotLevel={(userId, level) =>
          run(
            () => setBotLevel(code, userId, level),
            onPlayers((current) => setBotLevelOf(current.players, userId, level)),
          )
        }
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
