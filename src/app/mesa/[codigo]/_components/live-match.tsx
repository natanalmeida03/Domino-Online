"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { abandonMatch, claimForfeit, heartbeat } from "@/app/_actions/absence";
import { cancelMatch } from "@/app/_actions/cancel-match";
import { startNextRound } from "@/app/_actions/match";
import type { RoomView } from "@/app/_actions/room-view";
import {
  claimTurnTimeout,
  passTurn,
  playBotTurn,
  playTile,
  type MoveActionResult,
} from "@/app/_actions/round";
import { getRoomView, leaveRoom, playAgain } from "@/app/_actions/waiting-room";
import { RoomMessage } from "@/app/mesa/_components/room-message";
import { isOpenStart, partnerOf, teamOf, turnSecondsLeft, type Seat, type Side, type Tile } from "@/lib/game";
import {
  AWAY_AFTER_SECONDS,
  AWAY_TURN_SECONDS,
  FORFEIT_AFTER_SECONDS,
  HEARTBEAT_INTERVAL_MS,
  offlineFor,
  updateOfflineSince,
  type OfflineSince,
} from "@/lib/match/absence";
import { browserStorage, rememberCancelNotice } from "@/lib/match/cancel-notice";
import { applyOptimisticMove, roundToShow, type OptimisticMove } from "@/lib/match/optimistic-move";
import { loadPlayerRound, type PlayerRound } from "@/lib/match/player-round";
import { applyRoundRow, newerRound } from "@/lib/match/round-sync";
import {
  QUICK_MESSAGE_EVENT,
  activeBubbles,
  canSendQuickMessage,
  parseQuickMessage,
  quickMessageText,
  receiveQuickMessage,
  type QuickMessageBubbles,
  type QuickMessageId,
} from "@/lib/match/quick-messages";
import { createClient } from "@/lib/supabase/client";
import { useAppearance } from "@/app/_components/use-appearance";
import { AppearanceDialog } from "./appearance-dialog";
import { MatchResult } from "./match-result";
import { MatchTable } from "./match-table";
import { Modal } from "./modal";
import { RoundSummary } from "./round-summary";
import { TableSurface } from "./table-surface";

type PlayingView = Extract<RoomView, { kind: "playing" }>;

/** Espera antes de pedir de novo o tempo esgotado (o relógio do banco pode estar atrás). */
const TIMEOUT_RETRY_MS = 2000;
/** Espera depois do fim da rodada antes de qualquer jogador começar a próxima. */
const NEXT_ROUND_FALLBACK_MS = 3000;
/** Espera antes de pedir de novo o W.O. ou a jogada de quem está ausente no tempo livre. */
const ABSENCE_RETRY_MS = 10_000;
/** "Tempo de pensar" do bot antes de a tela pedir a jogada dele ao servidor. */
const BOT_TURN_DELAY_MS = 800;
/**
 * Janela para juntar os pedidos de recarga que chegam quase juntos (o evento da rodada, o
 * da partida e a resposta da própria jogada) numa carga só.
 */
const RELOAD_DEBOUNCE_MS = 120;
/**
 * Na saída livre, quanto o bot que bateu espera o parceiro (uma pessoa) sair antes de sair
 * ele mesmo. Se o parceiro também é bot, sai o bot que bateu, no tempo normal.
 */
const BOT_OPENING_WAIT_MS = 8000;

/**
 * Partida em andamento. Cada jogador lê, com o próprio login (RLS), o estado público da
 * rodada e só a própria mão, e recarrega quando a partida ou a rodada mudam no banco (a
 * linha nova da rodada já aparece na hora, antes da recarga). As jogadas vão para as Server Functions, que validam e gravam; enquanto isso, a
 * própria jogada já aparece na tela (estado otimista) e some se o servidor recusar.
 *
 * Recarregar a página (na mesma sessão anônima) volta para o mesmo ponto: tudo é lido do
 * banco. A Presence mostra quem fechou a mesa; o sinal de vida (`heartbeat`) é o que o
 * servidor confere para jogar no lugar de quem sumiu e, depois de um tempo, dar o W.O.
 *
 * As mensagens rápidas vão pelo broadcast do mesmo canal, só como id do catálogo: nada é
 * gravado no banco, e quem recebe confere o id e o remetente antes de mostrar o balão.
 */
