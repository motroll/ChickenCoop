from pathlib import Path
import math
import random

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
FIELD_SOURCE = ROOT / "assets" / "candidate_farm_2.jpg"
DIRT_SOURCE = ROOT / "assets" / "candidate_farm_1.jpg"
OUTPUT = ROOT / "art-archive" / "farm_game_bg.jpg"
W, H, SCALE = 1280, 720, 3
random.seed(20261125)


field = Image.open(FIELD_SOURCE).convert("RGB")
fw, fh = field.size
# Build the playfield from mid-distance short grass instead of the tall foreground.
# This keeps the photographic look while preventing enemies and roads from sinking into grass.
upper = field.crop((0, int(fh * 0.30), fw, int(fh * 0.69))).resize((W, 395), Image.Resampling.LANCZOS)
lower = field.crop((0, int(fh * 0.65), fw, int(fh * 0.76))).resize((W, 355), Image.Resampling.LANCZOS)
field = Image.new("RGB", (W, H))
field.paste(upper, (0, 0))
field.paste(lower, (0, 365))
# Feather the photographic join around the horizon.
join_mask = Image.new("L", (W, H), 0)
join_draw = ImageDraw.Draw(join_mask)
join_draw.rectangle((0, 350, W, H), fill=255)
join_mask = join_mask.filter(ImageFilter.GaussianBlur(18))
upper_extended = upper.resize((W, H), Image.Resampling.BICUBIC)
field = Image.composite(field, upper_extended, join_mask)
field = ImageEnhance.Color(field).enhance(0.96)
field = ImageEnhance.Contrast(field).enhance(0.98)

# Borrow genuine sunlit soil texture from the second farm photograph.
dirt_photo = Image.open(DIRT_SOURCE).convert("RGB")
dw, dh = dirt_photo.size
dirt_patch = dirt_photo.crop((int(dw * 0.31), int(dh * 0.79), int(dw * 0.61), dh))
dirt_patch = dirt_patch.resize((W, H), Image.Resampling.BICUBIC)
dirt_patch = ImageEnhance.Color(dirt_patch).enhance(0.78)
dirt_patch = ImageEnhance.Brightness(dirt_patch).enhance(1.03)

left_world = [
    (-640, -90), (-560, -95), (-480, -112), (-400, -120), (-320, -82),
    (-245, -108), (-178, -115), (-120, -72), (-70, -30), (-40, 0),
]
right_world = [
    (640, -90), (560, -95), (480, -112), (400, -120), (320, -82),
    (245, -108), (178, -115), (120, -72), (70, -30), (40, 0),
]


def screen_points(world_points):
    return [((x + 640) * SCALE, (360 - y) * SCALE) for x, y in world_points]


large = field.resize((W * SCALE, H * SCALE), Image.Resampling.LANCZOS)
outer_mask = Image.new("L", large.size, 0)
inner_mask = Image.new("L", large.size, 0)
outer_draw = ImageDraw.Draw(outer_mask)
inner_draw = ImageDraw.Draw(inner_mask)
routes = [screen_points(left_world), screen_points(right_world)]
for route in routes:
    # First mow/press a wide lane, then expose compact soil in its center.
    outer_draw.line(route, fill=145, width=66 * SCALE, joint="curve")
    inner_draw.line(route, fill=220, width=43 * SCALE, joint="curve")

outer_mask = outer_mask.filter(ImageFilter.GaussianBlur(8 * SCALE))
inner_mask = inner_mask.filter(ImageFilter.GaussianBlur(3 * SCALE))
dirt_layer = dirt_patch.resize(large.size, Image.Resampling.BICUBIC)
pressed_grass = large.filter(ImageFilter.GaussianBlur(2.2 * SCALE))
large = Image.composite(pressed_grass, large, outer_mask)
large = Image.composite(dirt_layer, large, inner_mask)
draw = ImageDraw.Draw(large, "RGBA")


def route_samples(points, spacing=27):
    result = []
    for start, end in zip(points, points[1:]):
        dx, dy = end[0] - start[0], end[1] - start[1]
        length = math.hypot(dx, dy)
        count = max(1, int(length / (spacing * SCALE)))
        for index in range(count):
            t = index / count
            result.append((start[0] + dx * t, start[1] + dy * t, math.atan2(dy, dx)))
    return result


for route in routes:
    for cx, cy, angle in route_samples(route):
        tangent = (math.cos(angle), math.sin(angle))
        normal = (-tangent[1], tangent[0])
        cx += normal[0] * random.uniform(-7, 7) * SCALE
        cy += normal[1] * random.uniform(-7, 7) * SCALE
        stone_l = random.uniform(18, 27) * SCALE
        stone_w = random.uniform(11, 18) * SCALE
        polygon = []
        for corner in range(7):
            theta = corner * math.tau / 7
            radius = random.uniform(0.82, 1.12)
            lx = math.cos(theta) * stone_l * 0.5 * radius
            ly = math.sin(theta) * stone_w * 0.5 * radius
            polygon.append((cx + lx * tangent[0] + ly * normal[0], cy + lx * tangent[1] + ly * normal[1]))
        shade = random.randint(-15, 12)
        draw.polygon([(x + 1.4 * SCALE, y + 2 * SCALE) for x, y in polygon], fill=(37, 31, 23, 58))
        draw.polygon(polygon, fill=(145 + shade, 139 + shade, 119 + shade, 202))
        draw.line(polygon[:4], fill=(213, 202, 172, 38), width=1 * SCALE)

large = large.resize((W, H), Image.Resampling.LANCZOS)
large = ImageEnhance.Sharpness(large).enhance(1.06)
large.save(OUTPUT, "JPEG", quality=94, optimize=True)
print(OUTPUT)
