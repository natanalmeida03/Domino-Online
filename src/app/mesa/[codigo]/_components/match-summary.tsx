import type { SeatedPlayer } from "@/app/_actions/room-view";
import { teamOf, type Seat, type Tile } from "@/lib/game";
import type { PlayerRound } from "@/lib/match/player-round";

type MatchSummaryProps = {
  data: PlayerRound;
  players: readonly SeatedPlayer[];
  viewerId: string;
};

const tileLabel = (tile: Tile) => `${tile[0]}|${tile[1]}`;

/**
 * Resumo da rodada em andamento: de quem é a vez, quantas peças cada um tem e a mão do
 * jogador. Provisório até a tela da mesa durante a partida.
 */
export function MatchSummary({ data, players, viewerId }: MatchSummaryProps) {
  const { round, hand } = data;
  const nameOf = (seat: Seat) => {
    const player = players.find((p) => p.seat === seat);
    if (!player) return `Lugar ${seat + 1}`;
    return player.userId === viewerId ? "Você" : player.name;
  };
  const turn = nameOf(round.currentSeat);
  const opening = round.board.openingTile;

  return (
    <div className="relative m-auto flex w-full max-w-[420px] flex-col gap-6 px-6 text-cream">
      <header className="text-center">
        <h1 className="font-wonk font-display text-3xl leading-tight font-black">
          Rodada {round.number}
        </h1>
        <p role="status" className="mt-2 text-[15px] text-sage">
          {turn === "Você" ? "É a sua vez" : `Vez de ${turn}`}
          {round.board.tiles.length === 0 && opening
            ? `, saindo com o ${tileLabel(opening)}.`
            : "."}
        </p>
      </header>

      <section aria-labelledby="players-title">
        <h2 id="players-title" className="text-[13px] font-medium tracking-wide text-sage uppercase">
          Jogadores
        </h2>
        <ul className="mt-2 divide-y divide-cream/10 rounded-lg border border-cream/15 bg-field/60">
          {([0, 1, 2, 3] as const).map((seat) => (
            <li key={seat} className="flex items-center justify-between px-4 py-2 text-[15px]">
              <span>
                {nameOf(seat)} <span className="text-sage">· time {teamOf(seat) + 1}</span>
              </span>
              <span>
                {round.tileCounts[seat] ?? 0} {round.tileCounts[seat] === 1 ? "peça" : "peças"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hand-title">
        <h2 id="hand-title" className="text-[13px] font-medium tracking-wide text-sage uppercase">
          Sua mão
        </h2>
        {hand ? (
          <ul className="mt-2 flex flex-wrap gap-2" aria-label={`${hand.length} peças`}>
            {hand.map((tile) => (
              <li
                key={tileLabel(tile)}
                className="rounded-md border border-cream/30 bg-cream px-3 py-2 font-mono text-[15px] font-bold text-ink"
              >
                {tileLabel(tile)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[15px] text-sage">Você não recebeu peças nesta rodada.</p>
        )}
      </section>
    </div>
  );
}
