"""Generate publication-ready diagrams used by the course report."""

from __future__ import annotations

from pathlib import Path
from typing import Iterable

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "diagrams"

CREAM = "#F6F0E7"
PAPER = "#FFFDF9"
INK = "#211D19"
INK_SOFT = "#4C433B"
MUTED = "#776D64"
CORAL = "#C74634"
CORAL_SOFT = "#FBE7E1"
SAGE = "#687B62"
SAGE_SOFT = "#E7ECE2"
BLUE = "#496D82"
BLUE_SOFT = "#E5EEF2"
LINE = "#DDD2C3"
WHITE = "#FFFFFF"

SANS = "/System/Library/Fonts/Hiragino Sans GB.ttc"
SERIF = "/System/Library/Fonts/Supplemental/Songti.ttc"
UNICODE = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"


def font(size: int, weight: str = "regular", family: str = "sans") -> ImageFont.FreeTypeFont:
    if family == "serif":
        path = SERIF if Path(SERIF).exists() else UNICODE
        index = 1 if path == SERIF else 0
    else:
        path = SANS if Path(SANS).exists() else UNICODE
        index = 2 if path == SANS and weight == "bold" else 0
    return ImageFont.truetype(path, size=size, index=index)


def text_width(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont) -> int:
    box = draw.textbbox((0, 0), text, font=fnt)
    return box[2] - box[0]


