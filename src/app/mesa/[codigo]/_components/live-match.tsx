"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { RoomView } from "@/app/_actions/room-view";
import { RoomMessage } from "@/app/mesa/_components/room-message";
import { loadPlayerRound, type PlayerRound } from "@/lib/match/player-round";
import { createClient } from "@/lib/supabase/client";
import { MatchSummary } from "./match-summary";

type PlayingView = Extract<RoomView, { kind: "playing" }>;

/**
 * Partida em andamento. Cada jogador lê, com o próprio login (RLS), o estado público da
 * rodada e só a própria mão, e recarrega quando a partida ou a rodada mudam no banco.
 */
export function LiveMatch({ view }: { view: PlayingView }) {
  const { roomId, viewerId, players } = view;
  const [data, setData] = useState<PlayerRound | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);
  const reloadAgain = useRef(false);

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
          setData(await loadPlayerRound(supabase, roomId, viewerId));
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
        // O RLS só entrega as rodadas das mesas do jogador.
        .on("postgres_changes", { event: "*", schema: "public", table: "rounds" }, reload)
        .subscribe((status) => {
          if (status === "SUBSCRIBED") reload();
        });
    }, 0);

    return () => {
      clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [roomId, reload]);

  if (failed && !data) {
    return <RoomMessage title="Não foi possível carregar a partida." />;
  }
  if (!data) {
    return (
      <p role="status" className="relative m-auto text-sm text-sage">
        Distribuindo as peças...
      </p>
    );
  }
  return <MatchSummary data={data} players={players} viewerId={viewerId} />;
}
