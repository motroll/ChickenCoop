from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "art-archive" / "farm_real_bg.jpg"
OUTPUT = ROOT / "art-archive" / "farm_real_bg_no_cows.jpg"

image = Image.open(SOURCE).convert("RGB")
w, h = image.size
original = np.asarray(image, dtype=np.float32)

# Rebuild the occupied pasture from a clean strip of the same photograph.
clean_source = image.crop((0, 525, w, h))
clean_field = clean_source.resize((w, h - 320), Image.Resampling.LANCZOS)
clean_field = ImageEnhance.Sharpness(clean_field).enhance(1.15)
clean_field = np.asarray(clean_field, dtype=np.float32)

replacement = original.copy()
replacement[320:h] = clean_field

# Preserve the barn down to its foundation while replacing the open pasture sooner.
y_coords = np.arange(h, dtype=np.float32)[:, None]
blend_start = np.full((1, w), 330.0, dtype=np.float32)
blend_start[:, 205:610] = 378.0
blend_end = blend_start + 58.0
alpha = np.clip((y_coords - blend_start) / (blend_end - blend_start), 0.0, 1.0)
alpha = alpha * alpha * (3.0 - 2.0 * alpha)
alpha = Image.fromarray(np.uint8(alpha * 255)).filter(ImageFilter.GaussianBlur(12))
alpha = np.asarray(alpha, dtype=np.float32)[:, :, None] / 255.0

result = original * (1.0 - alpha) + replacement * alpha
Image.fromarray(np.uint8(np.clip(result, 0, 255))).save(OUTPUT, "JPEG", quality=93, optimize=True)
print(OUTPUT)
