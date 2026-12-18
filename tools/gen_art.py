import math, random
from PIL import Image, ImageDraw, ImageFilter

W, H = 1280, 720

def create_painterly_farm():
    # 画布与多层合成
    base = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    draw = ImageDraw.Draw(base)

    # 1. 天空渐变与柔和阳光
    for y in range(260):
        t = y / 260.0
        # 顶端天蓝 #3b82f6 -> 浅天蓝 #93c5fd -> 温暖晨光金 #fef08a
        if t < 0.65:
            st = t / 0.65
            r = int(59 + (147 - 59) * st)
            g = int(130 + (197 - 130) * st)
            b = int(246 + (253 - 246) * st)
        else:
            st = (t - 0.65) / 0.35
            r = int(147 + (254 - 147) * st)
            g = int(197 + (240 - 197) * st)
            b = int(253 + (138 - 253) * st)
        draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

    # 阳光光晕
    sun_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(sun_layer)
    sx, sy = 1040, 75
    for r in range(160, 20, -5):
        alpha = int(120 * (1.0 - (r - 20) / 140.0))
        sdraw.ellipse([sx - r, sy - r, sx + r, sy + r], fill=(255, 245, 180, alpha))
    sdraw.ellipse([sx - 28, sy - 28, sx + 28, sy + 28], fill=(255, 255, 230, 255))
    sun_layer = sun_layer.filter(ImageFilter.GaussianBlur(12))
    base = Image.alpha_composite(base, sun_layer)
    draw = ImageDraw.Draw(base)

    # 柔和云朵
    cloud_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    cdraw = ImageDraw.Draw(cloud_layer)
    def add_fluffy_cloud(cx, cy, scale):
        puffs = [
            (0, 0, 42 * scale), (-34 * scale, 8 * scale, 30 * scale), (36 * scale, 6 * scale, 32 * scale),
            (-15 * scale, -18 * scale, 28 * scale), (20 * scale, -15 * scale, 26 * scale),
            (-50 * scale, 12 * scale, 20 * scale), (52 * scale, 10 * scale, 22 * scale)
        ]
        # 云底轻微灰蓝投影
        for px, py, pr in puffs:
            cdraw.ellipse([cx + px - pr, cy + py - pr + 6, cx + px + pr, cy + py + pr + 6], fill=(186, 215, 238, 140))
        # 云朵主体白
        for px, py, pr in puffs:
            cdraw.ellipse([cx + px - pr, cy + py - pr, cx + px + pr, cy + py + pr], fill=(255, 255, 255, 240))

    add_fluffy_cloud(210, 85, 1.2)
    add_fluffy_cloud(550, 105, 1.0)
    add_fluffy_cloud(820, 70, 1.3)
    add_fluffy_cloud(80, 120, 0.8)
    cloud_layer = cloud_layer.filter(ImageFilter.GaussianBlur(2))
    base = Image.alpha_composite(base, cloud_layer)
    draw = ImageDraw.Draw(base)

    # 2. 远山与林木线
    # 远层雾蓝山峦
    m1 = [(0, 230)]
    for x in range(0, W + 30, 30):
        my = 185 + math.sin(x * 0.005) * 28 + math.cos(x * 0.012) * 14
        m1.append((x, my))
    m1.extend([(W, 310), (0, 310)])
    draw.polygon(m1, fill=(110, 168, 175, 255))

    # 近层翠绿连绵山峦
    m2 = [(0, 250)]
    for x in range(0, W + 30, 30):
        my = 215 + math.sin(x * 0.008 + 1.5) * 22 + math.cos(x * 0.018) * 12
        m2.append((x, my))
    m2.extend([(W, 320), (0, 320)])
    draw.polygon(m2, fill=(74, 145, 85, 255))

    # 远景小树丛
    for x in range(40, W, 45):
        ty = 220 + math.sin(x * 0.008 + 1.5) * 20
        tr = random.randint(12, 18)
        color = random.choice([(50, 115, 60, 220), (60, 130, 70, 220), (45, 100, 55, 220)])
        draw.ellipse([x - tr, ty - tr, x + tr, ty + tr], fill=color)

    # 远景红色谷仓
    bx, by = 150, 195
    draw.rectangle([bx - 32, by - 24, bx + 32, by + 12], fill=(185, 28, 28, 255))
    draw.polygon([(bx - 36, by - 24), (bx, by - 46), (bx + 36, by - 24)], fill=(245, 245, 245, 255))
    draw.polygon([(bx - 33, by - 24), (bx, by - 43), (bx + 33, by - 24)], fill=(153, 27, 27, 255))
    draw.rectangle([bx - 8, by - 8, bx + 8, by + 12], fill=(255, 255, 255, 255))
    draw.rectangle([bx + 35, by - 32, bx + 50, by + 12], fill=(203, 213, 225, 255))
    draw.ellipse([bx + 35, by - 40, bx + 50, by - 26], fill=(148, 163, 184, 255))

    # 远景大风车
    mx, my = 980, 185
    draw.polygon([(mx - 12, my + 24), (mx - 6, my - 18), (mx + 6, my - 18), (mx + 12, my + 24)], fill=(248, 250, 252, 255))
    draw.ellipse([mx - 8, my - 24, mx + 8, my - 12], fill=(180, 83, 9, 255))
    for angle in [0.25, 0.25 + math.pi/2, 0.25 + math.pi, 0.25 + math.pi*1.5]:
        dx = math.cos(angle) * 34
        dy = math.sin(angle) * 34
        draw.line([(mx, my - 16), (mx + dx, my - 16 + dy)], fill=(120, 53, 15, 255), width=3)

    # 3. 广阔草地 (大片渐变 + 柔和草地色块，非嘈杂噪点)
    for y in range(240, H):
        t = (y - 240) / (H - 240.0)
        # 从阳光草绿 #65a30d 渐变至丰饶浓绿 #3f6212
        r = int(101 + (63 - 101) * t)
        g = int(163 + (98 - 163) * t)
        b = int(13 + (18 - 13) * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

    # 柔和草地色块与阳光斑驳 (大半径模糊光斑，营造卡通质感)
    grass_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(grass_layer)
    for _ in range(90):
        gx = random.randint(20, W - 20)
        gy = random.randint(260, H - 20)
        gw = random.randint(40, 120)
        gh = int(gw * random.uniform(0.3, 0.5))
        shade = random.choice([
            (163, 230, 53, 45),   # 浅嫩绿阳光斑
            (132, 204, 22, 50),   # 暖草绿
            (34, 197, 94, 35),    # 鲜绿
            (22, 101, 52, 40),    # 浓荫绿
        ])
        gdraw.ellipse([gx - gw, gy - gh, gx + gw, gy + gh], fill=shade)
    grass_layer = grass_layer.filter(ImageFilter.GaussianBlur(16))
    base = Image.alpha_composite(base, grass_layer)
    draw = ImageDraw.Draw(base)

    # 4. 泥土道路 (左右平滑大曲线汇聚向鸡舍)
    # 使用平滑三次样条/高斯模糊柔边，让泥路具有立体压实车辙感
    road_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    rdraw = ImageDraw.Draw(road_layer)

    # 路径平滑插值函数
    def get_smooth_path(ctrl_pts, num_samples=200):
        # Catmull-Rom 插值
        samples = []
        n = len(ctrl_pts)
        for i in range(num_samples):
            u = (i / float(num_samples - 1)) * (n - 1)
            seg = int(min(n - 2, math.floor(u)))
            t = u - seg
            p0 = ctrl_pts[max(0, seg - 1)]
            p1 = ctrl_pts[seg]
            p2 = ctrl_pts[min(n - 1, seg + 1)]
            p3 = ctrl_pts[min(n - 1, seg + 2)]
            # 标准 Catmull-Rom
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2*p1[0]) + (-p0[0] + p2[0])*t + (2*p0[0] - 5*p1[0] + 4*p2[0] - p3[0])*t2 + (-p0[0] + 3*p1[0] - 3*p2[0] + p3[0])*t3)
            y = 0.5 * ((2*p1[1]) + (-p0[1] + p2[1])*t + (2*p0[1] - 5*p1[1] + 4*p2[1] - p3[1])*t2 + (-p0[1] + 3*p1[1] - 3*p2[1] + p3[1])*t3)
            samples.append((x, y))
        return samples

    left_ctrl = [(-20, 380), (120, 385), (280, 320), (410, 350), (510, 410), (610, 360)]
    right_ctrl = [(1300, 380), (1160, 385), (1000, 320), (870, 350), (770, 410), (670, 360)]

    left_samples = get_smooth_path(left_ctrl, 250)
    right_samples = get_smooth_path(right_ctrl, 250)

    # 绘制道路 (由宽至窄多层叠色)
    for samples in [left_samples, right_samples]:
        # 1) 外圈泥浆过渡
        for x, y in samples:
            rdraw.ellipse([x - 30, y - 18, x + 30, y + 18], fill=(120, 53, 15, 70))
        # 2) 湿润泥土主道
        for x, y in samples:
            rdraw.ellipse([x - 24, y - 14, x + 24, y + 14], fill=(161, 98, 7, 180))
        # 3) 压实沙砾路面
        for x, y in samples:
            rdraw.ellipse([x - 18, y - 10, x + 18, y + 10], fill=(202, 138, 4, 230))
        # 4) 中央浅色行车印
        for x, y in samples:
            rdraw.ellipse([x - 10, y - 6, x + 10, y + 6], fill=(234, 179, 8, 200))

    # 轻度模糊泥路边缘，融入草地
    road_layer = road_layer.filter(ImageFilter.GaussianBlur(3))
    base = Image.alpha_composite(base, road_layer)
    draw = ImageDraw.Draw(base)

    # 5. 中央鸡舍大庭院 (x=640, y=335)
    yard_cx, yard_cy = 640, 335
    yard_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ydraw = ImageDraw.Draw(yard_layer)

    # 沙土地外圈柔和光晕
    for r in range(180, 60, -6):
        alpha = int(140 * (1.0 - (r - 60) / 120.0))
        ydraw.ellipse([yard_cx - r * 1.35, yard_cy - r * 0.72, yard_cx + r * 1.35, yard_cy + r * 0.72], fill=(217, 119, 6, alpha))
    # 庭院中心干燥泥土
    ydraw.ellipse([yard_cx - 150, yard_cy - 78, yard_cx + 150, yard_cy + 78], fill=(202, 138, 4, 210))
    ydraw.ellipse([yard_cx - 120, yard_cy - 60, yard_cx + 120, yard_cy + 60], fill=(234, 179, 8, 230))
    yard_layer = yard_layer.filter(ImageFilter.GaussianBlur(4))
    base = Image.alpha_composite(base, yard_layer)
    draw = ImageDraw.Draw(base)

    # 散落金黄麦草簇
    for _ in range(160):
        hx = yard_cx + random.randint(-130, 130)
        hy = yard_cy + random.randint(-55, 55)
        # 椭圆范围内
        if ((hx - yard_cx)/130.0)**2 + ((hy - yard_cy)/55.0)**2 > 0.95:
            continue
        hl = random.randint(10, 20)
        ha = random.uniform(0, math.pi)
        draw.line([(hx, hy), (hx + math.cos(ha) * hl, hy + math.sin(ha) * hl)], fill=(254, 240, 138, 220), width=2)

    # 鸡舍小木屋 (精致卡通风格)
    cw, ch = 110, 80
    # 投影
    draw.ellipse([yard_cx - 62, yard_cy - 12, yard_cx + 62, yard_cy + 24], fill=(0, 0, 0, 90))
    # 木屋主体墙壁
    draw.rectangle([yard_cx - cw//2, yard_cy - 68, yard_cx + cw//2, yard_cy - 10], fill=(180, 83, 9, 255))
    # 原木纹理线
    for log_y in range(yard_cy - 60, yard_cy - 10, 12):
        draw.line([(yard_cx - cw//2, log_y), (yard_cx + cw//2, log_y)], fill=(120, 53, 15, 255), width=2)
    # 人字形红色大斜屋顶
    roof = [(yard_cx - cw//2 - 14, yard_cy - 64), (yard_cx, yard_cy - 115), (yard_cx + cw//2 + 14, yard_cy - 64)]
    draw.polygon(roof, fill=(220, 38, 38, 255))
    # 屋顶光泽与瓦楞
    draw.line([(yard_cx - cw//2 - 14, yard_cy - 64), (yard_cx, yard_cy - 115)], fill=(254, 202, 202, 255), width=3)
    draw.line([(yard_cx + cw//2 + 14, yard_cy - 64), (yard_cx, yard_cy - 115)], fill=(153, 27, 27, 255), width=3)
    # 屋顶顶端金公鸡风向标
    draw.line([(yard_cx, yard_cy - 115), (yard_cx, yard_cy - 132)], fill=(202, 138, 4, 255), width=3)
    draw.ellipse([yard_cx - 8, yard_cy - 140, yard_cx + 8, yard_cy - 130], fill=(250, 204, 21, 255))
    # 鸡舍门洞与暖黄色灯光
    draw.rectangle([yard_cx - 18, yard_cy - 45, yard_cx + 18, yard_cy - 10], fill=(69, 26, 3, 255))
    draw.ellipse([yard_cx - 12, yard_cy - 40, yard_cx + 12, yard_cy - 18], fill=(253, 224, 71, 200))
    # 小鸡爬行爬梯
    draw.line([(yard_cx - 14, yard_cy - 10), (yard_cx - 10, yard_cy + 16)], fill=(146, 64, 14, 255), width=3)
    draw.line([(yard_cx + 14, yard_cy - 10), (yard_cx + 10, yard_cy + 16)], fill=(146, 64, 14, 255), width=3)
    for ly in [yard_cy - 3, yard_cy + 4, yard_cy + 11]:
        draw.line([(yard_cx - 13, ly), (yard_cx + 13, ly)], fill=(217, 119, 6, 255), width=2)

    # 6. 原木围栏 (庭院外围保护栅栏，具有自然木质质感)
    fence_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fdraw = ImageDraw.Draw(fence_layer)
    # 横梁木轨 (左右两翼)
    fdraw.line([(340, 395), (550, 395)], fill=(120, 53, 15, 255), width=4)
    fdraw.line([(340, 404), (550, 404)], fill=(146, 64, 14, 255), width=4)
    fdraw.line([(730, 395), (940, 395)], fill=(120, 53, 15, 255), width=4)
    fdraw.line([(730, 404), (940, 404)], fill=(146, 64, 14, 255), width=4)

    # 木桩
    for px in list(range(340, 560, 35)) + list(range(730, 950, 35)):
        # 阴影
        fdraw.line([(px + 3, 375), (px + 3, 420)], fill=(0, 0, 0, 70), width=6)
        # 木柱
        fdraw.line([(px, 378), (px, 418)], fill=(180, 83, 9, 255), width=6)
        # 桩头高光
        fdraw.polygon([(px - 3, 378), (px, 371), (px + 3, 378)], fill=(217, 119, 6, 255))
    base = Image.alpha_composite(base, fence_layer)
    draw = ImageDraw.Draw(base)

    # 7. 野花与三叶草点缀
    for _ in range(220):
        fx = random.randint(20, W - 20)
        fy = random.randint(265, H - 15)
        # 避开鸡舍与主要小路中心
        if 580 < fx < 700 and 290 < fy < 390:
            continue
        color, r = random.choice([
            ((254, 240, 138), 3),  # 蒲公英黄
            ((255, 255, 255), 3),  # 雏菊白
            ((239, 68, 68), 3),    # 虞美人红
            ((168, 85, 247), 3),   # 薰衣草紫
            ((134, 239, 172), 4),  # 三叶草浅绿
        ])
        draw.ellipse([fx - r, fy - r, fx + r, fy + r], fill=color + (230,))

    # 8. 柔和环境光晕与暗角 (提升整体色彩深度与电影感)
    vignette = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    vdraw = ImageDraw.Draw(vignette)
    vdraw.rectangle([0, 0, W, H], fill=(0, 0, 0, 0))
    # 边缘微弱暗角
    for d in range(60, 0, -5):
        alpha = int(45 * (1.0 - d / 60.0))
        vdraw.rectangle([0, 0, W, d], fill=(0, 0, 0, alpha))
        vdraw.rectangle([0, H - d, W, H], fill=(0, 0, 0, alpha))
        vdraw.rectangle([0, 0, d, H], fill=(0, 0, 0, alpha))
        vdraw.rectangle([W - d, 0, W, H], fill=(0, 0, 0, alpha))
    vignette = vignette.filter(ImageFilter.GaussianBlur(10))
    base = Image.alpha_composite(base, vignette)

    return base

bg = create_painterly_farm()
bg.save("farm_bg.png", "PNG")
print("Painterly farm_bg.png created!")
