/** Signature shared by the author's tools, with the way back to the portfolio. */
export function PortfolioBanner() {
  return (
    <div className="flex flex-wrap justify-center gap-x-2 bg-pine-ink px-3 py-1 text-xs leading-normal text-white/75 print:hidden">
      Un projet de Noé Quetin
      <span aria-hidden>·</span>
      <a href="https://quetinn.github.io/" className="font-semibold text-white hover:underline">
        Voir le portfolio →
      </a>
    </div>
  );
}
