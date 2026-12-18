"""Gera client/src/assets/puffy/*.webp e client/src/puffy-icons.css a partir dos PNG «front» 256 px
dos ícones 3D de Pablo Stanley (CC0): https://3d-icons.pablostanley.com/png/front/256/<id>.png

Uso: python3 scripts/puffy-icons.py <pasta-com-os-png>
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
OUT = os.path.join(ROOT, 'client/src/assets/puffy')

# Ícone Lucide (classe lucide-<nome>) → ícone 3D.
MAP = {
    # navegação
    'layout-dashboard': 'home', 'calendar-days': 'calendar', 'armchair': 'search', 'clipboard-check': 'shield', 'hourglass': 'clock',
    'users': 'user', 'heart-handshake': 'heart', 'megaphone': 'mail', 'user-round': 'star', 'shapes': 'bookmark', 'users-round': 'lock',
    'receipt': 'card', 'piggy-bank': 'chart', 'list-todo': 'document', 'messages-square': 'chat', 'building-2': 'settings',
    # cartões de resumo e outros
    'wallet': 'card', 'user-plus': 'user', 'trending-up': 'chart', 'trending-down': 'chart', 'calendar-check-2': 'calendar', 'euro': 'card',
    'triangle-alert': 'bolt', 'alert-triangle': 'bolt', 'lock': 'lock', 'bell': 'bell', 'bell-ring': 'bell', 'sparkles': 'bolt', 'gift': 'gift',
    'mail': 'mail', 'clock-3': 'clock', 'ticket': 'star', 'file-bar-chart-2': 'chart', 'send': 'mail', 'download': 'download', 'trash-2': 'trash',
    'cake': 'gift', 'repeat-2': 'clock', 'map-pin': 'pin', 'search': 'search', 'settings': 'settings', 'star': 'star', 'image': 'image',
}
SCOPE = ':is(nav, .goal-icon, .puffy-zone)'

os.makedirs(OUT, exist_ok=True)
for name in sorted(set(MAP.values())):
    im = Image.open(os.path.join(SRC, f'{name}.png')).convert('RGBA').crop((12, 12, 244, 244)).resize((112, 112), Image.LANCZOS)
    im.save(os.path.join(OUT, f'{name}.webp'), 'WEBP', quality=88, method=6)

lines = [
    '/* Ícones 3D «puffy» de Pablo Stanley (CC0, 3d-icons.pablostanley.com), só na versão Puffy.',
    '   Cada ícone Lucide da navegação e dos cartões de resumo dá lugar à sua imagem 3D; o desenho em linha fica escondido.',
    '   As imagens só são descarregadas quando a regra se aplica (gerado por scripts/puffy-icons.py). */',
]
by = {}
for k, v in MAP.items():
    by.setdefault(v, []).append(k)
for v, ks in sorted(by.items()):
    sel = ', '.join(f'.theme-puffy {SCOPE} svg.lucide-{k}' for k in ks)
    lines.append(f"{sel} {{ background-image: url('./assets/puffy/{v}.webp'); }}")
allsel = ', '.join(f'svg.lucide-{k}' for k in MAP)
lines.append(f".theme-puffy {SCOPE} :is({allsel}) {{\n  background-size: contain; background-repeat: no-repeat; background-position: center;\n  transform: scale(1.3); filter: drop-shadow(0 2px 3px rgb(60 49 91 / 0.18));\n}}")
lines.append(f".theme-puffy {SCOPE} :is({allsel}) > * {{ visibility: hidden; }}")
# Nos cartões de resumo o ícone é a estrela do cartão: maior, a crescer para cima a partir do canto.
lines.append(f".theme-puffy .goal-icon :is({allsel}) {{ transform: scale(1.5); transform-origin: left bottom; }}")
with open(os.path.join(ROOT, 'client/src/puffy-icons.css'), 'w') as f:
    f.write('\n'.join(lines) + '\n')
