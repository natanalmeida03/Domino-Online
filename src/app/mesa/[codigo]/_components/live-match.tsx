"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { startNextRound } from "@/app/_actions/match";
import type { RoomView } from "@/app/_actions/room-view";
import { claimTurnTimeout, passTurn, playTile, type MoveActionResult } from "@/app/_actions/round";
import { leaveRoom, playAgain } from "@/app/_actions/waiting-room";
import { RoomMessage } from "@/app/mesa/_components/room-message";
import { teamOf, turnSecondsLeft, type Seat, type Side, type Tile } from "@/lib/game";
import { applyOptimisticMove, roundToShow, type OptimisticMove } from "@/lib/match/optimistic-move";
import { loadPlayerRound, type PlayerRound } from "@/lib/match/player-round";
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

/**
 * Partida em andamento. Cada jogador lê, com o próprio login (RLS), o estado público da
 * rodada e só a própria mão, e recarrega quando a partida, a rodada ou as jogadas mudam no
 * banco. As jogadas vão para as Server Functions, que validam e gravam; enquanto isso, a
 * própria jogada já aparece na tela (estado otimista) e some se o servidor recusar.
 */
export function LiveMatch({ code, view }: { code: string; view: PlayingView }) {
  const { roomId, viewerId, players, targetScore, turnTime } = view;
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
          setData(next);
          setFailed(false);
        } catch (cause) {
          console.error("Falha ao carregar a rodada:", cause);
          setFailed(true);
        }
      } while (reloadAgain.current);
      loading.current = false;
    })();
  }, [roomId, viewerId]);

  useEffect(() => {
    const supabase = createClient();
    let channel: RealtimeChannel | null = null;

    // Inscreve no próximo ciclo (Strict Mode monta, desmonta e monta de novo na hora).
    const timer = setTimeout(() => {
      channel = supabase
        .channel(`partida:${roomId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "matches", filter: `room_id=eq.${roomId}` },
          reload,
        )
        // O RLS só entrega as rodadas e jogadas das mesas do jogador.
        .on("postgres_changes", { event: "*", schema: "public", table: "rounds" }, reload)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "moves" }, reload)
        .subscribe((status) => {
          if (status === "SUBSCRIBED") reload();
        });
    }, 0);

    return () => {
      clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [roomId, reload]);

  // Relógio da vez.
  useEffect(() => {
    if (turnTime === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [turnTime]);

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
        reload();
      });
    },
    [reload],
  );

  const viewerSeat = (players.find((p) => p.userId === viewerId)?.seat ?? 0) as Seat;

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
        reload();
      });
  };

  // Tempo esgotado: qualquer jogador pede ao servidor a jogada automática (uma por vez).
  useEffect(() => {
    if (!round || !roundPlaying || secondsLeft !== 0) return;
    const key = `${round.id}:${round.moveCount}`;
    const last = lastTimeoutClaim.current;
    if (last?.key === key && Date.now() - last.at < TIMEOUT_RETRY_MS) return;
    lastTimeoutClaim.current = { key, at: Date.now() };
    void claimTurnTimeout(round.id).then((result) => {
      if (result.ok) reload();
    });
  }, [round, roundPlaying, secondsLeft, reload]);

  // Se a rodada acabou e a próxima não apareceu (o servidor falhou ao começá-la), começa.
  useEffect(() => {
    if (!round || !match || round.status !== "finished" || match.status !== "playing") return;
    const timer = setTimeout(() => {
      void startNextRound(match.id).then(reload);
    }, NEXT_ROUND_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [round, match, reload]);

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
