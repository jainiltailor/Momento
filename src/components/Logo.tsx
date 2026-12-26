/** The Momento mark: a silver M drawn as a strip of film, with gold perforations. Same drawing as public/favicon.svg. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#1b1f4b" />
      <path
        d="M15 49V17l17 20 17-20v32"
        fill="none"
        stroke="#e2e5ea"
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g fill="#c29b3a">
        {[13, 47].flatMap((x) =>
          [25, 33, 41].map((y) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="4" height="4" rx="1" />
          )),
        )}
      </g>
    </svg>
  );
}
