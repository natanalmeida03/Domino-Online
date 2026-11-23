import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Como jogar · Dominó Online",
  description: "Regras do dominó em duplas jogado no Dominó Online.",
};

const SCORING = [
  {
    name: "Batida simples",
    example: "Peça comum encaixada em uma ponta.",
    points: 1,
  },
  {
    name: "Batida de bucha",
    example: "A última peça é um carroção, encaixado em uma ponta.",
    points: 2,
  },
  {
    name: "Batida nas duas pontas",
    example: "Peça comum que serve nas duas pontas (pontas 3 e 5, peça 3|5).",
    points: 2,
  },
  {
    name: "Bucha nas duas pontas",
    example: "As duas pontas iguais e a última peça é o carroção delas (pontas 4 e 4, peça 4|4).",
    points: 4,
  },
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display text-xl font-bold text-mustard">{title}</h2>
      <div className="space-y-2 text-[15px] leading-relaxed text-cream-soft">{children}</div>
    </section>
  );
}

export default function HowToPlay() {
  return (
    <main className="wood-frame flex flex-1 p-2 sm:p-7">
      <div className="flex flex-1 rounded-[28px] border-2 border-rim-border bg-rim p-1.5 sm:rounded-[44px] sm:p-2">
        <div className="felt relative flex min-h-[calc(100dvh-36px)] flex-1 flex-col overflow-hidden rounded-[22px] sm:min-h-[calc(100dvh-76px)] sm:rounded-[34px]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-3 rounded-[16px] border border-felt-line sm:inset-[21px] sm:rounded-[24px]"
          />

          <header className="relative px-6 pt-6 sm:pt-[38px] sm:pl-[43px]">
            <Link
              href="/"
              className="rounded text-[13px] font-medium text-cream-soft transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard"
            >
              ← Voltar para o início
            </Link>
          </header>

          <article className="relative mx-auto w-full max-w-2xl flex-1 space-y-8 px-6 py-10 sm:py-14">
            <h1 className="font-wonk text-center font-display text-[clamp(2.75rem,10vw,4rem)] leading-tight font-black tracking-[-0.03em] text-cream">
              Como jogar
            </h1>

            <Section title="A mesa">
              <p>
                São 28 peças (do 0|0 ao 6|6) e 4 jogadores divididos em 2 duplas. Os
                parceiros sentam frente a frente, e cada jogador recebe 7 peças.
              </p>
              <p>
                Ninguém começa com mais de 5 buchas (carroções). Se o embaralhamento der
                6 ou 7 para alguém, as peças são embaralhadas e distribuídas de novo.
              </p>
            </Section>

            <Section title="Quem começa">
              <p>
                Na primeira rodada, começa quem tem o carroção de seis (6|6). Nas
                seguintes, começa quem bateu a rodada anterior.
              </p>
            </Section>

            <Section title="Na sua vez">
              <p>
                Encaixe uma peça em uma das duas pontas da mesa: o número da peça precisa
                ser igual ao da ponta. Sem peça que sirva, você passa a vez. Não há compra.
              </p>
            </Section>

            <Section title="Batida e pontuação">
              <p>
                Quem fica sem peças primeiro bate e ganha a rodada para a sua dupla. Os
                pontos dependem da última peça:
              </p>
              <div className="overflow-x-auto rounded-xl border border-felt-line">
                <table className="w-full text-left text-[14px]">
                  <thead className="bg-rim/40 text-[12px] text-sage uppercase">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-semibold">
                        Batida
                      </th>
                      <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                        Pontos
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {SCORING.map((row) => (
                      <tr key={row.name} className="border-t border-felt-line">
                        <th scope="row" className="px-4 py-3 align-top font-normal">
                          <span className="block font-semibold text-cream">{row.name}</span>
                          <span className="block text-[13px] text-sage">{row.example}</span>
                        </th>
                        <td className="px-4 py-3 text-right align-top font-display text-lg font-bold text-mustard">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section title="Jogo trancado">
              <p>
                Se ninguém consegue jogar, o jogo tranca. Cada dupla soma os pontos das
                peças que sobraram nas mãos, e a dupla com menos pontos ganha 1 ponto.
              </p>
            </Section>

            <Section title="Fim da partida">
              <p>Vence a primeira dupla a chegar a 4 pontos.</p>
            </Section>

            <div className="flex justify-center pt-2">
              <Link
                href="/"
                className="rounded-xl bg-mustard px-8 py-3 text-[15px] font-bold text-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
              >
                Bora jogar
              </Link>
            </div>
          </article>
        </div>
      </div>
    </main>
  );
}
