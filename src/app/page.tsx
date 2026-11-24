import { DecorTile } from "./_components/decor-tile";
import { HomeForm } from "./_components/home-form";
import { IconLink } from "./_components/icon-button";
import { HelpIcon } from "./_components/icons";
import { TableFrame } from "./_components/table-frame";

export default function Home() {
  return (
    <TableFrame>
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

      <header className="relative flex items-center justify-between gap-4 px-6 pt-5 sm:px-10 sm:pt-8">
        <p className="text-[13px] font-semibold tracking-wide text-cream-soft uppercase">
          Bom jogo. Boa companhia.
        </p>
        <IconLink href="/como-jogar" label="Como jogar" icon={<HelpIcon />} />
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

      <footer className="relative px-6 pb-10 text-center text-[14px] text-sage sm:pb-16">
        Cada um na sua tela. Todo mundo na mesma mesa.
      </footer>
    </TableFrame>
  );
}
