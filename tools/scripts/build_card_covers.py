"""Shrink public/covers/shelf/ into public/covers/small/, for covers shown at up to 96x144 (3x screens).

Run after adding or changing a shelf cover:  pip install pillow && python tools/scripts/build_card_covers.py
"""
from pathlib import Path

from PIL import Image

COVERS = Path(__file__).resolve().parents[2] / "public/covers"
(COVERS / "small").mkdir(exist_ok=True)
for src in sorted((COVERS / "shelf").glob("*.webp")):
    with Image.open(src) as im:
        im.convert("RGB").resize((288, 432), Image.Resampling.LANCZOS).save(
            COVERS / "small" / src.name, quality=80, method=6
        )
