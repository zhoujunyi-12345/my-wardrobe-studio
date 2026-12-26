"""Build the course-ready Word report for 衣间 · 我的衣柜."""

import re
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "我的衣柜-作品说明文档.docx"
OFFICIAL_DOCX = ROOT / "submission" / "电子版" / "周俊屹-我的衣柜-作品说明文档.docx"
COVER_TEMPLATE = ROOT / "templates" / "统一封面模板.docx"
SHOTS = ROOT / "docs" / "screenshots"
DIAGRAMS = ROOT / "docs" / "diagrams"

INK = "211D19"
INK_SOFT = "4C433B"
MUTED = "776D64"
CORAL = "C74634"
CORAL_SOFT = "FBE7E1"
CREAM = "F6F0E7"
SAGE = "687B62"
SAGE_SOFT = "E7ECE2"
LINE = "DDD2C3"
WHITE = "FFFFFF"


def rgb(hex_value: str) -> RGBColor:
    return RGBColor.from_string(hex_value)


def set_run_font(
    run,
    size: float | None = None,
    bold: bool | None = None,
    color: str | None = None,
    east_asia: str = "Songti SC",
    latin: str = "Times New Roman",
    italic: bool | None = None,
):
    run.font.name = latin
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), latin)
    rfonts.set(qn("w:hAnsi"), latin)
    rfonts.set(qn("w:eastAsia"), east_asia)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color:
        run.font.color.rgb = rgb(color)
    lang = rpr.find(qn("w:lang"))
    if lang is None:
        lang = OxmlElement("w:lang")
        rpr.append(lang)
    lang.set(qn("w:val"), "en-US")
    lang.set(qn("w:eastAsia"), "en-US")
    lang.set(qn("w:bidi"), "ar-SA")
    return run


def set_cell_shading(cell, fill: str):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)
    shd.set(qn("w:val"), "clear")


def set_cell_margins(cell, top=100, start=110, bottom=100, end=110):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{margin}"))
        if node is None:
            node = OxmlElement(f"w:{margin}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color=LINE, size="6"):
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = f"w:{edge}"
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def prevent_row_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    tr_pr.append(cant_split)


def repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def set_repeat_table_header(row):
    repeat_header(row)


def set_table_fixed_layout(table):
    tbl_pr = table._tbl.tblPr
    layout = OxmlElement("w:tblLayout")
    layout.set(qn("w:type"), "fixed")
    tbl_pr.append(layout)


def set_table_width(table, widths_cm: list[float]):
    set_table_fixed_layout(table)
    for row in table.rows:
        for index, width in enumerate(widths_cm):
            row.cells[index].width = Cm(width)


def write_cell(cell, text: str, bold=False, color=INK, size=9, align=None):
    cell.text = ""
    paragraph = cell.paragraphs[0]
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(0)
    paragraph.paragraph_format.line_spacing = 1.18
    if align is not None:
        paragraph.alignment = align
    run = paragraph.add_run(str(text))
    set_run_font(run, size=size, bold=bold, color=color, east_asia="Songti SC")
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)


def add_table(document, headers, rows, widths_cm, font_size=9, header_fill=INK):
    table = document.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    set_repeat_table_header(table.rows[0])
    prevent_row_split(table.rows[0])
    for index, header in enumerate(headers):
        cell = table.rows[0].cells[index]
        set_cell_shading(cell, header_fill)
        write_cell(cell, header, bold=True, color=WHITE, size=font_size)
    for row_index, row_data in enumerate(rows):
        row = table.add_row()
        prevent_row_split(row)
        for col_index, value in enumerate(row_data):
            cell = row.cells[col_index]
            if row_index % 2 == 1:
                set_cell_shading(cell, "FAF5ED")
            write_cell(cell, value, color=INK_SOFT, size=font_size)
    set_table_width(table, widths_cm)
    document.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def add_callout(document, title: str, text: str, fill=CORAL_SOFT, accent=CORAL):
    table = document.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table, color=fill, size="4")
    prevent_row_split(table.rows[0])
    left, right = table.rows[0].cells
    set_cell_shading(left, accent)
    set_cell_shading(right, fill)
    write_cell(left, "", size=8)
    left.width = Cm(0.18)
    right.width = Cm(16.62)
    right.text = ""
    paragraph = right.paragraphs[0]
    paragraph.paragraph_format.space_after = Pt(0)
    paragraph.paragraph_format.line_spacing = 1.25
    set_cell_margins(right, top=140, bottom=140, start=180, end=180)
    run = paragraph.add_run(f"{title}  ")
    set_run_font(run, size=10, bold=True, color=accent, east_asia="Hiragino Sans GB")
    run = paragraph.add_run(text)
    set_run_font(run, size=9.5, color=INK_SOFT)
    document.add_paragraph().paragraph_format.space_after = Pt(0)


def add_body(document, text: str, bold_prefix: str | None = None, color=INK_SOFT, space_after=5):
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.space_after = Pt(space_after)
    paragraph.paragraph_format.line_spacing = 1.38
    if bold_prefix and text.startswith(bold_prefix):
        first = paragraph.add_run(bold_prefix)
        set_run_font(first, size=10.2, bold=True, color=INK)
        rest = paragraph.add_run(text[len(bold_prefix) :])
        set_run_font(rest, size=10.2, color=color)
    else:
        run = paragraph.add_run(text)
        set_run_font(run, size=10.2, color=color)
    return paragraph


