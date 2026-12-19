import { cn } from "@/lib/cn";

type Tone = "color" | "light";

const tones: Record<Tone, { blue: string; green: string }> = {
  color: { blue: "#106EA2", green: "#91B83F" },
  light: { blue: "#ffffff", green: "#d4ec8c" },
};

export function BrandMark({
  className,
  title = "DENTORA",
  tone = "color",
}: {
  className?: string;
  title?: string;
  tone?: Tone;
}) {
  const { blue, green } = tones[tone];
  return (
    <svg viewBox="-40 -10 880 980" role="img" aria-label={title} className={cn("h-9 w-auto shrink-0", className)}>
       <g fill="none" stroke={blue} strokeWidth="44" strokeLinecap="round" strokeLinejoin="round"> <path d="M365 72C280 74 170 38 100 76C40 108 30 175 62 265C92 355 100 470 105 600C110 720 130 820 188 880C214 906 250 912 258 878C262 800 258 705 258 640C258 570 300 505 370 505C440 505 490 560 495 640C500 740 498 830 503 880C508 912 545 902 575 868C615 820 625 700 632 575"/> <path d="M688 208C705 150 692 98 640 72C590 46 520 60 470 80C400 112 300 152 182 176"/> </g> <path d="M598 272h100v80h80v100h-80v80H598v-80h-80V352h80z" fill={green} stroke={green} strokeWidth="22" strokeLinejoin="round"/> <path d="M737 271Q737 288 754 288Q737 288 737 305Q737 288 720 288Q737 288 737 271ZM437 394Q437 411 454 411Q437 411 437 428Q437 411 420 411Q437 411 437 394ZM545 486Q545 503 562 503Q545 503 545 520Q545 503 528 503Q545 503 545 486ZM738 475Q738 492 755 492Q738 492 738 509Q738 492 721 492Q738 492 738 475Z" fill={green}/> 
    </svg>
  );
}
