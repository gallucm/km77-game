"""Deriva relieves (normales) y la corteza desde las imágenes del proyecto.

Uso: python3 scripts/texturas.py (requiere Pillow y numpy). Escribe en public/assets/relieve/.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'public' / 'assets'
OUT = ASSETS / 'relieve'
OUT.mkdir(exist_ok=True)


def normal(image, strength, size=1024):
    grey = image.convert('L').resize((size, size), Image.LANCZOS)
    fine = np.asarray(grey.filter(ImageFilter.GaussianBlur(1)), dtype=np.float32) / 255
    wide = np.asarray(grey.filter(ImageFilter.GaussianBlur(5)), dtype=np.float32) / 255
    h = fine * 0.55 + wide * 0.9
    # Bordes envueltos: las texturas se repiten.
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype(np.uint8))


for name, strength in {
    'surfaces/pared-tablas': 7,
    'surfaces/piso-tablas': 6,
    'surfaces/madera-marcos': 5,
    'surfaces/piedra': 9,
    'surfaces/techo-chapa': 8,
    'surfaces/valla-tablones': 7,
    'ground/suelo-bosque': 8,
    'ground/suelo-camino': 9,
}.items():
    out = OUT / f'{Path(name).name}.webp'
    normal(Image.open(ASSETS / f'{name}.webp'), strength).save(out, quality=82, method=6)

bark = Image.open(ROOT / 'assets/source/trees/pino-corteza.jpeg').convert('RGB').resize((512, 512), Image.LANCZOS)
bark.save(ASSETS / 'surfaces/corteza.webp', quality=82, method=6)
normal(bark, 8, 512).save(OUT / 'corteza.webp', quality=82, method=6)
