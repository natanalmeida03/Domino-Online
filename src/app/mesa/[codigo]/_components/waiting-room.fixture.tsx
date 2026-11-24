"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BOT_NAMES } from "@/lib/game/bot";
import {
  DEFAULT_RULES,
  freeSeats,
  movePlayerToTeam,
  removePlayer,
  reseatPlayers,
  setPlayerReady,
  swapPlayers,
  type WaitingRoomState,
} from "@/lib/room/waiting-room";
import { WaitingRoom } from "./waiting-room";

export const DEMO_VIEWER_ID = "voce";

/** Sala de exemplo, usada nos testes da tela. */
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
 * Sala de espera com dados de exemplo e estado local, usada nos testes da tela.
 * A página de verdade usa o `LiveWaitingRoom`, ligado ao Supabase.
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
      onSwapPlayers={(userId, otherId) =>
        setRoom((current) => ({
          ...current,
          players: [...swapPlayers(current.players, userId, otherId)],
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
      onAddBot={(team, level) =>
        setRoom((current) => {
          const [seat] = freeSeats(current.players, team, current.rules.format);
          if (seat === undefined) return current;
          const bots = current.players.filter((player) => player.botLevel).length;
          const bot = {
            userId: `bot:demo-${seat}`,
            name: BOT_NAMES[bots % BOT_NAMES.length],
            team,
            seat,
            isReady: true,
            isConnected: true,
            botLevel: level,
          };
          return { ...current, players: [...current.players, bot] };
        })
      }
      onSetBotLevel={(userId, level) =>
        setRoom((current) => ({
          ...current,
          players: current.players.map((player) =>
            player.userId === userId ? { ...player, botLevel: level } : player,
          ),
        }))
      }
      onStart={() => {
        // Na sala de exemplo não há partida para começar.
      }}
      onLeave={() => router.push("/")}
    />
  );
}
