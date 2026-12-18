import math
from PIL import Image, ImageDraw, ImageFilter

def draw_weasel():
    size = 128
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 绘制黄鼠狼：机敏侧身潜行
    # 尾巴：蓬松大尾巴 (从左下向上翘起)
    tail_pts = [(28, 75), (14, 60), (10, 42), (18, 28), (28, 24), (32, 38), (34, 58), (38, 75)]
    draw.polygon(tail_pts, fill=(120, 53, 15, 255))
    # 尾尖深棕黑
    draw.polygon([(10, 42), (18, 28), (28, 24), (22, 40)], fill=(69, 26, 3, 255))

    # 后腿与后爪
    draw.ellipse([26, 74, 46, 96], fill=(146, 64, 14, 255))
    draw.ellipse([28, 92, 44, 102], fill=(120, 53, 15, 255))
    # 后小爪
    draw.line([(32, 100), (30, 106)], fill=(69, 26, 3, 255), width=2)
    draw.line([(36, 100), (36, 107)], fill=(69, 26, 3, 255), width=2)
    draw.line([(40, 100), (42, 106)], fill=(69, 26, 3, 255), width=2)

    # 细长背部与身躯 (呈优雅弓形流线)
    body_pts = [
        (34, 76), (42, 60), (58, 54), (76, 52), (92, 58), (96, 68),
        (88, 82), (72, 85), (52, 84), (38, 82)
    ]
    draw.polygon(body_pts, fill=(180, 83, 9, 255))
    # 浅黄棕毛发高光
    draw.polygon([(46, 62), (60, 57), (76, 56), (86, 62), (76, 68), (56, 68)], fill=(217, 119, 6, 255))

    # 腹部与喉咙 (乳白色到浅黄)
    belly_pts = [(50, 78), (68, 79), (84, 76), (92, 70), (86, 82), (68, 85), (50, 83)]
    draw.polygon(belly_pts, fill=(254, 243, 199, 255))

    # 前腿与利爪
    draw.ellipse([78, 72, 94, 95], fill=(146, 64, 14, 255))
    draw.ellipse([82, 90, 96, 102], fill=(120, 53, 15, 255))
    draw.line([(84, 100), (82, 107)], fill=(69, 26, 3, 255), width=2)
    draw.line([(88, 100), (88, 108)], fill=(69, 26, 3, 255), width=2)
    draw.line([(92, 100), (94, 107)], fill=(69, 26, 3, 255), width=2)

    # 头部 (尖嘴猴腮，机敏狡黠)
    head_pts = [(88, 58), (104, 52), (118, 62), (112, 72), (96, 74), (88, 66)]
    draw.polygon(head_pts, fill=(180, 83, 9, 255))

    # 尖鼻子与黑色鼻头
    draw.polygon([(112, 60), (122, 64), (114, 69)], fill=(217, 119, 6, 255))
    draw.ellipse([118, 62, 124, 67], fill=(24, 24, 27, 255))

    # 白胡须
    draw.line([(114, 66), (124, 68)], fill=(255, 255, 255, 220), width=1)
    draw.line([(113, 67), (123, 72)], fill=(255, 255, 255, 220), width=1)

    # 耳朵 (圆小带粉内耳)
    draw.polygon([(92, 54), (96, 42), (104, 48)], fill=(120, 53, 15, 255))
    draw.polygon([(94, 52), (97, 45), (102, 49)], fill=(254, 205, 211, 255))

    # 凶悍狡黠黑红眼睛
    draw.ellipse([102, 56, 110, 64], fill=(239, 68, 68, 255))
    draw.ellipse([104, 57, 109, 63], fill=(0, 0, 0, 255))
    # 眼神锐利高光
    draw.ellipse([107, 58, 109, 60], fill=(255, 255, 255, 255))

    # 锋利小尖牙
    draw.polygon([(110, 70), (113, 70), (111, 74)], fill=(255, 255, 255, 255))

    return img

