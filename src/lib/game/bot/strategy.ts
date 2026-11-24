/**
 * Estratégia dos bots, em funções puras. O bot só usa o que um jogador de verdade sabe: a
 * própria mão, a mesa, quantas peças cada um tem e o histórico de jogadas e passes da
 * rodada. Nunca lê a mão dos outros.
 */

import { createBoard, getEnds, getValidMoves, placeTile } from "../board";
import { DOMINO_POINTS, getDominoType } from "../scoring";
import { MAX_PIP, isDouble, nextSeat, pipCount, sameTile, teamOf } from "../tiles";
import type { Board, Hand, Move, Pip, Rng, Seat, Tile, ValidMove } from "../types";

export type BotLevel = "easy" | "medium" | "hard";

export const BOT_LEVELS: readonly BotLevel[] = ["easy", "medium", "hard"];

/** O que o bot enxerga na vez dele. */
export interface BotView {
  readonly seat: Seat;
  readonly hand: Hand;
  readonly board: Board;
  /** Jogadas e passes da rodada, do primeiro ao último. */
  readonly history: readonly Move[];
}

/** Quantas peças do duplo-seis têm cada número (o carroção conta uma vez). */
const TILES_PER_PIP = MAX_PIP + 1;

export function isBotLevel(value: unknown): value is BotLevel {
  return typeof value === "string" && (BOT_LEVELS as readonly string[]).includes(value);
}

/** Escolhe a jogada do bot. Sempre devolve uma jogada válida (ou o passe, sem opção). */
export function chooseMove(view: BotView, level: BotLevel, rng: Rng): Move {
  const options = getValidMoves(view.hand, view.board);
  if (options.length === 0) return { type: "pass", seat: view.seat };

  const choice =
    level === "easy"
      ? options[Math.floor(rng() * options.length)]
      : bestBy(options, (option) => (level === "medium" ? mediumScore : hardScore)(view, option), rng);

  return { type: "play", seat: view.seat, tile: choice.tile, side: choice.side };
}

/** Opção de maior nota; empate é desfeito pelo `rng`. */
function bestBy(options: readonly ValidMove[], score: (option: ValidMove) => number, rng: Rng): ValidMove {
  let best: ValidMove[] = [];
  let bestScore = -Infinity;
  for (const option of options) {
    const value = score(option);
    if (value > bestScore + 1e-9) {
      best = [option];
      bestScore = value;
    } else if (Math.abs(value - bestScore) <= 1e-9) {
      best.push(option);
    }
  }
  return best[Math.floor(rng() * best.length)];
}

function remainingHand(hand: Hand, tile: Tile): Tile[] {
  const index = hand.findIndex((t) => sameTile(t, tile));
  return hand.filter((_, i) => i !== index);
}

/** Quantas peças da mão encaixam em alguma das pontas. */
function tilesMatching(hand: Hand, ends: readonly [Pip, Pip]): number {
  return hand.filter((t) => t.includes(ends[0]) || t.includes(ends[1])).length;
}

/**
 * Médio: livra-se primeiro das peças de mais pontos e dos carroções (que travam a mão) e
 * prefere deixar na mesa pontas que ele mesmo consegue cobrir, para não ficar sem jogada.
 */
function mediumScore(view: BotView, option: ValidMove): number {
  const after = placeTile(view.board, option.tile, option.side);
  const rest = remainingHand(view.hand, option.tile);
  if (rest.length === 0) return 1000;
  const ends = getEnds(after)!;
  return pipCount(option.tile) + (isDouble(option.tile) ? 6 : 0) + 3 * tilesMatching(rest, ends);
}

/** Números que cada lugar já mostrou não ter (passou com essas pontas na mesa). */
export function knownMissing(history: readonly Move[]): Set<Pip>[] {
  const missing = [0, 1, 2, 3].map(() => new Set<Pip>());
  let board = createBoard(null);
  for (const move of history) {
    if (move.type === "play") {
      board = placeTile(board, move.tile, move.side);
      continue;
    }
    const ends = getEnds(board);
    if (ends) {
      missing[move.seat].add(ends[0]);
      missing[move.seat].add(ends[1]);
    }
  }
  return missing;
}

/** Quantas peças com o número já estão à vista do bot (na mesa ou na mão dele). */
function seenWith(pip: Pip, board: Board, hand: Hand): number {
  return [...board.tiles, ...hand].filter((t) => t.includes(pip)).length;
}

/** Pontos da melhor batida possível com a última peça da mão na mesa indicada. */
function bestFinish(board: Board, tile: Tile): number {
  return getValidMoves([tile], board).reduce((best, option) => {
    const type = getDominoType(board, option);
    return Math.max(best, DOMINO_POINTS[type]);
  }, 0);
}

/**
 * Difícil: bate valendo o máximo possível e, com duas peças, arma a batida mais cara. No
 * resto, joga com a nota do médio somada ao que sabe dos passes: deixa pontas que os
 * adversários não têm (ou que ninguém mais pode ter) e evita as que o parceiro não tem.
 */
function hardScore(view: BotView, option: ValidMove): number {
  const rest = remainingHand(view.hand, option.tile);
  if (rest.length === 0) {
    return 10_000 + DOMINO_POINTS[getDominoType(view.board, option)];
  }

  const after = placeTile(view.board, option.tile, option.side);
  const ends = getEnds(after)!;
  let score = mediumScore(view, option);

  if (rest.length === 1) {
    score += 50 * bestFinish(after, rest[0]);
  }

  const missing = knownMissing(view.history);
  const partner = nextSeat(nextSeat(view.seat));
  const opponents = [nextSeat(view.seat), nextSeat(partner)];
  const endPips = ends[0] === ends[1] ? [ends[0]] : [ends[0], ends[1]];

  for (const pip of endPips) {
    // Todas as peças com esse número estão à vista: ninguém mais consegue jogar nessa ponta.
    const exhausted = seenWith(pip, after, rest) >= TILES_PER_PIP;
    for (const seat of opponents) {
      if (exhausted || missing[seat].has(pip)) score += 4;
    }
    if (!exhausted && missing[partner].has(pip)) score -= 3;
  }

  // O próximo a jogar é adversário: se ele não tem nenhuma das pontas, passa.
  const next = nextSeat(view.seat);
  if (teamOf(next) !== teamOf(view.seat) && endPips.every((pip) => missing[next].has(pip))) {
    score += 5;
  }

  return score;
}
