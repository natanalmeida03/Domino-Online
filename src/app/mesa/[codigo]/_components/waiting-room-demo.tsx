"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DEFAULT_RULES,
  movePlayerToTeam,
  removePlayer,
  reseatPlayers,
  setPlayerReady,
  type WaitingRoomState,
} from "@/lib/room/waiting-room";
import { WaitingRoom } from "./waiting-room";

export const DEMO_VIEWER_ID = "voce";

/** Sala de exemplo do protótipo, usada até a ligação com o Supabase (#12). */
export function createSampleRoom(code: string): WaitingRoomState {
  return {
    code,
    name: "Mesa da turma",
    hostId: DEMO_VIEWER_ID,
    visibility: "private",
    rules: DEFAULT_RULES,
    players: [
      { userId: DEMO_VIEWER_ID, name: "Lu", team: 0, seat: 0, isReady: false, isConnected: true },
      { userId: "rafa", name: "Rafa", team: 0, seat: 2, isReady: false, isConnected: true },
      { userId: "marina", name: "Marina", team: 1, seat: 1, isReady: true, isConnected: true },
    ],
  };
}

/**
 * Sala de espera com dados de exemplo e estado local. A #12 troca isto pelo estado
 * vindo do Supabase/Realtime, mantendo o `WaitingRoom` como está.
 */
export function WaitingRoomDemo({ code }: { code: string }) {
  const router = useRouter();
  const [room, setRoom] = useState(() => createSampleRoom(code));

  return (
    <WaitingRoom
      room={room}
      viewerId={DEMO_VIEWER_ID}
      onMovePlayer={(userId, team) =>
        setRoom((current) => ({
          ...current,
          players: [...movePlayerToTeam(current.players, userId, team, current.rules.format)],
        }))
      }
      onRemovePlayer={(userId) =>
        setRoom((current) => ({ ...current, players: removePlayer(current.players, userId) }))
      }
      onToggleReady={() =>
        setRoom((current) => {
          const viewer = current.players.find((player) => player.userId === DEMO_VIEWER_ID);
          return {
            ...current,
            players: setPlayerReady(current.players, DEMO_VIEWER_ID, !viewer?.isReady),
          };
        })
      }
      onRulesChange={(rules) =>
        setRoom((current) => ({
          ...current,
          rules,
          players:
            rules.format === current.rules.format
              ? current.players
              : reseatPlayers(current.players, rules.format),
        }))
      }
      onStart={() => {
        // O início da partida é ligado ao banco na #12.
      }}
      onLeave={() => router.push("/")}
    />
  );
}