def draw_eagle():
    size = 144
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx, cy = 72, 72

    # 俯冲猛禽老鹰
    # 1. 扇形尾羽 (向后展开)
    draw.polygon([(cx - 16, cy + 18), (cx - 24, cy + 54), (cx, cy + 58), (cx + 24, cy + 54), (cx + 16, cy + 18)], fill=(250, 250, 250, 255))
    for tx in [-14, -6, 2, 10, 18]:
        draw.line([(cx + tx, cy + 30), (cx + tx * 1.2, cy + 54)], fill=(212, 212, 216, 255), width=2)

    # 2. 雄壮双翼 (展翅高飞，羽毛分叉)
    # 左翼
    wing_l = [
        (cx - 10, cy + 12), (cx - 36, cy + 6), (cx - 56, cy - 8), (cx - 68, cy - 28),
        (cx - 64, cy - 38), (cx - 58, cy - 30), (cx - 54, cy - 40), (cx - 48, cy - 30),
        (cx - 42, cy - 38), (cx - 36, cy - 26), (cx - 20, cy - 6), (cx - 8, cy - 12)
    ]
    draw.polygon(wing_l, fill=(69, 26, 3, 255))
    # 左翼飞羽纹理与浅金棕覆羽
    draw.polygon([(cx - 14, cy + 6), (cx - 34, cy + 2), (cx - 48, cy - 10), (cx - 38, cy - 20), (cx - 16, cy - 4)], fill=(120, 53, 15, 255))
    draw.polygon([(cx - 14, cy + 2), (cx - 28, cy - 2), (cx - 38, cy - 12), (cx - 18, cy - 6)], fill=(180, 83, 9, 255))

    # 右翼 (对称)
    wing_r = [
        (cx + 10, cy + 12), (cx + 36, cy + 6), (cx + 56, cy - 8), (cx + 68, cy - 28),
        (cx + 64, cy - 38), (cx + 58, cy - 30), (cx + 54, cy - 40), (cx + 48, cy - 30),
        (cx + 42, cy - 38), (cx + 36, cy - 26), (cx + 20, cy - 6), (cx + 8, cy - 12)
    ]
    draw.polygon(wing_r, fill=(69, 26, 3, 255))
    draw.polygon([(cx + 14, cy + 6), (cx + 34, cy + 2), (cx + 48, cy - 10), (cx + 38, cy - 20), (cx + 16, cy - 4)], fill=(120, 53, 15, 255))
    draw.polygon([(cx + 14, cy + 2), (cx + 28, cy - 2), (cx + 38, cy - 12), (cx + 18, cy - 6)], fill=(180, 83, 9, 255))

    # 3. 老鹰身躯 (深褐色强壮身躯)
    draw.ellipse([cx - 16, cy - 12, cx + 16, cy + 28], fill=(69, 26, 3, 255))
    draw.ellipse([cx - 11, cy - 6, cx + 11, cy + 22], fill=(120, 53, 15, 255))

    # 4. 伸向前方的金黄利爪 (黑钩趾，蓄势扑杀)
    for lx in [-12, 12]:
        draw.line([(cx + lx, cy + 18), (cx + lx * 1.3, cy + 34)], fill=(234, 179, 8, 255), width=3)
        draw.line([(cx + lx * 1.3, cy + 34), (cx + lx * 1.6, cy + 42)], fill=(234, 179, 8, 255), width=3)
        # 黑色倒钩指甲
        draw.line([(cx + lx * 1.6, cy + 42), (cx + lx * 1.8, cy + 46)], fill=(0, 0, 0, 255), width=2)
        draw.line([(cx + lx * 1.3, cy + 34), (cx + lx * 1.0, cy + 42)], fill=(234, 179, 8, 255), width=2)
        draw.line([(cx + lx * 1.0, cy + 42), (cx + lx * 0.9, cy + 46)], fill=(0, 0, 0, 255), width=2)

    # 5. 白头海雕纯白羽冠与头部 (向前俯视)
    draw.ellipse([cx - 14, cy - 34, cx + 14, cy - 8], fill=(250, 250, 250, 255))
    # 顶羽线条
    draw.polygon([(cx - 10, cy - 32), (cx, cy - 42), (cx + 10, cy - 32)], fill=(255, 255, 255, 255))

    # 6. 金黄弯钩巨喙 (向下凶猛弯折)
    beak_pts = [(cx - 8, cy - 24), (cx + 8, cy - 24), (cx + 4, cy - 14), (cx, cy - 8), (cx - 4, cy - 14)]
    draw.polygon(beak_pts, fill=(245, 158, 11, 255))
    draw.polygon([(cx - 3, cy - 16), (cx, cy - 8), (cx + 3, cy - 16)], fill=(217, 119, 6, 255))

    # 7. 锐利猛禽金眼 (双侧怒视)
    for ex in [-9, 9]:
        draw.ellipse([cx + ex - 3, cy - 26, cx + ex + 3, cy - 20], fill=(250, 204, 21, 255))
        draw.ellipse([cx + ex - 1, cy - 25, cx + ex + 1, cy - 21], fill=(0, 0, 0, 255))
        # 凶猛眉骨
        draw.line([(cx + ex - 4, cy - 27), (cx + ex + 4, cy - 24)], fill=(161, 98, 7, 255), width=2)

    return img