def draw_centered(
    draw: ImageDraw.ImageDraw,
    center_x: int,
    y: int,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: str,
) -> None:
    draw.text((center_x - text_width(draw, text, fnt) // 2, y), text, font=fnt, fill=fill)


def draw_wrapped(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: str,
    max_width: int,
    line_height: int,
) -> int:
    lines: list[str] = []
    current = ""
    for char in text:
        if char == "\n":
            lines.append(current)
            current = ""
            continue
        candidate = current + char
        if current and text_width(draw, candidate, fnt) > max_width:
            lines.append(current)
            current = char
        else:
            current = candidate
    if current:
        lines.append(current)
    for index, line in enumerate(lines):
        draw.text((x, y + index * line_height), line, font=fnt, fill=fill)
    return y + len(lines) * line_height


def shadowed_card(
    image: Image.Image,
    box: tuple[int, int, int, int],
    radius: int = 28,
    fill: str = PAPER,
    outline: str = LINE,
) -> ImageDraw.ImageDraw:
    draw = ImageDraw.Draw(image, "RGBA")
    x1, y1, x2, y2 = box
    draw.rounded_rectangle(
        (x1 + 6, y1 + 8, x2 + 6, y2 + 8),
        radius=radius,
        fill=(34, 29, 25, 24),
    )
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=2)
    return draw


def arrow(
    draw: ImageDraw.ImageDraw,
    start: tuple[int, int],
    end: tuple[int, int],
    color: str = MUTED,
    width: int = 5,
    head: int = 18,
) -> None:
    draw.line((start, end), fill=color, width=width)
    sx, sy = start
    ex, ey = end
    dx, dy = ex - sx, ey - sy
    length = max((dx * dx + dy * dy) ** 0.5, 1)
    ux, uy = dx / length, dy / length
    px, py = -uy, ux
    p1 = (ex - ux * head + px * head * 0.55, ey - uy * head + py * head * 0.55)
    p2 = (ex - ux * head - px * head * 0.55, ey - uy * head - py * head * 0.55)
    draw.polygon([(ex, ey), p1, p2], fill=color)


def header(image: Image.Image, eyebrow: str, title: str, subtitle: str) -> None:
    draw = ImageDraw.Draw(image)
    draw.text((78, 54), eyebrow, font=font(24, "bold"), fill=CORAL)
    draw.text((76, 89), title, font=font(66, "bold", "serif"), fill=INK)
    draw.text((80, 172), subtitle, font=font(28), fill=MUTED)
    draw.line((80, 222, image.width - 80, 222), fill=LINE, width=2)


def pill(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    text: str,
    fill: str,
    text_fill: str,
    size: int = 26,
) -> None:
    draw.rounded_rectangle(box, radius=(box[3] - box[1]) // 2, fill=fill)
    fnt = font(size, "bold")
    bbox = draw.textbbox((0, 0), text, font=fnt)
    tx = (box[0] + box[2] - (bbox[2] - bbox[0])) // 2
    ty = (box[1] + box[3] - (bbox[3] - bbox[1])) // 2 - bbox[1]
    draw.text((tx, ty), text, font=fnt, fill=text_fill)


def build_function_structure() -> Path:
    image = Image.new("RGB", (1800, 1180), CREAM)
    header(
        image,
        "02 · FUNCTION STRUCTURE",
        "功能结构与模块协作",
        "五个模块共用一份本地库存；每个模块都有输入、处理、保存与结果反馈。",
    )
    draw = ImageDraw.Draw(image)
    pill(draw, (650, 252, 1150, 320), "衣间 · 我的衣柜桌面应用", INK, WHITE, 30)

    modules = [
        ("01", "我的衣柜", ["增删改查 / 搜索筛选", "穿着次数与日期", "标记待洗"], CORAL, CORAL_SOFT),
        ("02", "穿搭搭配", ["手动组合 / 随机一套", "场景与天气筛选", "DeepSeek 智搭"], BLUE, BLUE_SOFT),
        ("03", "洗衣待办", ["待洗 / 清洗中", "洗完了恢复可穿", "自动退出 AI 候选"], SAGE, SAGE_SOFT),
        ("04", "断舍离", ["总数 / 花费 / 次数", "365 天未穿规则", "AI 整理建议"], CORAL, CORAL_SOFT),
        ("05", "设置与备份", ["JSON 导出与恢复", "DeepSeek 密钥", "可选 Supabase"], INK_SOFT, "#EFE8DD"),
    ]
    card_w, gap = 300, 40
    start_x = 80
    y1, y2 = 365, 665
    centers: list[int] = []
    for index, (num, name, lines, accent, soft) in enumerate(modules):
        x1 = start_x + index * (card_w + gap)
        x2 = x1 + card_w
        shadowed_card(image, (x1, y1, x2, y2), radius=26)
        draw = ImageDraw.Draw(image, "RGBA")
        draw.rounded_rectangle((x1, y1, x2, y1 + 76), radius=26, fill=accent)
        draw.rectangle((x1, y1 + 42, x2, y1 + 76), fill=accent)
        draw.text((x1 + 24, y1 + 17), num, font=font(24, "bold"), fill=WHITE)
        draw.text((x1 + 80, y1 + 15), name, font=font(29, "bold"), fill=WHITE)
        for li, line in enumerate(lines):
            dot_y = y1 + 112 + li * 52
            draw.ellipse((x1 + 25, dot_y + 9, x1 + 36, dot_y + 20), fill=accent)
            draw.text((x1 + 52, dot_y), line, font=font(23), fill=INK_SOFT)
        centers.append((x1 + x2) // 2)
        arrow(draw, ((x1 + x2) // 2, y2), ((x1 + x2) // 2, 760), color=LINE, width=4, head=15)
        midpoint = (x1 + x2) // 2
        draw.line((midpoint, 320, midpoint, y1), fill=LINE, width=3)

    draw.line((650, 320, 1150, 320), fill=INK, width=4)
    draw.line((centers[0], 320, centers[-1], 320), fill=INK, width=4)

    db_box = (170, 760, 1630, 875)
    draw.rounded_rectangle(db_box, radius=28, fill=INK)
    draw_centered(draw, 900, 785, "本地 SQLite 主库 · 单一事实来源", font(31, "bold"), WHITE)
    draw_centered(
        draw,
        900,
        830,
        "clothes   ·   outfits   ·   outfit_clothes   ·   ai_recommendations   ·   settings",
        font(24),
        "#E7DED2",
    )

    flow = ["录入", "洗护", "AI 决策", "穿着回写", "断舍离复盘", "备份恢复"]
    flow_x = [150, 410, 670, 930, 1190, 1450]
    for i, label in enumerate(flow):
        pill(draw, (flow_x[i], 965, flow_x[i] + 200, 1035), label, PAPER, INK, 25)
        if i < len(flow) - 1:
            arrow(draw, (flow_x[i] + 204, 1000), (flow_x[i + 1] - 8, 1000), color=CORAL, width=5, head=16)

    draw.text((80, 1100), "数据闭环：录入 → 洗护 → AI 决策 → 穿着回写 → 复盘 → 备份", font=font(24), fill=MUTED)
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / "function-structure.png"
    image.save(target, quality=96)
    return target


def schema_card(
    image: Image.Image,
    box: tuple[int, int, int, int],
    title: str,
    subtitle: str,
    fields: Iterable[str],
    accent: str,
    soft: str,
) -> ImageDraw.ImageDraw:
    shadowed_card(image, box, radius=28)
    draw = ImageDraw.Draw(image, "RGBA")
    x1, y1, x2, y2 = box
    draw.rounded_rectangle((x1, y1, x2, y1 + 90), radius=28, fill=accent)
    draw.rectangle((x1, y1 + 50, x2, y1 + 90), fill=accent)
    draw.text((x1 + 28, y1 + 16), title, font=font(30, "bold"), fill=WHITE)
    draw.text((x1 + 28, y1 + 57), subtitle, font=font(19), fill=WHITE)
    for index, field in enumerate(fields):
        fy = y1 + 112 + index * 41
        if index % 2 == 0:
            draw.rounded_rectangle((x1 + 18, fy - 5, x2 - 18, fy + 29), radius=8, fill=soft)
        draw.text((x1 + 30, fy), field, font=font(20), fill=INK_SOFT)
    return draw


def build_data_relations() -> Path:
    image = Image.new("RGB", (1800, 1120), CREAM)
    header(
        image,
        "DATA RELATIONS · SQLITE SCHEMA",
        "本地数据关系",
        "三张业务表承担核心闭环；AI 日志与设置作为支撑表，不替代本地主数据。",
    )
    draw = ImageDraw.Draw(image)

    schema_card(
        image,
        (70, 280, 620, 755),
        "CLOTHES",
        "衣物主表 · 唯一库存",
        [
            "PK  id",
            "name · category · color · price",
            "purchase_date",
            "wear_count · last_worn_at",
            "is_dirty · laundry_started_at",
            "image_data · notes",
        ],
        CORAL,
        CORAL_SOFT,
    )
    schema_card(
        image,
        (680, 280, 1120, 715),
        "OUTFIT_CLOTHES",
        "多对多关联表",
        [
            "PK/FK  outfit_id",
            "PK/FK  clothes_id",
            "sort_order",
            "",
            "复合主键避免重复关联",
            "双外键均 ON DELETE CASCADE",
        ],
        SAGE,
        SAGE_SOFT,
    )
    schema_card(
        image,
        (1180, 280, 1730, 755),
        "OUTFITS",
        "搭配表",
        [
            "PK  id",
            "name · occasion · weather",
            "ai_generated · ai_note",
            "created_at · updated_at",
            "",
            "一套搭配包含多件衣物",
        ],
        BLUE,
        BLUE_SOFT,
    )

    draw = ImageDraw.Draw(image)
    # clothes 1 ── N outfit_clothes
    draw.text((625, 478), "1", font=font(23, "bold"), fill=INK)
    draw.text((657, 478), "N", font=font(23, "bold"), fill=INK)
    arrow(draw, (622, 525), (676, 525), color=INK, width=5, head=16)
    # outfits 1 ── N outfit_clothes
    draw.text((1128, 478), "N", font=font(23, "bold"), fill=INK)
    draw.text((1168, 478), "1", font=font(23, "bold"), fill=INK)
    arrow(draw, (1176, 525), (1124, 525), color=INK, width=5, head=16)

    schema_card(
        image,
        (330, 820, 1010, 1090),
        "AI_RECOMMENDATIONS",
        "AI 可解释日志 · 成功与失败均留痕",
        [
            "PK id · kind · status · error_message",
            "request_json · response_json · created_at",
            "FK accepted_outfit_id → outfits.id（ON DELETE SET NULL）",
        ],
        INK_SOFT,
        "#EFE8DD",
    )
    schema_card(
        image,
        (1110, 820, 1730, 1090),
        "SETTINGS",
        "本地配置表",
        [
            "PK key · value · updated_at",
            "DeepSeek 地址 / 模型 / 加密 Key",
            "Supabase URL / anon public key",
        ],
        SAGE,
        SAGE_SOFT,
    )

    draw = ImageDraw.Draw(image)
    arrow(draw, (1330, 758), (920, 816), color=MUTED, width=4, head=16)
    draw.rounded_rectangle((1060, 752, 1215, 790), radius=10, fill=CREAM)
    draw.text((1078, 759), "采纳后关联", font=font(19, "bold"), fill=MUTED)
    image.save(OUT / "data-relations.png", quality=96)
    return OUT / "data-relations.png"


def flow_card(
    image: Image.Image,
    box: tuple[int, int, int, int],
    label: str,
    title: str,
    detail: str,
    accent: str,
    soft: str,
) -> None:
    shadowed_card(image, box, radius=24)
    draw = ImageDraw.Draw(image, "RGBA")
    x1, y1, x2, y2 = box
    draw.rounded_rectangle((x1, y1, x1 + 14, y2), radius=7, fill=accent)
    pill(draw, (x1 + 28, y1 + 20, x1 + 144, y1 + 57), label, accent, WHITE, 19)
    draw.text((x1 + 28, y1 + 72), title, font=font(27, "bold"), fill=INK)
    draw_wrapped(draw, x1 + 28, y1 + 114, detail, font(20), INK_SOFT, x2 - x1 - 56, 30)


def build_ai_flow() -> Path:
    image = Image.new("RGB", (1800, 1220), CREAM)
    header(
        image,
        "AI WORKFLOW · BOUNDED DECISION FLOW",
        "AI 穿搭控制流",
        "程序决定事实与边界，DeepSeek 只做组合推理，用户决定是否写入业务数据。",
    )
    draw = ImageDraw.Draw(image)

    flow_card(
        image,
        (70, 290, 380, 560),
        "INPUT",
        "用户输入",
        "场景、天气、体感温度、\n风格偏好与补充要求。",
        INK,
        "#EFE8DD",
    )
    flow_card(
        image,
        (450, 290, 780, 560),
        "PROGRAM",
        "筛选真实库存",
        "只保留 is_dirty=0 的\n干净衣物；待洗、清洗中\n不进入模型上下文。",
        SAGE,
        SAGE_SOFT,
    )
    flow_card(
        image,
        (850, 290, 1190, 560),
        "PROGRAM",
        "构造精简上下文",
        "只发送真实 id、名称、分类、\n颜色、穿着次数与必要备注。",
        SAGE,
        SAGE_SOFT,
    )
    flow_card(
        image,
        (1260, 290, 1730, 560),
        "MODEL",
        "DeepSeek Chat Completions",
        "只输出 JSON：2–3 套提案、\n真实 itemIds、理由与缺失单品。",
        CORAL,
        CORAL_SOFT,
    )

    draw = ImageDraw.Draw(image)
    arrow(draw, (384, 425), (444, 425), color=INK, width=5, head=16)
    arrow(draw, (784, 425), (844, 425), color=INK, width=5, head=16)
    arrow(draw, (1194, 425), (1254, 425), color=CORAL, width=5, head=16)

    flow_card(
        image,
        (1030, 680, 1730, 920),
        "PROGRAM",
        "本地二次校验",
        "剔除非库存、重复、虚构或不可穿 ID。\n每套至少保留 1 件真实衣物；全部无效则报错。",
        SAGE,
        SAGE_SOFT,
    )
    flow_card(
        image,
        (570, 680, 960, 920),
        "USER",
        "查看 2–3 套提案",
        "展示每套衣物、天气/场景适配、\n为什么适合与搭配方法。",
        BLUE,
        BLUE_SOFT,
    )
    flow_card(
        image,
        (115, 680, 500, 920),
        "USER",
        "采纳或放弃",
        "只有点击“保存这套”\n才写入业务表；\n放弃时不改动衣橱。",
        INK,
        "#EFE8DD",
    )
    arrow(draw, (1360, 564), (1360, 674), color=INK, width=5, head=16)
    arrow(draw, (1026, 800), (966, 800), color=INK, width=5, head=16)
    arrow(draw, (566, 800), (506, 800), color=INK, width=5, head=16)

    draw.rounded_rectangle((115, 1010, 850, 1160), radius=24, fill=CORAL_SOFT, outline=CORAL, width=2)
    draw.text((145, 1035), "失败路径", font=font(25, "bold"), fill=CORAL)
    draw_wrapped(
        draw,
        145,
        1075,
        "401/403、402、429、超时、断网、无效 JSON\n或全部虚构 ID：保留用户输入，给出中文提示，\n并把失败写入 ai_recommendations。",
        font(20),
        INK_SOFT,
        660,
        28,
    )
    draw.rounded_rectangle((930, 1010, 1685, 1160), radius=24, fill=SAGE_SOFT, outline=SAGE, width=2)
    draw.text((960, 1035), "保存结果", font=font(25, "bold"), fill=SAGE)
    draw_wrapped(
        draw,
        960,
        1075,
        "写入 outfits 与 outfit_clothes，并更新\nai_recommendations.accepted_outfit_id；\n流程在用户采纳或放弃时结束。",
        font(20),
        INK_SOFT,
        680,
        28,
    )
    image.save(OUT / "ai-flow.png", quality=96)
    return OUT / "ai-flow.png"


def main() -> None:
    paths = [build_function_structure(), build_data_relations(), build_ai_flow()]
    for path in paths:
        print(path)


if __name__ == "__main__":
    main()