def add_bullets(document, items: list[str], color=INK_SOFT):
    for item in items:
        paragraph = document.add_paragraph()
        paragraph.paragraph_format.left_indent = Cm(0.64)
        paragraph.paragraph_format.first_line_indent = Cm(-0.26)
        paragraph.paragraph_format.space_after = Pt(3)
        paragraph.paragraph_format.line_spacing = Pt(14)
        run = paragraph.add_run("·  " + item)
        set_run_font(run, size=9.8, color=color)


def add_numbered(document, items: list[str]):
    for index, item in enumerate(items, 1):
        paragraph = document.add_paragraph()
        paragraph.paragraph_format.left_indent = Cm(0.66)
        paragraph.paragraph_format.first_line_indent = Cm(-0.42)
        paragraph.paragraph_format.space_after = Pt(4)
        paragraph.paragraph_format.line_spacing = Pt(14.5)
        number = paragraph.add_run(f"{index:02d}  ")
        set_run_font(number, size=9.5, bold=True, color=CORAL)
        run = paragraph.add_run(item)
        set_run_font(run, size=10, color=INK_SOFT)


def add_image(document, image_path: Path, caption: str, width_cm=16.3):
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(4)
    paragraph.paragraph_format.space_after = Pt(3)
    run = paragraph.add_run()
    run.add_picture(str(image_path), width=Cm(width_cm))
    cap = document.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(9)
    run = cap.add_run(caption)
    set_run_font(run, size=8.5, italic=True, color=MUTED)


def add_section_heading(document, number: str, title: str):
    paragraph = document.add_paragraph(style="Heading 1")
    paragraph.paragraph_format.keep_with_next = True
    run = paragraph.add_run(f"{number}  {title}")
    set_run_font(run, size=16.5, bold=True, color=INK, east_asia="Hiragino Sans GB")
    return paragraph


def add_subheading(document, number: str, title: str):
    paragraph = document.add_paragraph(style="Heading 2")
    paragraph.paragraph_format.keep_with_next = True
    run = paragraph.add_run(f"{number}  {title}")
    set_run_font(run, size=11.6, bold=True, color=CORAL, east_asia="Hiragino Sans GB")
    return paragraph


def add_page_number_footer(section, label: str):
    footer = section.footer
    paragraph = footer.paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(0)
    run = paragraph.add_run(label)
    set_run_font(run, size=8, color=MUTED)
    tab = OxmlElement("w:ptab")
    for attribute, value in (("alignment", "right"), ("relativeTo", "margin"), ("leader", "none")):
        tab.set(qn("w:" + attribute), value)
    paragraph.add_run()._r.append(tab)
    page_run = paragraph.add_run("第 ")
    set_run_font(page_run, size=8, color=MUTED)
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    paragraph._p.append(field)
    page_run2 = paragraph.add_run(" 页")
    set_run_font(page_run2, size=8, color=MUTED)


def add_header(section, text: str):
    header = section.header
    paragraph = header.paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    paragraph.paragraph_format.space_after = Pt(0)
    run = paragraph.add_run(text)
    set_run_font(run, size=8, color=MUTED)
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "4")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), LINE)
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def fill_official_cover(document: Document):
    """Fill the university cover in place while preserving the supplied template."""
    values = {
        "作品名称": "衣间·我的衣柜",
        "姓名": "周俊屹",
        "班级": "数字经济2502",
        "学号": "1025007367",
    }
    for row in document.tables[0].rows:
        label = row.cells[0].text.strip()
        if label not in values:
            continue
        paragraph = row.cells[1].paragraphs[0]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        run = paragraph.add_run(values[label])
        set_run_font(
            run,
            size=14,
            bold=False,
            color="1F2937",
            east_asia="微软雅黑",
            latin="微软雅黑",
        )

    for paragraph in document.paragraphs:
        if paragraph.text.replace(" ", "").startswith("2026年") and len(paragraph.runs) >= 7:
            paragraph.runs[3].text = "12"
            paragraph.runs[5].text = "27"
            break


def restart_page_numbering(section, start: int = 1):
    sect_pr = section._sectPr
    node = sect_pr.find(qn("w:pgNumType"))
    if node is None:
        node = OxmlElement("w:pgNumType")
        cols = sect_pr.find(qn("w:cols"))
        if cols is None:
            sect_pr.append(node)
        else:
            sect_pr.insert(list(sect_pr).index(cols), node)
    node.set(qn("w:start"), str(start))


def append_ai_appendix(document: Document):
    """Append the full standalone AI usage statement as report appendix A."""
    from build_ai_doc import add_inline_runs

    document.add_page_break()
    add_section_heading(document, "附录", "AI 使用说明")
    note = document.add_paragraph()
    note.paragraph_format.space_after = Pt(5)
    note.paragraph_format.line_spacing = 1.35
    set_run_font(
        note.add_run("本附录与单独提交的第 4 项《AI 使用说明》内容一致，便于在一份作品说明文档中完整阅读。"),
        size=9.8,
        color=MUTED,
    )

    markdown = (ROOT / "docs" / "AI使用说明.md").read_text(encoding="utf-8")
    buffer: list[str] = []

    def flush_paragraph():
        if not buffer:
            return
        text = " ".join(part.strip() for part in buffer if part.strip())
        buffer.clear()
        if not text:
            return
        p = document.add_paragraph()
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.line_spacing = 1.38
        add_inline_runs(p, text)

    for raw in markdown.splitlines():
        line = raw.rstrip()
        if line.startswith("## "):
            flush_paragraph()
            p = document.add_paragraph(style="Heading 2")
            p.paragraph_format.space_before = Pt(10)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.keep_with_next = True
            run = p.add_run(line[3:])
            set_run_font(run, size=11.4, bold=True, color=CORAL, east_asia="Hiragino Sans GB")
        elif line.startswith("### "):
            flush_paragraph()
            p = document.add_paragraph()
            p.paragraph_format.space_before = Pt(6)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            run = p.add_run(line[4:])
            set_run_font(run, size=10.5, bold=True, color=INK, east_asia="Hiragino Sans GB")
        elif line.startswith("- "):
            flush_paragraph()
            p = document.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.64)
            p.paragraph_format.first_line_indent = Cm(-0.26)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = Pt(14)
            add_inline_runs(p, "·  " + line[2:])
        elif re.match(r"^\d+\.\s", line):
            flush_paragraph()
            p = document.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.66)
            p.paragraph_format.first_line_indent = Cm(-0.42)
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.line_spacing = Pt(14.5)
            add_inline_runs(p, line)
        elif not line.strip():
            flush_paragraph()
        elif line.startswith("# "):
            continue
        else:
            buffer.append(line)
    flush_paragraph()