def draw_chicken():
    size = 96
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 成年母鸡：圆滚滚纯白羽毛，鲜红大鸡冠
    # 鸡爪
    draw.line([(40, 72), (36, 88)], fill=(245, 158, 11, 255), width=3)
    draw.line([(36, 88), (30, 92)], fill=(245, 158, 11, 255), width=2)
    draw.line([(36, 88), (42, 92)], fill=(245, 158, 11, 255), width=2)
    draw.line([(54, 72), (58, 88)], fill=(245, 158, 11, 255), width=3)
    draw.line([(58, 88), (52, 92)], fill=(245, 158, 11, 255), width=2)
    draw.line([(58, 88), (64, 92)], fill=(245, 158, 11, 255), width=2)

    # 肥嘟嘟身躯
    draw.ellipse([20, 36, 74, 78], fill=(255, 255, 255, 255))
    # 底部阴影羽色
    draw.ellipse([24, 52, 70, 76], fill=(241, 245, 249, 255))

    # 翘翘的小尾羽
    draw.polygon([(22, 48), (8, 38), (14, 28), (26, 42)], fill=(226, 232, 240, 255))
    draw.polygon([(26, 46), (12, 32), (18, 22), (30, 38)], fill=(255, 255, 255, 255))

    # 翅膀
    draw.ellipse([34, 46, 62, 68], fill=(241, 245, 249, 255))
    draw.line([(38, 56), (56, 56)], fill=(203, 213, 225, 255), width=2)
    draw.line([(42, 62), (54, 62)], fill=(203, 213, 225, 255), width=2)

    # 圆圆鸡头
    draw.ellipse([54, 22, 82, 50], fill=(255, 255, 255, 255))

    # 鲜红大鸡冠 (三个丰满肉冠瓣)
    draw.ellipse([58, 10, 68, 26], fill=(239, 68, 68, 255))
    draw.ellipse([66, 8, 76, 26], fill=(239, 68, 68, 255))
    draw.ellipse([74, 12, 82, 26], fill=(239, 68, 68, 255))

    # 鲜红肉垂
    draw.ellipse([70, 48, 78, 58], fill=(239, 68, 68, 255))

    # 金黄嘴喙
    draw.polygon([(78, 32), (92, 38), (78, 44)], fill=(245, 158, 11, 255))

    # 萌萌黑眼珠与高光
    draw.ellipse([68, 28, 76, 36], fill=(0, 0, 0, 255))
    draw.ellipse([71, 29, 75, 33], fill=(255, 255, 255, 255))

    return img

def draw_chick():
    size = 64
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 超萌金黄小鸡球
    # 小脚丫
    draw.line([(26, 50), (24, 60)], fill=(245, 158, 11, 255), width=2)
    draw.line([(24, 60), (20, 62)], fill=(245, 158, 11, 255), width=2)
    draw.line([(24, 60), (28, 62)], fill=(245, 158, 11, 255), width=2)
    draw.line([(38, 50), (40, 60)], fill=(245, 158, 11, 255), width=2)
    draw.line([(40, 60), (36, 62)], fill=(245, 158, 11, 255), width=2)
    draw.line([(40, 60), (44, 62)], fill=(245, 158, 11, 255), width=2)

    # 圆滚滚黄色小身躯
    draw.ellipse([14, 16, 50, 52], fill=(250, 204, 21, 255))
    draw.ellipse([18, 32, 46, 50], fill=(234, 179, 8, 255))

    # 小翅膀
    draw.ellipse([22, 28, 36, 42], fill=(253, 224, 71, 255))

    # 呆萌大眼睛
    draw.ellipse([34, 22, 44, 32], fill=(0, 0, 0, 255))
    draw.ellipse([37, 24, 42, 29], fill=(255, 255, 255, 255))
    draw.ellipse([36, 29, 39, 31], fill=(255, 255, 255, 255))

    # 小黄嘴
    draw.polygon([(44, 28), (54, 32), (44, 36)], fill=(249, 115, 22, 255))

    # 头顶呆毛
    draw.line([(28, 16), (25, 8)], fill=(250, 204, 21, 255), width=2)
    draw.line([(31, 16), (33, 7)], fill=(250, 204, 21, 255), width=2)

    return img

def draw_egg():
    size = 48
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # 3D立体的金黄新鲜鸡蛋
    draw.ellipse([8, 8, 40, 42], fill=(254, 240, 138, 255))
    draw.ellipse([12, 16, 38, 40], fill=(250, 204, 21, 255))
    # 底部阴影
    draw.ellipse([14, 26, 36, 40], fill=(234, 179, 8, 255))
    # 顶部反光高光
    draw.ellipse([16, 12, 26, 20], fill=(255, 255, 255, 230))

    return img

w_img = draw_weasel()
w_img.save("sprite_weasel.png", "PNG")

e_img = draw_eagle()
e_img.save("sprite_eagle.png", "PNG")

c_img = draw_chicken()
c_img.save("sprite_chicken.png", "PNG")

k_img = draw_chick()
k_img.save("sprite_chick.png", "PNG")

g_img = draw_egg()
g_img.save("sprite_egg.png", "PNG")

print("All sprites generated successfully!")