export function LiveMatch({ code, view }: { code: string; view: PlayingView }) {
  const { roomId, viewerId, hostId, players, targetScore, turnTime } = view;
  const isHost = viewerId === hostId;
  const router = useRouter();
  const [serverData, setData] = useState<PlayerRound | null>(null);
  /** Jogada do próprio jogador já aplicada na tela, à espera do servidor. */
  const [optimistic, setOptimistic] = useState<PlayerRound | null>(null);
  const data = useMemo(() => roundToShow(serverData, optimistic), [serverData, optimistic]);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  /** Resumo de rodada que o jogador já fechou (ou que já tinha passado quando ele abriu). */
  const [dismissedSummary, setDismissedSummary] = useState<string | null>(null);
  const [waitingRematch, setWaitingRematch] = useState(false);
  const [appearance, setAppearance] = useAppearance();
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const loading = useRef(false);
  const reloadAgain = useRef(false);
  const firstLoad = useRef(true);
  /** Uma jogada otimista por vez: evita mandar a mesma jogada duas vezes num clique duplo. */
  const sendingMove = useRef(false);
  const lastTimeoutClaim = useRef<{ key: string; at: number } | null>(null);
  const lastForfeitClaim = useRef(0);
  /** Desde quando cada jogador está com a mesa fechada, segundo a Presence. */
  const [offlineSince, setOfflineSince] = useState<OfflineSince>({});
  /** Pessoas da mesa: bots não entram na Presence, nunca ficam desconectados nem tomam W.O. */
  const playerIds = useMemo(
    () => players.filter((player) => !player.isBot).map((player) => player.userId),
    [players],
  );
  const channelRef = useRef<RealtimeChannel | null>(null);
  /** Balão da última mensagem rápida de cada jogador. */
  const [bubbles, setBubbles] = useState<QuickMessageBubbles>({});
  const [lastMessageSentAt, setLastMessageSentAt] = useState<number | null>(null);
  /** Última mensagem rápida, para leitores de tela. */
  const [messageAnnouncement, setMessageAnnouncement] = useState("");
  /** Aumenta quando o pedido da jogada do bot falha, para tentar de novo. */
  const [botRetry, setBotRetry] = useState(0);
  /** Depois do cancelamento pelo anfitrião: a mesa foi encerrada (não voltou para a espera). */
  const [roomClosed, setRoomClosed] = useState(false);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewerSeat = (players.find((p) => p.userId === viewerId)?.seat ?? 0) as Seat;

  /** Recarrega; pedidos que chegam durante uma carga viram uma carga só depois. */
  const reload = useCallback(() => {
    if (loading.current) {
      reloadAgain.current = true;
      return;
    }
    loading.current = true;
    const supabase = createClient();
    void (async () => {
      do {
        reloadAgain.current = false;
        try {
          const next = await loadPlayerRound(supabase, roomId, viewerId);
          // Quem abre a página no meio de uma rodada não vê o resumo da anterior.
          if (firstLoad.current) {
            firstLoad.current = false;
            if (next && next.round.moveCount > 0) setDismissedSummary(next.previousRound?.id ?? null);
          }
          // Uma carga que começou antes de um evento já aplicado não volta a mesa para trás.
          setData((current) => newerRound(current, next));
          setFailed(false);
        } catch (cause) {
          console.error("Falha ao carregar a rodada:", cause);
          setFailed(true);
        }
      } while (reloadAgain.current);
      loading.current = false;
    })();
  }, [roomId, viewerId]);

  /** Recarga pedida por evento ou resposta: as que chegam juntas viram uma só. */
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
    let channel: RealtimeChannel | null = null;

    // Inscreve no próximo ciclo (Strict Mode monta, desmonta e monta de novo na hora).
    const timer = setTimeout(() => {
      const current = supabase.channel(`partida:${roomId}`, {
        config: { presence: { key: viewerId }, broadcast: { self: false } },
      });
      channelRef.current = current;
      channel = current
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "matches", filter: `room_id=eq.${roomId}` },
          requestReload,
        )
        // O RLS só entrega as rodadas das mesas do jogador. Cada jogada (com os passes
        // automáticos) grava as linhas de `moves` e atualiza a rodada na mesma transação,
        // então o evento da rodada basta: a mesa nova aparece na hora, e a recarga traz as
        // jogadas recentes e a mão.
        .on("postgres_changes", { event: "*", schema: "public", table: "rounds" }, (payload) => {
          if (payload.eventType === "UPDATE") {
            setData((current) => applyRoundRow(current, payload.new, viewerSeat) ?? current);
          }
          requestReload();
        })
        .on("broadcast", { event: QUICK_MESSAGE_EVENT }, ({ payload }) => {
          const message = parseQuickMessage(payload, playerIds);
          if (!message || message.senderId === viewerId) return;
          setBubbles((previous) => receiveQuickMessage(previous, message, Date.now()));
          const sender = players.find((player) => player.userId === message.senderId)?.name ?? "";
          setMessageAnnouncement(`${sender}: ${quickMessageText(message.messageId)}`);
        })
        .on("presence", { event: "sync" }, () => {
          const online = new Set(Object.keys(current.presenceState()));
          setOfflineSince((previous) =>
            updateOfflineSince(previous, playerIds, online, viewerId, Date.now()),
          );
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") return;
          void current.track({ online_at: new Date().toISOString() });
          reload();
        });
    }, 0);

    return () => {
      clearTimeout(timer);
      channelRef.current = null;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [roomId, viewerId, viewerSeat, players, playerIds, reload, requestReload]);

  /** Manda uma mensagem rápida: o balão aparece na hora e os outros recebem pelo broadcast. */
  const sendMessage = (messageId: QuickMessageId) => {
    const sentAt = Date.now();
    if (!canSendQuickMessage(lastMessageSentAt, sentAt)) return;
    setLastMessageSentAt(sentAt);
    setBubbles((previous) =>
      receiveQuickMessage(previous, { senderId: viewerId, messageId }, sentAt),
    );
    setMessageAnnouncement(`Você: ${quickMessageText(messageId)}`);
    void channelRef.current?.send({
      type: "broadcast",
      event: QUICK_MESSAGE_EVENT,
      payload: { senderId: viewerId, messageId },
    });
  };

  // Sinal de vida: na abertura, a cada intervalo e quando a aba volta a ficar visível.
  useEffect(() => {
    const beat = () => void heartbeat(roomId);
    beat();
    const timer = setInterval(beat, HEARTBEAT_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") beat();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [roomId]);

  // Relógio da vez e da ausência dos outros.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const round = data?.round;
  const match = data?.match;
  const roundPlaying = round?.status === "playing" && match?.status === "playing";
  const secondsLeft =
    round && roundPlaying ? turnSecondsLeft(new Date(round.turnStartedAt), turnTime, new Date(now)) : null;

  const run = useCallback(
    (action: () => Promise<MoveActionResult>) => {
      setError(null);
      startTransition(async () => {
        const result = await action();
        if (!result.ok && result.error !== "not_expired") setError(result.message);
        requestReload();
      });
    },
    [requestReload],
  );

  /**
   * Jogada ou passe do próprio jogador: aparece na tela na hora e vai para o servidor. Se o
   * servidor recusar, o estado otimista é descartado e a tela volta ao estado real.
   */
  const playMove = (move: OptimisticMove, action: () => Promise<MoveActionResult>) => {
    if (sendingMove.current) return;
    const next = data ? applyOptimisticMove(data, viewerSeat, move, new Date()) : null;
    if (!next) {
      run(action);
      return;
    }
    sendingMove.current = true;
    setError(null);
    setOptimistic(next);
    const discard = (message: string) => {
      setOptimistic((current) => (current === next ? null : current));
      setError(message);
    };
    void action()
      .then((result) => {
        if (!result.ok) discard(result.message);
      })
      .catch((cause: unknown) => {
        console.error("Falha ao enviar a jogada:", cause);
        discard("Não foi possível fazer a jogada. Tente de novo.");
      })
      .finally(() => {
        sendingMove.current = false;
        requestReload();
      });
  };

  const offlineIds = useMemo(() => new Set(Object.keys(offlineSince)), [offlineSince]);
  const currentSeatUserId = round ? players.find((p) => p.seat === round.currentSeat)?.userId : undefined;
  const currentSeatOfflineSince = currentSeatUserId ? offlineSince[currentSeatUserId] : undefined;
  // No tempo livre, a vez de quem fechou a mesa vai no automático depois de um tempo.
  const awayTurnOver =
    turnTime === null &&
    round !== undefined &&
    roundPlaying &&
    currentSeatOfflineSince !== undefined &&
    now - currentSeatOfflineSince >= AWAY_AFTER_SECONDS * 1000 &&
    now - new Date(round.turnStartedAt).getTime() >= AWAY_TURN_SECONDS * 1000;

  // Tempo esgotado: qualquer jogador pede ao servidor a jogada automática (uma por vez).
  useEffect(() => {
    if (!round || !roundPlaying || (secondsLeft !== 0 && !awayTurnOver)) return;
    const key = `${round.id}:${round.moveCount}`;
    const last = lastTimeoutClaim.current;
    const retry = awayTurnOver ? ABSENCE_RETRY_MS : TIMEOUT_RETRY_MS;
    if (last?.key === key && Date.now() - last.at < retry) return;
    lastTimeoutClaim.current = { key, at: Date.now() };
    void claimTurnTimeout(round.id).then((result) => {
      if (result.ok) requestReload();
    });
  }, [round, roundPlaying, secondsLeft, awayTurnOver, requestReload]);

  // Vez de um bot: depois de um instante, pede ao servidor a jogada dele. Usa só o estado do
  // servidor (não o otimista), com a versão da rodada: vários jogadores pedindo juntos
  // geram uma jogada só.
  const serverRound = serverData?.round;
  const serverRoundId = serverRound?.id;
  const serverMoveCount = serverRound?.moveCount;
  const botTurn =
    serverRound !== undefined &&
    serverRound.status === "playing" &&
    serverData?.match.status === "playing" &&
    players.some((player) => player.isBot && player.seat === serverRound.currentSeat);
  const botWaitsPartner =
    botTurn &&
    isOpenStart(serverRound.board) &&
    players.some((player) => !player.isBot && player.seat === partnerOf(serverRound.currentSeat));
  useEffect(() => {
    if (!botTurn || serverRoundId === undefined || serverMoveCount === undefined) return;
    const timer = setTimeout(() => {
      void playBotTurn(serverRoundId, serverMoveCount)
        .then((result) => {
          const settled = ["conflict", "round_over", "not_bot"];
          if (!result.ok && !settled.includes(result.error)) {
            setBotRetry((count) => count + 1);
          }
        })
        .catch(() => setBotRetry((count) => count + 1))
        .finally(requestReload);
    }, botWaitsPartner ? BOT_OPENING_WAIT_MS : BOT_TURN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [botTurn, botWaitsPartner, serverRoundId, serverMoveCount, botRetry, requestReload]);

  // Quem está com a mesa fechada há tempo demais: pede o W.O. (o servidor confere o sinal de vida).
  const absentId = match?.status === "playing" ? offlineFor(offlineSince, FORFEIT_AFTER_SECONDS, now)[0] : undefined;
  useEffect(() => {
    if (!absentId || Date.now() - lastForfeitClaim.current < ABSENCE_RETRY_MS) return;
    lastForfeitClaim.current = Date.now();
    void claimForfeit(roomId, absentId).then((result) => {
      if (result.ok) requestReload();
    });
  }, [absentId, roomId, requestReload, now]);

  // Se a rodada acabou e a próxima não apareceu (o servidor falhou ao começá-la), começa.
  useEffect(() => {
    if (!round || !match || round.status !== "finished" || match.status !== "playing") return;
    const timer = setTimeout(() => {
      void startNextRound(match.id).then(requestReload);
    }, NEXT_ROUND_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [round, match, requestReload]);

  // Partida cancelada pelo anfitrião: se a mesa voltou para a espera, todos vão para a sala
  // (os outros jogadores com o aviso); se foi encerrada, a tela avisa.
  const matchCancelled = match?.status === "cancelled";
  useEffect(() => {
    if (!matchCancelled) return;
    let active = true;
    void getRoomView(code)
      .then((next) => {
        if (!active) return;
        if (next.kind === "waiting" || next.kind === "playing") {
          if (!isHost) rememberCancelNotice(browserStorage(), roomId);
          router.refresh();
        } else {
          setRoomClosed(true);
        }
      })
      .catch((cause: unknown) => {
        console.error("Falha ao ler a mesa depois do cancelamento:", cause);
        if (active) setRoomClosed(true);
      });
    return () => {
      active = false;
    };
  }, [matchCancelled, code, roomId, isHost, router]);

  // A página nasce como "Sala de espera"; durante o jogo, o título da aba acompanha a partida.
  const matchFinished = match?.status === "finished";
  useEffect(() => {
    document.title = `${matchFinished ? "Fim de partida" : "Partida"} · Dominó Online`;
  }, [matchFinished]);

  if (matchCancelled) {
    return (
      <RoomMessage
        role="status"
        title={isHost ? "Você cancelou a partida." : "O anfitrião cancelou a partida."}
      >
        {roomClosed ? <p className="text-[15px] text-sage">A mesa foi encerrada.</p> : null}
      </RoomMessage>
    );
  }
  if (failed && !data) {
    return <RoomMessage title="Não foi possível carregar a partida." />;
  }
  if (!data || !round || !match) {
    return (
      <TableSurface table={appearance.table}>
        <p role="status" className="relative m-auto text-sm text-table-muted">
          Distribuindo as peças...
        </p>
      </TableSurface>
    );
  }

  const appearanceDialog = (
    <AppearanceDialog
      open={appearanceOpen}
      current={appearance}
      onClose={() => setAppearanceOpen(false)}
      onApply={(next) => {
        setAppearance(next);
        setAppearanceOpen(false);
      }}
    />
  );

  const viewerTeam = teamOf(viewerSeat);
  const messages = Object.fromEntries(
    Object.entries(activeBubbles(bubbles, now)).map(([userId, bubble]) => [
      userId,
      quickMessageText(bubble.messageId) ?? "",
    ]),
  );

  if (match.status === "finished") {
    return (
      <TableSurface table={appearance.table}>
      <MatchResult
        data={data}
        players={players}
        viewerId={viewerId}
        viewerTeam={viewerTeam}
        targetScore={targetScore}
        waitingRematch={waitingRematch}
        pending={pending}
        error={error}
        onPlayAgain={() => {
          setError(null);
          startTransition(async () => {
            const result = await playAgain(code);
            if (result.error) {
              setError(result.error);
              return;
            }
            if (result.view.kind === "playing") {
              router.refresh();
            } else {
              setWaitingRematch(true);
            }
          });
        }}
        onLeave={() => {
          startTransition(async () => {
            await leaveRoom(code);
            router.push("/");
          });
        }}
      />
      </TableSurface>
    );
  }

  // Resumo da rodada que acabou: a atual (enquanto a próxima não começa) ou a anterior.
  const summary = round.status === "finished" ? round : data.previousRound;
  const showSummary = summary !== null && summary.id !== dismissedSummary;

  return (
    <TableSurface table={appearance.table}>
      <MatchTable
        tileStyle={appearance.tiles}
        onOpenAppearance={() => setAppearanceOpen(true)}
        data={data}
        players={players}
        viewerId={viewerId}
        targetScore={targetScore}
        secondsLeft={secondsLeft}
        turnTime={turnTime}
        pending={pending}
        error={error}
        onPlay={(tile: Tile, side: Side) =>
          playMove({ type: "play", tile, side }, () => playTile(round.id, tile, side))
        }
        onPass={() => playMove({ type: "pass" }, () => passTurn(round.id))}
        offlineIds={offlineIds}
        onSendMessage={sendMessage}
        messageCoolingDown={!canSendQuickMessage(lastMessageSentAt, now)}
        messages={messages}
        messageAnnouncement={messageAnnouncement}
        onAbandon={() => {
          setError(null);
          startTransition(async () => {
            const result = await abandonMatch(roomId);
            if (result.ok) router.push("/");
            else setError(result.message);
          });
        }}
        onCancelMatch={
          isHost
            ? (mode) => {
                setError(null);
                startTransition(async () => {
                  const result = await cancelMatch(roomId, mode);
                  if (!result.ok) setError(result.message);
                  // A tela de partida cancelada leva à sala de espera ou avisa que a mesa fechou.
                  requestReload();
                });
              }
            : undefined
        }
      />
      {summary ? (
        <Modal
          open={showSummary}
          onClose={() => setDismissedSummary(summary.id)}
          labelledBy="round-summary-title"
          className="mx-4 w-full max-w-[440px] rounded-[20px] border border-cream/15 bg-ink"
        >
          <div className="flex flex-col gap-5 p-6">
            <RoundSummary
              round={summary}
              players={players}
              viewerId={viewerId}
              viewerTeam={viewerTeam}
              titleId="round-summary-title"
            />
            <button
              type="button"
              data-autofocus
              onClick={() => setDismissedSummary(summary.id)}
              className="h-12 rounded-[9px] bg-mustard text-[16px] font-bold text-ink hover:brightness-105"
            >
              {round.status === "finished" ? "Aguardando a próxima rodada..." : "Continuar"}
            </button>
          </div>
        </Modal>
      ) : null}
      {appearanceDialog}
    </TableSurface>
  );
}
