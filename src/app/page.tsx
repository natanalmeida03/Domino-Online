import Link from "next/link";
import { DecorTile } from "./_components/decor-tile";
import { HomeForm } from "./_components/home-form";

export default function Home() {
  return (
    <main className="wood-frame flex flex-1 p-2 sm:p-7">
      {/* Acabamento da mesa */}
      <div className="flex flex-1 rounded-[28px] border-2 border-rim-border bg-rim p-1.5 sm:rounded-[44px] sm:p-2">
        {/* Tampo verde */}
        <div className="felt relative flex min-h-[calc(100dvh-36px)] flex-1 flex-col overflow-hidden rounded-[22px] sm:min-h-[calc(100dvh-76px)] sm:rounded-[34px]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-3 rounded-[16px] border border-felt-line sm:inset-[21px] sm:rounded-[24px]"
          />

          <DecorTile
            src="/tiles/tile-featured-1.svg"
            width={78}
            height={156}
            imageWidth={92}
            imageHeight={171}
            rotate={17}
            className="top-[155px] right-[172px] hidden h-[172px] w-[120px] lg:flex"
          />
          <DecorTile
            src="/tiles/tile-featured-2.svg"
            width={70.8}
            height={141.6}
            imageWidth={84.8}
            imageHeight={156.6}
            rotate={-21}
            className="top-[207px] right-[53px] hidden h-[158px] w-[117px] lg:flex"
          />
          <DecorTile
            src="/tiles/tile-6-3.svg"
            width={67.5}
            height={135}
            imageWidth={81.5}
            imageHeight={150}
            rotate={19}
            className="bottom-[139px] left-[95px] hidden h-[150px] w-[108px] lg:flex"
          />
          <DecorTile
            src="/tiles/tile-3-5.svg"
            width={67.5}
            height={135}
            imageWidth={81.5}
            imageHeight={150}
            rotate={-12}
            className="bottom-[136px] left-[227px] hidden h-[146px] w-[94px] lg:flex"
          />

          <header className="relative flex items-start justify-between gap-4 px-6 pt-6 sm:pt-[38px] sm:pr-[86px] sm:pl-[43px]">
            <p className="pt-0.5 text-[11px] font-semibold text-sage-muted uppercase">
              Bom jogo. Boa companhia.
            </p>
            <Link
              href="/como-jogar"
              className="rounded text-[13px] font-medium text-cream-soft transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard"
            >
              Como jogar
            </Link>
          </header>

          <div className="relative flex flex-1 flex-col items-center justify-center px-6 py-12 sm:pb-[104px]">
            <h1 className="text-center">
              <span className="font-wonk block font-display text-[clamp(4.5rem,18vw,7.25rem)] leading-[1.23] font-black tracking-[-0.04em] text-cream">
                dominó
              </span>
              <span className="mt-1.5 flex items-center justify-center gap-[73px] text-[17px] leading-[21px] font-bold text-cream">
                <span aria-hidden className="h-px w-[55px] bg-cream/60" />
                ONLINE
                <span aria-hidden className="h-px w-[55px] bg-cream/60" />
              </span>
            </h1>

            <div className="mt-[26px] flex w-full justify-center">
              <HomeForm />
            </div>
          </div>

          <footer className="relative px-6 pb-12 text-center text-[13px] text-sage sm:pb-24">
            Cada um na sua tela. Todo mundo na mesma mesa.
          </footer>
        </div>
      </div>
    </main>
  );
}