def build():
    document = Document(COVER_TEMPLATE)
    fill_official_cover(document)

    # Keep the supplied cover page unnumbered, then start the body on a fresh page.
    section = document.add_section(WD_SECTION.NEW_PAGE)
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(1.85)
    section.bottom_margin = Cm(1.75)
    section.left_margin = Cm(2.15)
    section.right_margin = Cm(2.05)
    section.header_distance = Cm(0.7)
    section.footer_distance = Cm(0.75)
    section.header.is_linked_to_previous = False
    section.footer.is_linked_to_previous = False
    add_header(section, "《数智编程技术基础及应用》个人标志性成果说明")
    add_page_number_footer(section, "衣间 · 我的衣柜  |  AI 私人衣橱与穿搭决策桌面应用")
    restart_page_numbering(section)

    styles = document.styles
    normal = styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), "Songti SC")
    normal.font.size = Pt(10.2)
    normal.font.color.rgb = rgb(INK_SOFT)

    for style_name in ("Heading 1", "Heading 2"):
        try:
            style = styles[style_name]
        except KeyError:
            style = styles.add_style(style_name, WD_STYLE_TYPE.PARAGRAPH)
        style.base_style = normal
        style.paragraph_format.space_before = Pt(24 if style_name == "Heading 1" else 10)
        style.paragraph_format.space_after = Pt(0)
        style.paragraph_format.keep_with_next = True
        style.font.name = "Times New Roman"
        rpr = style._element.get_or_add_rPr()
        rfonts = rpr.rFonts
        if rfonts is None:
            rfonts = OxmlElement("w:rFonts")
            rpr.insert(0, rfonts)
        rfonts.set(qn("w:eastAsia"), "Hiragino Sans GB")
        style.font.color.rgb = rgb(INK if style_name == "Heading 1" else CORAL)
        style.font.bold = True

    # 1
    add_section_heading(document, "01", "问题与用户")
    add_body(
        document,
        "本作品面向每周有课、通勤、小组汇报与周末约会的大二/大三住校学生。痛点并不只是“衣服没有地方记”，而是在具体时刻无法迅速做决定：早八前不知道自己有哪些干净衣物，约会前不确定现有单品如何叠穿，换季时更说不清哪些衣服已经沉睡一年。",
        bold_prefix="目标用户与真实场景  ",
    )
    add_body(
        document,
        "过去通常依赖记忆、手机相册、购物订单或纸质便签。这些方法各自保存一部分信息，却无法把“衣橱库存、洗护状态、历史穿着、场景天气、整理决策”放在同一处。用户最后要么反复试穿，要么重复购买，要么让大量衣服长期闲置。",
        bold_prefix="现在如何凑合解决  ",
    )
    add_subheading(document, "1.1", "三个用户故事")
    add_table(
        document,
        ["用户故事", "具体时刻", "期望结果"],
        [
            (
                "早八快速决策",
                "早上 7:40，知道有很多衣服却不想再试十件",
                "输入“上课 / 多云 / 18°C”，获得可执行搭配与理由",
            ),
            (
                "洗护状态不混淆",
                "昨天穿过的衬衫是否还干净，只凭记忆容易出错",
                "穿着顺手记录；待洗和清洗中自动退出推荐，洗完恢复",
            ),
            (
                "换季理性整理",
                "衣柜塞满但总觉得没衣服穿，不知道先处理什么",
                "看到超过一年未穿清单、总花费、单次成本与建议顺序",
            ),
        ],
        [3.4, 6.2, 6.9],
        font_size=8.8,
    )
    add_callout(
        document,
        "核心判断",
        "“我的衣柜”不是聊天套壳或普通管理表。拿掉 AI，用户仍能保存清单，但“根据真实库存为今天的场景与天气做组合推理并解释”这一核心价值不再成立。",
        fill=SAGE_SOFT,
        accent=SAGE,
    )

    # 2
    add_section_heading(document, "02", "设计内容")
    add_subheading(document, "2.1", "需求说明")
    add_body(
        document,
        "需求围绕“一个具体人、一个麻烦时刻、一组真实数据、一个完整结果”展开。用户不需要另一个泛化的穿搭资讯站，而需要一个只使用自己现有衣物、同时知道衣物是否可穿的决策工具。",
    )
    add_subheading(document, "2.2", "范围界定")
    add_table(
        document,
        ["本期要做", "明确不做", "取舍理由"],
        [
            (
                "桌面安装、本地 SQLite、衣物与洗护、搭配与核心 AI、断舍离、备份恢复",
                "社交社区、电商支付、多人共享、实时多端同步",
                "小范围做完整，避免出现“敬请期待”或假按钮",
            ),
            (
                "AI 穿搭 + 断舍离整理建议",
                "拍照识别衣物、生成穿搭图片",
                "先做深一个核心 AI 能力，保证可验证与控制边界",
            ),
            (
                "本机照片压缩保存、JSON 一并备份",
                "云端对象存储与大规模媒体管理",
                "保留视觉质感，同时控制隐私与实现复杂度",
            ),
        ],
        [6.0, 4.5, 6.0],
        font_size=8.8,
    )
    add_subheading(document, "2.3", "功能结构")
    add_body(
        document,
        "应用由五个相互依赖的模块组成：我的衣柜保存唯一真实库存；洗衣待办改变衣物可用状态；穿搭搭配消费库存并回写整套穿着；断舍离复盘穿着数据；备份与设置负责数据持久化、可解释性与 AI 接口。",
    )
    add_image(
        document,
        DIAGRAMS / "function-structure.png",
        "图 1  功能结构图：五个模块共享本地库存，并形成录入到备份的数据闭环",
        width_cm=15.9,
    )
    add_table(
        document,
        ["模块", "输入", "处理", "结果保存/展示"],
        [
            ("我的衣柜", "衣物字段、照片、穿着与洗护操作", "校验、搜索、筛选、CRUD", "SQLite `clothes`；实时统计"),
            ("洗衣待办", "待洗衣物", "待洗 → 清洗中 → 干净", "更新 `is_dirty` 与 `laundry_started_at`"),
            ("穿搭搭配", "场景、天气、衣物或 AI 提案", "筛选/随机/AI + 本地校验", "`outfits`、`outfit_clothes`、穿着回写"),
            ("断舍离", "衣物价格、日期、次数", "365 天规则、成本计算、AI 建议", "候选清单与建议展示"),
            ("设置与备份", "JSON、Key、Supabase 登录", "校验、事务、RLS、加密", "本地/云端恢复与配置"),
        ],
        [2.6, 4.1, 4.6, 5.2],
        font_size=8.4,
    )

    add_subheading(document, "2.4", "界面与导航")
    add_body(
        document,
        "导航固定为“我的衣柜、穿搭搭配、洗衣待办、断舍离”，底部提供导出、导入与设置。视觉规范采用暖米白 `#F3EDE3`、墨黑 `#211D19` 侧栏、番茄红 `#C74634` 主行动与鼠尾草绿 `#687B62` 状态色；标题使用宋体系衬线字，正文与数字使用清晰无衬线体和衬线数字；布局以 8px 为间距基准，主内容最大宽度 1480px，卡片圆角 17–24px，按钮、筛选器、弹窗与空状态沿用同一套色彩和反馈语言。",
    )
    add_image(
        document,
        SHOTS / "02-outfits.png",
        "图 2  穿搭搭配页：AI 入口、场景/天气筛选与拼贴搭配卡片",
        width_cm=16.2,
    )
    add_body(
        document,
        "空状态、加载态与错误态不是事后补丁：空衣柜提供添加和示例入口；搜索无结果显示清除筛选；AI 未配置时禁用生成并引导设置；导入先预览；删除被引用衣物先提示影响；每次成功或失败均有 Toast 或表单内提示。",
        bold_prefix="状态反馈  ",
    )

    add_subheading(document, "2.5", "数据设计")
    add_body(
        document,
        "核心采用 3 张业务表，并用两张支撑表保存 AI 可解释日志和配置。衣物和搭配通过 `outfit_clothes` 建立多对多关系；删除衣物时关联自动级联，AI 日志的采纳搭配被删除时只置空，不删除历史。",
    )
    add_image(
        document,
        DIAGRAMS / "data-relations.png",
        "图 3  数据关系图：三张业务表、外键规则与两张支撑表",
        width_cm=15.9,
    )
    add_table(
        document,
        ["表", "关键字段", "关键规则"],
        [
            (
                "`clothes`",
                "id、name、category、color、price、purchase_date、wear_count、last_worn_at、is_dirty、laundry_started_at、image_data、notes",
                "`is_dirty=0` 为干净；`is_dirty=1` 且无开始时间为待洗；有开始时间为清洗中",
            ),
            (
                "`outfits`",
                "id、name、occasion、weather、ai_generated、ai_note",
                "保存场景、天气与 AI 解释，名称与场景必填",
            ),
            (
                "`outfit_clothes`",
                "outfit_id、clothes_id、sort_order",
                "复合主键；双外键 ON DELETE CASCADE",
            ),
            (
                "`ai_recommendations`",
                "id、kind、request_summary、request_json、response_json、status、error_message、accepted_outfit_id",
                "成功/失败均留痕，采纳后关联搭配",
            ),
            (
                "`settings`",
                "key、value、updated_at",
                "API Key 在主进程加密后写入，页面只拿到是否存在",
            ),
        ],
        [3.0, 7.5, 6.0],
        font_size=8.1,
    )

    add_subheading(document, "2.6", "AI 流程设计")
    add_numbered(
        document,
        [
            "用户填写场景、天气、体感温度、风格偏好与补充要求。",
            "程序先筛出 `is_dirty=0` 的干净衣物，组织精简库存 JSON；待洗与清洗中衣物不会进入模型上下文。",
            "DeepSeek 只返回 JSON：整体摘要、2–3 套提案、真实 itemIds、理由、搭配方法、天气/场景适配与缺失单品。",
            "本地程序校验 itemIds：不存在、重复、待洗或虚构条目全部剔除；没有有效组合则报错，不展示空壳结果。",
            "用户决定是否保存；只有点击“保存这套”才写入 `outfits` 与 `outfit_clothes`，并更新 AI 日志采纳关联。",
            "超时、断网、401/403、402、429、无效 JSON 都保留用户输入并给出中文提示，不崩溃、不假装成功。",
        ],
    )
    add_image(
        document,
        DIAGRAMS / "ai-flow.png",
        "图 4  AI 流程图：程序定边界，DeepSeek 做组合推理，用户决定是否保存",
        width_cm=15.9,
    )
    add_table(
        document,
        ["控制环节", "控制者", "依据"],
        [
            ("库存读取、洗护筛选、上下文截断", "程序", "事实必须来自本地数据库"),
            ("组合、理由、色彩与场景表达", "DeepSeek", "自然语言推理与造型解释"),
            ("ID 与可用状态校验", "程序", "防止模型幻觉；保证可执行"),
            ("是否采纳与保存", "用户", "AI 不自动写入业务数据"),
        ],
        [6.4, 2.8, 7.2],
        font_size=8.7,
    )
    add_image(
        document,
        SHOTS / "05-ai-stylist.png",
        "图 5  AI 私人造型顾问：先收集场景上下文，再生成受约束的结构化提案",
        width_cm=12.0,
    )
    add_callout(
        document,
        "提示词策略",
        "角色克制、只准使用 inventory 的真实 ID、先天气/场景再色彩/比例、禁止体型肤色刻板推断、只输出 JSON。穿搭 temperature 0.65，连接测试为 0；所有请求不发送 Key、路径或无关设置。",
        fill=CORAL_SOFT,
        accent=CORAL,
    )

    add_subheading(document, "2.7", "技术选型")
    add_table(
        document,
        ["技术", "用途", "选择理由与备选取舍"],
        [
            ("Electron", "可安装桌面壳、系统对话框、本地安全存储", "与 React/TS 同语言，文件与 SQLite 能力成熟；Tauri 更小但增加 Rust 门槛"),
            ("React + TypeScript", "多页面、表单、弹窗与状态", "组件化与类型安全；延续用户既定 React 路线"),
            ("SQLite + better-sqlite3", "本地主数据库", "真实事务、外键和多表关系；比 IndexedDB 更清晰、比纯 Supabase 更满足离线与本地要求"),
            ("DeepSeek API", "核心穿搭与整理建议", "中文与成本适合学生项目，兼容 OpenAI 风格接口；模型可配置"),
            ("Supabase", "可选账户与手动云备份", "保留用户既定技术栈，提供 PostgreSQL/RLS；不承担日常主读写"),
            ("Vitest + electron-builder", "测试与安装包", "模拟 AI 协议、验证领域/SQLite；生成 DMG/ZIP"),
        ],
        [3.6, 4.8, 7.9],
        font_size=8.1,
    )
    add_subheading(document, "2.8", "迭代计划与风险")
    add_table(
        document,
        ["轮次", "目标", "验收点"],
        [
            ("第一轮", "建立桌面主流程、SQLite 与四菜单闭环", "可启动、可 CRUD、可洗衣、AI 与备份路径打通"),
            ("第二轮", "质量加固与自动测试", "模拟 AI、边界校验、Supabase RLS、图标与 15 项测试"),
            ("第三轮", "成品安装与完整课程材料", "成品全新目录启动、DMG/ZIP、16 项测试、文档与截图"),
        ],
        [2.4, 6.5, 7.5],
        font_size=8.8,
    )
    add_body(
        document,
        "主要风险与控制：模型幻觉由本地 ID/状态校验控制；Key 泄露由主进程 safeStorage 与 CSP 控制；数据误操作由删除确认、导入预览与事务控制；断网只影响 AI 与云备份，不影响核心 CRUD；打包后原生模块失效通过 electron-builder 重建并以全新目录实际启动验证。",
        bold_prefix="风险与应对  ",
    )

    # 3
    add_section_heading(document, "03", "方案与功能")
    add_body(
        document,
        "最终交付不是静态原型，而是已经安装、可读写本地数据库、包含失败路径与完整说明的桌面产品。四个主入口与设置/弹窗构成从数据进入到复盘输出的纵向闭环。",
    )
    add_table(
        document,
        ["功能模块", "已实现能力", "完成证据"],
        [
            ("我的衣柜", "新增/编辑/删除、照片压缩、搜索、分类/状态筛选、单次成本、记录穿着、标记待洗", "自动化 + 桌面实测"),
            ("洗衣待办", "自动同步、待洗/清洗中/干净统计、开始清洗、洗完了恢复可穿", "自动化 + 桌面实测"),
            ("穿搭搭配", "多选保存、编辑/删除、场景/天气筛选、随机一套、整套穿着", "SQLite 自动化 + UI 实测"),
            ("AI 智搭", "干净库存上下文、2–3 套提案、理由、缺失建议、采纳保存、错误日志", "2026-12-20 真实 DeepSeek 连接并生成 2 套提案成功"),
            ("断舍离", "四项统计、365 天规则、闲置清单、清理、AI 整理建议", "自动化 + UI 实测"),
            ("备份恢复", "完整 JSON、50MB 限制、字段/关联校验、预览、事务恢复", "自动化 + 真实对话框实测"),
            ("Supabase", "Schema、RLS、RPC 上传/读取、Email 登录与云恢复预览", "代码与 SQL 完成；真实项目待本人验收"),
        ],
        [3.4, 8.8, 4.1],
        font_size=8.5,
    )
    add_image(
        document,
        SHOTS / "01-wardrobe.png",
        "图 6  暖色编辑杂志感的“我的衣柜”主界面（成品包真实截图）",
        width_cm=14.4,
    )
    add_image(
        document,
        SHOTS / "03-laundry.png",
        "图 7  洗衣待办：待洗与清洗中双栏，一键完成洗护流转",
        width_cm=12.0,
    )
    add_image(
        document,
        SHOTS / "04-declutter.png",
        "图 8  断舍离：自动统计、365 天规则与 AI 整理建议入口",
        width_cm=12.0,
    )

    # 4
    add_section_heading(document, "04", "安装与运行")
    add_body(
        document,
        "当前已在本机实际验证 macOS ARM64（Apple Silicon）DMG。GitHub Actions 运行 `50504787305` 已成功构建 Windows x64、Linux x64、macOS Intel、macOS Apple Silicon、Android APK 与 iOS 模拟器包；Windows/Linux/Android 实体设备安装走查和真实 iPhone 签名仍待后续验收。",
        bold_prefix="支持环境  ",
    )
    add_table(
        document,
        ["交付物", "位置", "说明"],
        [
            ("安装镜像", "`release/我的衣柜-1.0.0-arm64.dmg`", "约 127MB；hdiutil verify 校验有效"),
            ("分发压缩包", "`release/我的衣柜-1.0.0-arm64.zip`", "约 123MB；解压后可运行"),
            ("全平台发布页", "https://github.com/zhoujunyi-12345/my-wardrobe-studio/releases/tag/v1.0.0", "Windows/Linux/两种 Mac/Android/iOS 模拟器共 6 个独立安装包"),
            ("成品目录", "`release/mac-arm64/我的衣柜.app`", "含自定义图标与 app.asar"),
            ("Windows / Linux / Intel Mac", "GitHub Actions → `release-*`", "原生环境构建 `.exe`、`.AppImage`、`.dmg`"),
            ("Android", "GitHub Actions → `release-android`", "Capacitor SQLite + APK；可配置 release key"),
            ("iOS", "GitHub Actions → `release-ios`", "无 Apple 签名时仅模拟器包；真机需 Developer Program"),
            ("源码", "GitHub 仓库 `main` 分支", "保留真实迭代与全平台 CI 配置"),
        ],
        [3.0, 6.0, 7.3],
        font_size=8.8,
    )
    add_subheading(document, "4.1", "安装步骤")
    add_numbered(
        document,
        [
            "双击 `我的衣柜-1.0.0-arm64.dmg`。",
            "将“我的衣柜.app”拖动到 Applications（应用程序）文件夹并推出镜像。",
            "从应用程序或启动台打开。若被系统拦截，右键选择“打开”，或执行 `xattr -dr com.apple.quarantine \"/Applications/我的衣柜.app\"`。",
            "首次进入空衣柜，可点击“载入示例衣橱”，或直接添加自己的衣物。",
            "进入“设置与云备份”，填写个人 DeepSeek Key；如需云备份，先执行 `supabase/schema.sql`，再填 Supabase URL/anon key 并登录。",
            "其他平台：从 GitHub Release v1.0.0 下载对应安装包；Android 手机允许“未知来源”后安装 APK。需要重新构建时，可在 Actions 运行 `Build all platforms`。",
        ],
    )
    add_subheading(document, "4.2", "数据与已知限制")
    add_bullets(
        document,
        [
            "本地数据库位置：`app.getPath('userData')/wardrobe.sqlite`，设置页“数据与关于”会显示实际路径。",
            "关闭应用后数据仍保留；JSON 备份包含衣物、搭配、关联、图片与 AI 日志。",
            "DeepSeek 与 Supabase 依赖网络；应用核心 CRUD、洗衣、手动搭配、断舍离与本地备份离线可用。",
            "Supabase 是手动云备份，不是实时多端同步；云端表启用 RLS，只允许当前登录用户访问。",
            "移动端使用 Capacitor 原生 SQLite，应用 ID 为 `com.mywardrobe.studio`；照片来自系统相册/相机选择器。",
            "Windows/Linux/Intel Mac/Android 实体包由 GitHub 原生 Runner 生成；iOS 真机与 TestFlight 必须有 Apple Developer Program 签名，当前未提供账户。",
        ],
    )

    # 5
    add_section_heading(document, "05", "源码与视频")
    add_table(
        document,
        ["提交项", "状态/填写内容"],
        [
            ("GitHub 仓库链接", "https://github.com/zhoujunyi-12345/my-wardrobe-studio"),
            ("安装包 Release", "https://github.com/zhoujunyi-12345/my-wardrobe-studio/releases/tag/v1.0.0"),
            (
                "演示视频链接",
                "https://github.com/zhoujunyi-12345/my-wardrobe-studio/blob/main/submission/我的衣柜-演示视频.mp4",
            ),
            ("演示时长", "不超过 3 分钟，本人出镜或录屏并出声讲解"),
            ("必须展示的异常", "未配置 Key / 错误 Key / 断网，或导入无效 JSON 的明确提示"),
            ("本地 Git 迭代", "迭代1：`a452757`；迭代2：`d1e2aad`；迭代3：本报告与安装包交付提交"),
        ],
        [4.2, 12.3],
        font_size=9,
    )
    add_body(
        document,
        "演示视频开头应从安装或首次打开开始，主线覆盖：示例数据 → 添加与校验 → 穿着/待洗 → 洗衣流转 → AI 场景与失败 → 断舍离 → 备份恢复 → 架构总结。逐秒脚本见仓库 `docs/演示视频脚本.md`。",
        bold_prefix="录制要求  ",
    )

    # 6
    add_section_heading(document, "06", "工具说明")
    add_table(
        document,
        ["工具/技术", "具体用途", "选择原因"],
        [
            ("Electron 45", "桌面壳、窗口、系统文件对话框、safeStorage", "把 React 项目变成可安装桌面应用，满足课程硬门槛"),
            ("React 19 + TypeScript 7", "页面、组件、状态、类型", "生态成熟，严格类型降低数据结构风险"),
            ("electron-vite / Vite 8", "主进程、预加载与页面构建", "开发反馈快，统一构建三端代码"),
            ("better-sqlite3 / SQLite", "本地主库、外键、WAL、事务", "离线持久化、可解释的多表关系"),
            ("Capacitor 9 + SQLite", "Android/iOS 原生壳与移动本地库", "复用 React UI，同时保留 3 张业务表和系统文件能力"),
            ("DeepSeek Chat Completions", "运行时穿搭与整理建议", "中文表达与成本适合课程项目，兼容可替换接口"),
            ("Supabase PostgreSQL", "可选账户与手动云备份", "RLS 权限与 PostgreSQL 事务 RPC；不作为断网单点"),
            ("Vitest", "16 项领域、数据库与模拟 AI 测试", "无需付费 Key 也可测异常与核心规则"),
            ("electron-builder", "重建原生依赖、生成 DMG/ZIP", "交付可安装应用，不交网页源码壳"),
            ("OpenAI Codex", "开发协作、测试与文档初稿", "提高工程完整度；使用范围在第 7 节如实说明"),
        ],
        [4.0, 6.3, 6.2],
        font_size=8.3,
    )
    add_body(
        document,
        "数据与接口：DeepSeek 默认 `https://api.deepseek.com` 与 `deepseek-chat`；Supabase 只使用 anon public key 与用户登录 JWT。项目没有硬编码真实 Key，没有调用第三方社交、支付或广告接口。",
        bold_prefix="数据与接口  ",
    )

    # 7
    add_section_heading(document, "07", "AI 使用说明")
    add_callout(
        document,
        "如实披露",
        "本项目由 OpenAI Codex 协作生成工程代码、测试、界面与文档初稿；学生确认了课程对齐、桌面形态、本地优先、AI 范围、Supabase 定位与暖色视觉方向，并完成个人 Key 实测、本人配音演示和 GitHub 交付核对；不伪造真实用户反馈。",
        fill=CORAL_SOFT,
        accent=CORAL,
    )
    add_subheading(document, "7.1", "AI 做了什么")
    add_bullets(
        document,
        [
            "开发协作 AI 生成 React/Electron/SQLite 代码、测试、占位品牌图标、报告与说明文档初稿。",
            "运行时 AI（DeepSeek）只负责基于真实干净衣物清单做组合与解释，不直接写入数据库。",
            "程序负责输入组织、库存过滤、JSON 校验、可用状态校验、失败日志与最终保存；用户决定是否采纳。",
        ],
    )
    add_subheading(document, "7.2", "本人已完成的判断、修改与验收")
    add_bullets(
        document,
        [
            "本人已确认：与课程文档冲突时以文档为准；重做 UI；SQLite 主库、Supabase 可选；AI 范围先聚焦穿搭。",
            "本人已完成：真实启动并走查 macOS ARM64 安装版；填入个人 DeepSeek Key，连接测试成功并生成 2 套真实提案；录制 2 分 50 秒本人配音视频；核对姓名、学号、GitHub、Release 与视频链接。",
            "本人已理解并能解释：`clothes / outfits / outfit_clothes` 关系、Electron IPC 与 `contextBridge`、DeepSeek 上下文与本地二次校验、JSON 事务恢复、三轮以上迭代依据。",
            "保持如实边界：Supabase 真实项目、Windows/Linux/Android 实体机走查、iOS 真机签名不属于本次已验证范围。",
        ],
    )
    add_subheading(document, "7.3", "隐私与失败边界")
    add_body(
        document,
        "DeepSeek Key 由主进程通过 safeStorage 加密保存，渲染页面只得到 `hasApiKey`；请求在主进程发送。测试用假 Key 与模拟 fetch，不产生付费请求。401/403、402、429、超时、断网、非 JSON、虚构 ID 都会给出中文提示并写失败日志。",
    )

    # 8
    add_section_heading(document, "08", "迭代过程")
    add_table(
        document,
        ["轮次与提交", "改了什么", "为什么改", "效果如何"],
        [
            (
                "迭代一\n`a452757`",
                "从空目录建成 Electron+React+SQLite 主流程；四菜单、AI 穿搭、断舍离、备份设置与三态洗护",
                "课程明确排除纯网页，要求本地库、核心 AI、安装形态与完整闭环",
                "类型检查/构建通过；真实桌面完成示例、添加、穿着与洗衣",
            ),
            (
                "迭代二\n`d1e2aad`",
                "加入 15 项测试、模拟 DeepSeek 协议、强化 AI/备份校验、Supabase RLS 脚本与品牌图标",
                "只靠正常路径截图无法证明稳定、异常处理和数据关系",
                "AI 幻觉、401、断网路径可回归；云权限与品牌形态落地",
            ),
            (
                "迭代三\n交付提交",
                "全新目录启动成品包、DMG 校验、补断网测试到 16 项、修复示例文案与 CSP、完成截图与报告",
                "课程要求真正可安装、可演示、材料完整，不能停在开发模式",
                "DMG/ZIP 与成品运行正常；测试 16/16；文档可提交",
            ),
        ],
        [3.0, 5.0, 4.7, 3.8],
        font_size=8.0,
    )
    add_subheading(document, "8.1", "设计与成品差异")
    add_table(
        document,
        ["原设想", "最终实现", "调整原因"],
        [
            ("React+Supabase 网页", "Electron+React+SQLite，Supabase 可选云备份", "课程排除纯网页并要求本地数据"),
            ("是否待洗布尔值", "干净/待洗/清洗中三态", "清洗中统计与 AI 候选必须真实"),
            ("只记录价格和次数", "增加单次成本、整套穿着与断舍离建议", "形成数据驱动复盘闭环"),
            ("AI 作为附加聊天", "嵌入穿搭主流程并做 ID 校验", "防止聊天套壳，让 AI 成为核心能力"),
        ],
        [4.2, 6.2, 6.1],
        font_size=7.6,
    )

    # 9
    add_section_heading(document, "09", "完成度对照表")
    add_table(
        document,
        ["模块/要求", "状态", "说明与真实边界"],
        [
            ("我的衣柜 CRUD/搜索/筛选/照片", "已完成", "自动化 + 成品实测"),
            ("穿着次数与上次日期", "已完成", "单件/整套均可记录并回写"),
            ("洗衣待办三态与统计", "已完成", "自动同步；桌面实测通过"),
            ("手动/随机搭配与场景天气筛选", "已完成", "SQLite 自动化 + UI 实测"),
            ("DeepSeek 穿搭核心", "已完成", "真实 Key 连接并生成 2 套提案；401/断网/幻觉另有自动化验证"),
            ("断舍离统计与 365 天筛选", "已完成", "自动化 + UI 实测"),
            ("AI 整理建议", "已完成（模拟验收）", "穿搭真实生成已验收；整理建议保留模拟验收"),
            ("JSON 导出/预览/事务恢复", "已完成", "真实系统对话框实测 + 自动化"),
            ("Supabase 云备份", "已完成（待真实项目验收）", "SQL/RLS/RPC/登录代码齐全；无个人凭据"),
            ("空/加载/错误/确认/Toast", "已完成", "主要异常有明确提示"),
            ("首次示例与文档", "已完成", "12 件示例、README、设计/AI/测试/迭代/脚本"),
            ("macOS 安装包", "已完成（未公证）", "DMG 有效；成品包全新目录运行"),
            ("Windows / Linux / Intel Mac", "已完成原生构建", "GitHub Actions `50504787305` 成功；实体设备待安装走查"),
            ("Android APK", "已完成原生构建", "APK 完整性与原生库通过；当前用调试签名兜底，release key 待生成"),
            ("iOS", "模拟器包已成功；真机受阻", "无 Apple Developer 账户，不能签名安装到普通 iPhone/TestFlight"),
            ("演示视频", "已完成", "2分50秒原速连贯版，本人配音，含安装、主线流程与失败场景"),
            ("GitHub/视频链接", "已完成", "源码仓库与最终演示视频均已填写并推送"),
        ],
        [6.0, 3.6, 6.9],
        font_size=8.4,
    )

    # 10
    add_section_heading(document, "10", "复盘")
    add_subheading(document, "10.1", "能力变化")
    add_body(
        document,
        "本项目把课程中的需求分析、前端交互、数据库、异常处理、AI 应用与部署验证串成纵向闭环。最重要的提升不是“做了很多页面”，而是学会让模型受真实数据约束：程序先筛库存，模型只做适合它的推理，程序再校验结果，最后由用户决定是否保存。",
    )
    add_subheading(document, "10.2", "仍存在的问题")
    add_bullets(
        document,
        [
            "Supabase 真实项目仍需本人用凭据实测；DeepSeek 真实连接与穿搭生成已于 2026-12-20 验收。",
            "AI 建议的审美质量存在主观差异，后续应收集真实使用记录，不伪造用户反馈。",
            "全平台原生构建已成功，但 Windows/Linux/Android 实体设备安装走查尚未完成；当前机器只能本机运行验证 macOS ARM64。",
            "没有 Apple Developer Program 账户时，iOS 只能构建模拟器版本，无法安装到任意真实 iPhone 或发布 TestFlight。",
            "云备份是快照式手动上传/恢复，不是冲突合并式实时同步。",
            "没有拍照自动识衣；用户需手动录入基础字段，录入成本仍可继续降低。",
        ],
    )
    add_subheading(document, "10.3", "下一步计划")
    add_bullets(
        document,
        [
            "邀请 3 位同学使用示例或自己的衣橱，记录真实反馈后再决定是否增加衣物识别。",
            "对真实 DeepSeek 结果做小样本对比，优化提示词中的场景/温度权重，同时保留本地校验。",
            "若确有多端需求，再设计明确的同步协议和冲突策略，而不是把当前云备份误称为实时同步。",
            "在实体 Windows/Linux/Android 设备完成安装走查，并补齐 Apple 签名公证；完善无障碍与键盘全流程操作。",
        ],
    )

    append_ai_appendix(document)

    # Properties
    document.core_properties.title = "衣间 · 我的衣柜——作品说明文档"
    document.core_properties.subject = "《数智编程技术基础及应用》个人标志性成果"
    document.core_properties.author = "周俊屹"
    document.core_properties.keywords = "AI, 衣橱, Electron, React, SQLite, DeepSeek, Supabase"
    document.core_properties.comments = "包含设计、功能、安装、AI 使用、三轮迭代、完成度与复盘。"

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OFFICIAL_DOCX.parent.mkdir(parents=True, exist_ok=True)
    document.save(OUT)
    document.save(OFFICIAL_DOCX)
    print(OUT)
    print(OFFICIAL_DOCX)


if __name__ == "__main__":
    build()
