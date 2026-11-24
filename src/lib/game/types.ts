/** Valor de uma metade da peça: de 0 (branco) a 6. */
export type Pip = number;

/**
 * Uma peça de dominó. No monte e na mão fica normalizada (`[menor, maior]`);
 * na mesa fica orientada da esquerda para a direita.
 */
export type Tile = readonly [Pip, Pip];

/** Lugar na mesa. Parceiros sentam frente a frente: 0 e 2, 1 e 3. */
export type Seat = 0 | 1 | 2 | 3;

/** Dupla: 0 (lugares 0 e 2) ou 1 (lugares 1 e 3). */
export type Team = 0 | 1;

/** Ponta da mesa em que a peça é encaixada. */
export type Side = "left" | "right";

/** Peças de um jogador. */
export type Hand = readonly Tile[];

/** Peças da mesa, orientadas da esquerda para a direita. */
export interface Board {
  readonly tiles: readonly Tile[];
  /** Peça obrigatória da saída (o 6|6 na primeira rodada), ou `null` se qualquer peça serve. */
  readonly openingTile: Tile | null;
  /**
   * Posição da primeira peça jogada (a saída) em `tiles`: quantas peças entraram na ponta
   * esquerda depois dela. Sem o campo (mesas antigas), vale 0. Serve só para desenhar a mesa.
   */
  readonly anchor?: number;
}

export type Move =
  | { readonly type: "play"; readonly seat: Seat; readonly tile: Tile; readonly side: Side }
  | { readonly type: "pass"; readonly seat: Seat };

export type PlayMove = Extract<Move, { type: "play" }>;

/** Jogada possível para uma mão, sem o lugar de quem joga. */
export interface ValidMove {
  readonly tile: Tile;
  readonly side: Side;
}

export interface RoundState {
  /** Mãos indexadas pelo lugar (0 a 3). */
  readonly hands: readonly Hand[];
  readonly board: Board;
  readonly startingSeat: Seat;
  readonly currentSeat: Seat;
  /** Última peça jogada (os passes não entram), usada para pontuar a batida. */
  readonly lastPlay: PlayMove | null;
}

export type MoveError =
  | "round_over"
  | "not_your_turn"
  | "tile_not_in_hand"
  | "tile_does_not_fit"
  | "must_play";

export type MoveResult =
  | { readonly ok: true; readonly state: RoundState }
  | { readonly ok: false; readonly error: MoveError };

export type RoundEndReason = "domino" | "blocked";

export interface RoundOutcome {
  readonly reason: RoundEndReason;
  /** Dupla vencedora, ou `null` no jogo trancado. */
  readonly winnerTeam: Team | null;
  /** Quem começa a próxima rodada, ou `null` no trancado (sai quem tem o 6|6). */
  readonly winnerSeat: Seat | null;
}

export type DominoType = "simple" | "double" | "both_ends" | "double_both_ends";

export interface RoundScore extends RoundOutcome {
  /** Pontos da dupla vencedora, já multiplicados pelo valor da rodada; 0 no trancado. */
  readonly points: number;
  /** Valor da rodada: 1x, ou 2x, 4x... depois de trancados seguidos. */
  readonly multiplier: number;
  /** Tipo da batida; `null` no jogo trancado. */
  readonly dominoType: DominoType | null;
}

/** Placar da partida: pontos da dupla 0 e da dupla 1. */
export type MatchScore = readonly [number, number];

/** Gerador de números aleatórios em [0, 1), injetado para os testes serem determinísticos. */
export type Rng = () => number;
