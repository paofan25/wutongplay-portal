from pathlib import Path

KAWAII_DIR = Path(r"F:\Wutong_Emergent_Worlds\GamePortalSite\public\assets\kawaii")
ROLES_DIR = KAWAII_DIR / "roles"
ROLES_DIR.mkdir(parents=True, exist_ok=True)

HERO_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="720" viewBox="0 0 1600 720">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#19163d"/>
      <stop offset="55%" stop-color="#352a70"/>
      <stop offset="100%" stop-color="#533b8e"/>
    </linearGradient>
    <radialGradient id="moonGlow" cx="78%" cy="22%" r="42%">
      <stop offset="0%" stop-color="#ffd43b" stop-opacity="0.38"/>
      <stop offset="55%" stop-color="#ff6b9d" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#19163d" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="leftFade" cx="25%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#141132" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#141132" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1600" height="720" fill="url(#sky)"/>
  <rect width="1600" height="720" fill="url(#moonGlow)"/>
  <rect width="1600" height="720" fill="url(#leftFade)"/>
  <!-- Moon & Stars -->
  <circle cx="1280" cy="150" r="76" fill="#fef08a" opacity="0.92"/>
  <circle cx="1308" cy="136" r="64" fill="#352a70" opacity="0.35"/>
  <g fill="#fff" opacity="0.75">
    <circle cx="180" cy="95" r="3"/><circle cx="420" cy="65" r="2.5"/><circle cx="670" cy="110" r="3.5"/>
    <circle cx="940" cy="80" r="2.5"/><circle cx="1090" cy="145" r="3"/><circle cx="1460" cy="90" r="3.5"/>
    <circle cx="1490" cy="240" r="2.5"/><circle cx="1150" cy="260" r="2"/>
  </g>
  <!-- Stylized Skyline -->
  <g fill="#1c1944" opacity="0.78">
    <rect x="0" y="540" width="130" height="180"/><rect x="140" y="500" width="110" height="220"/>
    <rect x="260" y="560" width="150" height="160"/><rect x="920" y="480" width="120" height="240"/>
    <rect x="1050" y="420" width="140" height="300"/><rect x="1200" y="470" width="130" height="250"/>
    <rect x="1340" y="440" width="160" height="280"/><rect x="1490" y="510" width="110" height="210"/>
  </g>
  <!-- Glowing City Windows -->
  <g fill="#fde047" opacity="0.65">
    <rect x="1075" y="450" width="18" height="22" rx="3"/><rect x="1108" y="450" width="18" height="22" rx="3"/>
    <rect x="1075" y="490" width="18" height="22" rx="3"/><rect x="1140" y="490" width="18" height="22" rx="3"/>
    <rect x="1370" y="470" width="20" height="24" rx="3"/><rect x="1405" y="470" width="20" height="24" rx="3"/>
    <rect x="1370" y="510" width="20" height="24" rx="3"/>
  </g>
  <!-- Cute Chibi Mascot Silhouette Accent on Right -->
  <g transform="translate(1240, 310)">
    <circle cx="0" cy="0" r="145" fill="#ff6b9d" opacity="0.16"/>
    <circle cx="0" cy="0" r="105" fill="#38bdf8" opacity="0.18"/>
    <!-- Cute Cat Ears -->
    <polygon points="-58,-48 -78,-105 -20,-75" fill="#f472b6"/>
    <polygon points="58,-48 78,-105 20,-75" fill="#f472b6"/>
    <polygon points="-52,-54 -67,-92 -27,-72" fill="#fbcfe8"/>
    <polygon points="52,-54 67,-92 27,-72" fill="#fbcfe8"/>
    <!-- Face -->
    <circle cx="0" cy="-10" r="68" fill="#fff1f2"/>
    <!-- Eyes -->
    <ellipse cx="-24" cy="-8" rx="10" ry="13" fill="#312e81"/>
    <ellipse cx="24" cy="-8" rx="10" ry="13" fill="#312e81"/>
    <circle cx="-27" cy="-13" r="4" fill="#fff"/>
    <circle cx="21" cy="-13" r="4" fill="#fff"/>
    <!-- Blush & Smile -->
    <ellipse cx="-38" cy="10" rx="10" ry="5" fill="#fda4af" opacity="0.8"/>
    <ellipse cx="38" cy="10" rx="10" ry="5" fill="#fda4af" opacity="0.8"/>
    <path d="M-8 14 Q0 22 8 14" stroke="#be185d" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <!-- Detective Beret -->
    <ellipse cx="0" cy="-70" rx="52" ry="16" fill="#3091e3"/>
    <circle cx="0" cy="-86" r="8" fill="#ffd43b"/>
    <!-- Magnifying Glass -->
    <circle cx="-82" cy="36" r="22" fill="#bae6fd" fill-opacity="0.55" stroke="#ffd43b" stroke-width="6"/>
    <line x1="-66" y1="52" x2="-46" y2="74" stroke="#b45309" stroke-width="8" stroke-linecap="round"/>
  </g>
