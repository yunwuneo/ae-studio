import React from 'react'

interface BrandMarkProps {
  className?: string
  animated?: boolean
  showGuides?: boolean
  interactive?: boolean
}

/**
 * AE Studio isometric spatial brand emblem.
 * Represents an architectural offline experience space (Pop-up / Roadshow / Booth)
 * with deep pine green focal podium and precision drafting geometry.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({
  className = 'w-8 h-8',
  animated = false,
  showGuides = false,
  interactive = false
}) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={`${className} ${interactive ? 'group/brand overflow-visible' : ''}`}
      aria-hidden="true"
    >
      {/* Subtle architectural corner registration crosshairs (splash only) */}
      {showGuides && (
        <g
          className={`stroke-zinc-500 dark:stroke-zinc-400 ${animated ? 'ae-animate-tick' : 'opacity-40'}`}
          strokeWidth="1"
          strokeLinecap="round"
        >
          <path d="M4 10H8M6 8V12" />
          <path d="M56 10H60M58 8V12" />
          <path d="M4 54H8M6 52V56" />
          <path d="M56 54H60M58 52V56" />
        </g>
      )}

      {/* Outer isometric spatial frame */}
      <path
        d="M32 7L53.65 19.5V44.5L32 57L10.35 44.5V19.5L32 7Z"
        pathLength={100}
        className={`stroke-zinc-900 dark:stroke-zinc-100 ${animated ? 'ae-animate-stroke' : ''}`}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />

      {/* Internal structural spatial axes */}
      <g
        className={`stroke-zinc-900/45 dark:stroke-zinc-100/45 ${animated ? 'ae-animate-stroke-inner' : ''}`}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10.35 19.5L32 32" pathLength={100} />
        <path d="M53.65 19.5L32 32" pathLength={100} />
        <path d="M32 32V57" pathLength={100} />
      </g>

      {/* Left lower subtle shaded plane for architectural depth */}
      <path
        d="M10.35 19.5L32 32V57L10.35 44.5V19.5Z"
        className={`fill-zinc-900/[0.045] dark:fill-white/[0.05] ${animated ? 'ae-animate-facet' : ''}`}
      />

      {/* Elevated central focal spatial podium in deep pine green */}
      <g
        className={
          interactive
            ? 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/brand:-translate-y-[2.2px]'
            : ''
        }
      >
        <path
          d="M32 19.5L43 25.85L32 32.2L21 25.85L32 19.5Z"
          className={`fill-[#225d4e] dark:fill-[#4ab394] ${animated ? 'ae-animate-facet' : ''}`}
        />

        {/* Fine top highlight hairline on podium */}
        <path
          d="M21 25.85L32 19.5L43 25.85"
          pathLength={100}
          className={`stroke-[#225d4e] dark:stroke-[#5cb89e] ${animated ? 'ae-animate-stroke-inner' : ''}`}
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}
