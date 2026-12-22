/**
 * Crisp, warm storybook SVG illustrations for the 6 Plant Life Cycle cards
 * and educational stage badges. Zero external image dependencies!
 */
export function getStageSVG(stageId) {
  switch (stageId) {
    case 'seed':
      return `
        <svg viewBox="0 0 120 110" class="card-svg" aria-hidden="true">
          <defs>
            <linearGradient id="skyS1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#c9edff"/>
              <stop offset="100%" stop-color="#fff6db"/>
            </linearGradient>
          </defs>
          <rect width="120" height="110" rx="14" fill="url(#skyS1)"/>
          <path d="M0 58 Q30 50 60 56 T120 55 L120 110 L0 110 Z" fill="#8b5a33"/>
          <path d="M0 58 Q30 50 60 56 T120 55 L120 65 Q90 60 60 65 T0 66 Z" fill="#5fb848"/>
          <ellipse cx="60" cy="80" rx="17" ry="11" fill="#5c381c" opacity="0.5"/>
          <g transform="translate(60 76) rotate(-22)">
            <path d="M0 -17 C13 -8 14 11 0 17 C-14 11 -13 -8 0 -17 Z" fill="#d48c42" stroke="#7d481b" stroke-width="2.5"/>
            <path d="M-2 -11 C3 -4 3 6 -1 12" stroke="#f5c685" stroke-width="2.5" stroke-linecap="round" fill="none"/>
          </g>
          <circle cx="38" cy="72" r="2.2" fill="#5e3a1f"/>
          <circle cx="84" cy="86" r="2.8" fill="#5e3a1f"/>
          <circle cx="90" cy="34" r="10" fill="#ffe066" opacity="0.85"/>
        </svg>`;
    case 'germination':
      return `
        <svg viewBox="0 0 120 110" class="card-svg" aria-hidden="true">
          <rect width="120" height="110" rx="14" fill="#c9edff"/>
          <path d="M0 48 Q60 40 120 48 L120 110 L0 110 Z" fill="#7c4d2b"/>
          <path d="M0 48 Q60 40 120 48 L120 56 Q60 48 0 56 Z" fill="#55b543"/>
          <!-- Underground roots emerging -->
          <path d="M60 72 C60 85 52 94 46 102" stroke="#f6e7c1" stroke-width="4" stroke-linecap="round" fill="none"/>
          <path d="M60 76 C68 86 78 90 88 94" stroke="#f6e7c1" stroke-width="3" stroke-linecap="round" fill="none"/>
          <path d="M56 84 C44 86 35 90 29 96" stroke="#f6e7c1" stroke-width="2.6" stroke-linecap="round" fill="none"/>
          <!-- Tiny hook upwards -->
          <path d="M60 66 C60 54 68 50 70 57" stroke="#b8e986" stroke-width="4.2" stroke-linecap="round" fill="none"/>
          <!-- Split seed coat -->
          <g transform="translate(60 70)">
            <path d="M-2 -11 C-12 -5 -12 9 -2 12 Z" fill="#c97e38" stroke="#754116" stroke-width="2"/>
            <path d="M3 -11 C13 -5 13 9 3 12 Z" fill="#c97e38" stroke="#754116" stroke-width="2"/>
          </g>
          <!-- Water drop hint -->
          <path d="M34 18 C34 18 42 29 42 34 A8 8 0 0 1 26 34 C26 29 34 18 34 18 Z" fill="#4cc9f0"/>
          <path d="M78 24 Q88 20 96 24" stroke="#e0f7ff" stroke-width="3" stroke-linecap="round" fill="none"/>
          <path d="M76 32 Q88 28 98 32" stroke="#e0f7ff" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        </svg>`;
    case 'sprout':
      return `
        <svg viewBox="0 0 120 110" class="card-svg" aria-hidden="true">
          <rect width="120" height="110" rx="14" fill="#bde7ff"/>
          <circle cx="96" cy="24" r="12" fill="#ffd93d"/>
          <path d="M0 70 Q60 62 120 70 L120 110 L0 110 Z" fill="#7c4d2b"/>
          <path d="M0 70 Q60 62 120 70 L120 78 Q60 70 0 78 Z" fill="#52b341"/>
          <path d="M60 76 C58 88 52 96 48 103" stroke="#f6e7c1" stroke-width="3.2" stroke-linecap="round" fill="none"/>
          <path d="M60 80 C66 89 74 93 80 99" stroke="#f6e7c1" stroke-width="2.4" stroke-linecap="round" fill="none"/>
          <path d="M60 74 Q58 55 60 44" stroke="#47b23c" stroke-width="5.5" stroke-linecap="round" fill="none"/>
          <!-- Two plump seed leaves -->
          <path d="M60 46 C44 46 36 33 44 26 C52 21 60 36 60 46 Z" fill="#82e056" stroke="#2f852b" stroke-width="2"/>
          <path d="M60 46 C76 46 84 33 76 26 C68 21 60 36 60 46 Z" fill="#82e056" stroke="#2f852b" stroke-width="2"/>
        </svg>`;
    case 'seedling':
      return `
        <svg viewBox="0 0 120 110" class="card-svg" aria-hidden="true">
          <rect width="120" height="110" rx="14" fill="#b4e4ff"/>
          <circle cx="95" cy="22" r="12" fill="#ffd93d"/>
          <path d="M0 78 Q60 72 120 78 L120 110 L0 110 Z" fill="#7c4d2b"/>
          <path d="M0 78 Q60 72 120 78 L120 85 Q60 79 0 85 Z" fill="#4eaf3d"/>
          <path d="M60 82 C60 92 50 99 42 104 M60 85 C68 94 76 98 84 103" stroke="#f6e7c1" stroke-width="2.6" stroke-linecap="round" fill="none"/>
          <path d="M60 80 Q58 56 60 31" stroke="#3aa234" stroke-width="5.5" stroke-linecap="round" fill="none"/>
          <!-- Lower leaves -->
          <path d="M59 58 C40 58 29 44 38 38 C48 34 59 48 59 58 Z" fill="#5bd04e" stroke="#267725" stroke-width="2"/>
          <path d="M61 58 C80 58 91 44 82 38 C72 34 61 48 61 58 Z" fill="#5bd04e" stroke="#267725" stroke-width="2"/>
          <!-- Upper leaves -->
          <path d="M60 39 C44 34 38 20 48 16 C56 14 60 28 60 39 Z" fill="#7be05b" stroke="#267725" stroke-width="2"/>
          <path d="M60 39 C76 34 82 20 72 16 C64 14 60 28 60 39 Z" fill="#7be05b" stroke="#267725" stroke-width="2"/>
        </svg>`;
    case 'mature':
      return `
        <svg viewBox="0 0 120 110" class="card-svg" aria-hidden="true">
          <rect width="120" height="110" rx="14" fill="#a8e0ff"/>
          <circle cx="96" cy="22" r="13" fill="#ffd93d"/>
          <path d="M0 84 Q60 78 120 84 L120 110 L0 110 Z" fill="#6f4324"/>
          <path d="M0 84 Q60 78 120 84 L120 91 Q60 85 0 91 Z" fill="#46a83a"/>
          <path d="M60 86 Q57 52 60 20" stroke="#2d8f30" stroke-width="6.5" stroke-linecap="round" fill="none"/>
          <!-- Lush layered foliage -->
          <path d="M58 68 C34 72 20 55 32 46 C46 42 58 58 58 68 Z" fill="#3fb843" stroke="#1e6821" stroke-width="2"/>
          <path d="M62 68 C86 72 100 55 88 46 C74 42 62 58 62 68 Z" fill="#3fb843" stroke="#1e6821" stroke-width="2"/>
          <path d="M58 48 C34 48 22 30 36 24 C49 22 58 38 58 48 Z" fill="#5cd14f" stroke="#1e6821" stroke-width="2"/>
          <path d="M62 48 C86 48 98 30 84 24 C71 22 62 38 62 48 Z" fill="#5cd14f" stroke="#1e6821" stroke-width="2"/>
          <path d="M60 31 C47 22 48 11 60 9 C72 11 73 22 60 31 Z" fill="#7be05b" stroke="#1e6821" stroke-width="2"/>
          <!-- Small green bud at apex -->
          <ellipse cx="60" cy="18" rx="6" ry="8" fill="#82e056" stroke="#1e6821" stroke-width="1.8"/>
        </svg>`;
    case 'flowering':
    default:
      return `
        <svg viewBox="0 0 120 110" class="card-svg" aria-hidden="true">
          <rect width="120" height="110" rx="14" fill="#a2deff"/>
          <circle cx="96" cy="20" r="12" fill="#ffe066"/>
          <path d="M0 86 Q60 80 120 86 L120 110 L0 110 Z" fill="#6f4324"/>
          <path d="M0 86 Q60 80 120 86 L120 92 Q60 86 0 92 Z" fill="#46a83a"/>
          <path d="M60 86 Q58 60 60 35" stroke="#2d8f30" stroke-width="6" stroke-linecap="round" fill="none"/>
          <path d="M58 68 C36 70 24 54 36 47 C48 44 58 58 58 68 Z" fill="#43bf44" stroke="#1e6821" stroke-width="2"/>
          <path d="M62 68 C84 70 96 54 84 47 C72 44 62 58 62 68 Z" fill="#43bf44" stroke="#1e6821" stroke-width="2"/>
          <!-- Radiant Flower Petals -->
          <g transform="translate(60 32)">
            <ellipse cx="0" cy="-16" rx="8" ry="12" fill="#ff5e97"/>
            <ellipse cx="0" cy="16" rx="8" ry="12" fill="#ff5e97"/>
            <ellipse cx="-16" cy="0" rx="12" ry="8" fill="#ff5e97"/>
            <ellipse cx="16" cy="0" rx="12" ry="8" fill="#ff5e97"/>
            <ellipse cx="-12" cy="-12" rx="8" ry="11" transform="rotate(-45 -12 -12)" fill="#ff85b3"/>
            <ellipse cx="12" cy="-12" rx="8" ry="11" transform="rotate(45 12 -12)" fill="#ff85b3"/>
            <ellipse cx="-12" cy="12" rx="8" ry="11" transform="rotate(45 -12 12)" fill="#ff85b3"/>
            <ellipse cx="12" cy="12" rx="8" ry="11" transform="rotate(-45 12 12)" fill="#ff85b3"/>
            <circle cx="0" cy="0" r="10.5" fill="#ffd43b" stroke="#d97706" stroke-width="2"/>
          </g>
          <path d="M22 20 Q28 14 34 20 Q28 24 22 20 Z" fill="#a855f7"/>
          <circle cx="28" cy="19" r="1.8" fill="#3b0764"/>
        </svg>`;
  }
}