</svg>'''

(KAWAII_DIR / "hero_bg.svg").write_text(HERO_SVG, encoding="utf-8")

ROLES = [
    ("role_1", "#bae6fd", "#3091e3", "#f472b6", "cat", "🔍"),
    ("role_2", "#ddd6fe", "#7c3aed", "#60a5fa", "bunny", "⭐"),
    ("role_3", "#fed7aa", "#f97316", "#ec4899", "fox", "🎭"),
    ("role_4", "#a7f3d0", "#10b981", "#a855f7", "hat", "✨"),
    ("role_5", "#cffafe", "#06b6d4", "#3b82f6", "bear", "🎧"),
    ("role_6", "#fef08a", "#eab308", "#f43f5e", "halo", "🪽"),
    ("role_7", "#f5d0fe", "#c026d3", "#14b8a6", "sheep", "🧪"),
    ("role_8", "#fecdd3", "#e11d48", "#8b5cf6", "devil", "😈"),
]

for rid, bg, accent, cheek, ear, icon in ROLES:
    ears_svg = ""
    if ear == "cat":
        ears_svg = f'<polygon points="48,70 36,24 80,48" fill="{accent}"/><polygon points="152,70 164,24 120,48" fill="{accent}"/>'
    elif ear == "bunny":
        ears_svg = f'<ellipse cx="72" cy="34" rx="14" ry="30" fill="{accent}"/><ellipse cx="128" cy="34" rx="14" ry="30" fill="{accent}"/>'
    elif ear == "fox":
        ears_svg = f'<polygon points="46,72 28,18 82,46" fill="{accent}"/><polygon points="154,72 172,18 118,46" fill="{accent}"/>'
    elif ear == "bear":
        ears_svg = f'<circle cx="52" cy="48" r="20" fill="{accent}"/><circle cx="148" cy="48" r="20" fill="{accent}"/>'
    elif ear == "halo":
        ears_svg = '<ellipse cx="100" cy="28" rx="34" ry="9" fill="none" stroke="#facc15" stroke-width="6"/>'
    elif ear == "devil":
        ears_svg = '<polygon points="56,56 44,24 76,44" fill="#be123c"/><polygon points="144,56 156,24 124,44" fill="#be123c"/>'
    elif ear == "hat":
        ears_svg = f'<rect x="64" y="20" width="72" height="32" rx="6" fill="{accent}"/><rect x="50" y="46" width="100" height="10" rx="5" fill="#1e293b"/>'
    else:
        ears_svg = f'<circle cx="48" cy="74" r="18" fill="{accent}"/><circle cx="152" cy="74" r="18" fill="{accent}"/>'

    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <rect width="200" height="200" rx="100" fill="{bg}"/>
  {ears_svg}
  <circle cx="100" cy="108" r="56" fill="#fff7f5"/>
  <path d="M44 98 Q100 44 156 98 Q144 58 100 54 Q56 58 44 98 Z" fill="{accent}" opacity="0.88"/>
  <ellipse cx="78" cy="110" rx="8" ry="11" fill="#1e1b4b"/>
  <ellipse cx="122" cy="110" rx="8" ry="11" fill="#1e1b4b"/>
  <circle cx="75" cy="106" r="3.2" fill="#fff"/>
  <circle cx="119" cy="106" r="3.2" fill="#fff"/>
  <ellipse cx="64" cy="124" rx="8" ry="4" fill="{cheek}" opacity="0.55"/>
  <ellipse cx="136" cy="124" rx="8" ry="4" fill="{cheek}" opacity="0.55"/>
  <path d="M92 128 Q100 136 108 128" stroke="#be185d" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="160" cy="160" r="22" fill="#ffffff" stroke="{accent}" stroke-width="3"/>
  <text x="160" y="167" text-anchor="middle" font-size="18">{icon}</text>
</svg>'''
    (ROLES_DIR / f"{rid}.svg").write_text(svg, encoding="utf-8")

print("Generated hero_bg.svg and 8 chibi role SVGs.")
