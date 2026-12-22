import type { CSSProperties } from 'react';

interface ButterflySpec {
  id: string;
  left: string;
  top: string;
  size: number;
  rotate: number;
  driftDuration: string;
  driftDelay: string;
  wingDuration: string;
  blinkDuration: string;
  blinkDelay: string;
  dx: string;
  dy: string;
}

const BUTTERFLIES: ButterflySpec[] = [
  { id: 'bf-1', left: '6%', top: '12%', size: 34, rotate: -18, driftDuration: '20s', driftDelay: '0s', wingDuration: '0.52s', blinkDuration: '3.2s', blinkDelay: '0.2s', dx: '42px', dy: '-26px' },
  { id: 'bf-2', left: '22%', top: '64%', size: 26, rotate: 14, driftDuration: '24s', driftDelay: '-4s', wingDuration: '0.62s', blinkDuration: '2.7s', blinkDelay: '1.1s', dx: '-34px', dy: '-38px' },
  { id: 'bf-3', left: '46%', top: '18%', size: 30, rotate: 24, driftDuration: '22s', driftDelay: '-8s', wingDuration: '0.48s', blinkDuration: '3.6s', blinkDelay: '0.7s', dx: '38px', dy: '24px' },
  { id: 'bf-4', left: '72%', top: '10%', size: 38, rotate: -22, driftDuration: '26s', driftDelay: '-3s', wingDuration: '0.56s', blinkDuration: '2.9s', blinkDelay: '1.8s', dx: '-46px', dy: '30px' },
  { id: 'bf-5', left: '84%', top: '46%', size: 28, rotate: 16, driftDuration: '19s', driftDelay: '-6s', wingDuration: '0.46s', blinkDuration: '3.4s', blinkDelay: '0.4s', dx: '-36px', dy: '-32px' },
  { id: 'bf-6', left: '60%', top: '72%', size: 32, rotate: -12, driftDuration: '25s', driftDelay: '-11s', wingDuration: '0.58s', blinkDuration: '2.5s', blinkDelay: '1.5s', dx: '34px', dy: '-36px' },
  { id: 'bf-7', left: '14%', top: '38%', size: 22, rotate: 28, driftDuration: '21s', driftDelay: '-9s', wingDuration: '0.44s', blinkDuration: '3.0s', blinkDelay: '2.1s', dx: '44px', dy: '20px' },
  { id: 'bf-8', left: '36%', top: '84%', size: 24, rotate: -26, driftDuration: '23s', driftDelay: '-5s', wingDuration: '0.54s', blinkDuration: '3.8s', blinkDelay: '0.9s', dx: '-30px', dy: '-28px' },
  { id: 'bf-9', left: '90%', top: '78%', size: 22, rotate: 10, driftDuration: '20s', driftDelay: '-13s', wingDuration: '0.5s', blinkDuration: '2.8s', blinkDelay: '1.4s', dx: '-28px', dy: '-34px' },
];

const SPARKLES = [
  { id: 'sp-1', left: '16%', top: '22%', delay: '0.3s', duration: '2.8s' },
  { id: 'sp-2', left: '34%', top: '44%', delay: '1.4s', duration: '3.3s' },
  { id: 'sp-3', left: '58%', top: '26%', delay: '0.8s', duration: '2.5s' },
  { id: 'sp-4', left: '78%', top: '34%', delay: '2.0s', duration: '3.1s' },
  { id: 'sp-5', left: '28%', top: '76%', delay: '1.1s', duration: '2.9s' },
  { id: 'sp-6', left: '68%', top: '58%', delay: '0.5s', duration: '3.5s' },
  { id: 'sp-7', left: '88%', top: '20%', delay: '1.7s', duration: '2.6s' },
];

export function MonochromeButterflies() {
  return (
    <div
      aria-hidden="true"
      data-testid="home-butterfly-wallpaper"
      className="absolute inset-0 pointer-events-none overflow-hidden select-none z-[15]"
    >
      {/* Shimmering monochrome stardust motes */}
      {SPARKLES.map((sp) => (
        <span
          key={sp.id}
          style={{
            left: sp.left,
            top: sp.top,
            animationDuration: sp.duration,
            animationDelay: sp.delay,
          }}
          className="butterfly-sparkle absolute w-1.5 h-1.5 rounded-full bg-neutral-900/50 dark:bg-white/85 shadow-[0_0_12px_rgba(255,255,255,0.9)]"
        />
      ))}

      {/* Animated Monochrome Butterflies */}
      {BUTTERFLIES.map((bf) => {
        const driftStyle = {
          left: bf.left,
          top: bf.top,
          width: `${bf.size}px`,
          height: `${bf.size}px`,
          '--bf-dx': bf.dx,
          '--bf-dy': bf.dy,
          '--bf-rot': `${bf.rotate}deg`,
          animationDuration: bf.driftDuration,
          animationDelay: bf.driftDelay,
        } as CSSProperties;

        return (
          <div key={bf.id} style={driftStyle} className="butterfly-drift absolute">
            <div
              style={{
                animationDuration: bf.blinkDuration,
                animationDelay: bf.blinkDelay,
              }}
              className="butterfly-shimmer w-full h-full text-neutral-900/55 dark:text-white/80"
            >
              <svg
                viewBox="0 0 64 64"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                style={{ animationDuration: bf.wingDuration }}
                className="butterfly-wing w-full h-full drop-shadow-[0_0_12px_rgba(255,255,255,0.55)]"
              >
                {/* Left upper & lower wings */}
                <path
                  d="M31 30C26 17 12 9 7 15C3 20 11 31 27 33C16 35 11 45 16 50C21 55 29 44 31 35Z"
                  fill="currentColor"
                  fillOpacity="0.28"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                {/* Right upper & lower wings */}
                <path
                  d="M33 30C38 17 52 9 57 15C61 20 53 31 37 33C48 35 53 45 48 50C43 55 35 44 33 35Z"
                  fill="currentColor"
                  fillOpacity="0.28"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                {/* Delicate wing inner accents */}
                <circle cx="17" cy="21" r="2.2" fill="currentColor" fillOpacity="0.65" />
                <circle cx="47" cy="21" r="2.2" fill="currentColor" fillOpacity="0.65" />
                {/* Thorax & antennae */}
                <line x1="32" y1="21" x2="32" y2="44" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M31.5 21C29 16 26 14 23 13" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
                <path d="M32.5 21C35 16 38 14 41 13" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
}
