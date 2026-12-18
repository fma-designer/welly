/**
 * Relevo «puffy» dos ícones (versão Puffy): um filtro SVG que enche cada traço como um tubo macio.
 * Desfoca a forma do ícone para lhe dar volume, sombreia-a com uma luz difusa vinda de cima à esquerda,
 * junta um brilho especular e uma sombra curta por baixo. As medidas estão nas unidades do ícone (24 × 24),
 * por isso o relevo acompanha o tamanho. Só é usado pela classe .theme-puffy (ver index.css).
 */
export function PuffyDefs() {
  return (
    <svg width="0" height="0" aria-hidden focusable="false" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
      <defs>
        {/* Vinil lilás: claro em cima, violeta em baixo (o mesmo degradê em todos os ícones, nas unidades do ícone). */}
        <linearGradient id="welly-puffy-paint" gradientUnits="userSpaceOnUse" x1="4" y1="1" x2="10" y2="24">
          <stop offset="0%" stopColor="#CFC6FF" />
          <stop offset="55%" stopColor="#9F8FF5" />
          <stop offset="100%" stopColor="#6C58D6" />
        </linearGradient>
        <filter id="welly-puffy" x="-30%" y="-30%" width="160%" height="170%" colorInterpolationFilters="sRGB">
          {/* Volume: a forma desfocada serve de mapa de altura. */}
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.15" result="bump" />
          <feOffset in="SourceGraphic" dx="0" dy="0" result="base" />
          <feDiffuseLighting in="bump" surfaceScale="4.5" diffuseConstant="1.15" lightingColor="#ffffff" result="shade">
            <feDistantLight azimuth="240" elevation="48" />
          </feDiffuseLighting>
          <feComposite in="base" in2="shade" operator="arithmetic" k1="0.7" k2="0.4" k3="0" k4="0" result="body" />
          <feSpecularLighting in="bump" surfaceScale="4.5" specularConstant="1" specularExponent="16" lightingColor="#ffffff" result="gloss">
            <feDistantLight azimuth="240" elevation="62" />
          </feSpecularLighting>
          <feComposite in="gloss" in2="SourceAlpha" operator="in" result="glossIn" />
          <feComposite in="body" in2="glossIn" operator="arithmetic" k1="0" k2="1" k3="0.8" k4="0" result="lit" />
          <feComposite in="lit" in2="SourceAlpha" operator="in" result="icon" />
          {/* Sombra curta e macia por baixo, como um objeto pousado. */}
          <feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="soft" />
          <feOffset in="soft" dy="1.6" result="drop" />
          <feFlood floodColor="rgb(60 49 91)" floodOpacity="0.26" />
          <feComposite in2="drop" operator="in" result="shadow" />
          <feMerge>
            <feMergeNode in="shadow" />
            <feMergeNode in="icon" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  );
}
