"""Build a submission-ready Word document from docs/AI使用说明.md."""

from __future__ import annotations

import re
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor


ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs" / "AI使用说明.md"
DOCS_OUT = ROOT / "docs" / "AI使用说明.docx"
SUBMISSION_OUT = ROOT / "submission" / "电子版" / "周俊屹-AI使用说明.docx"

INK = "211D19"
INK_SOFT = "4C433B"
MUTED = "776D64"
CORAL = "C74634"
LINE = "DDD2C3"


def set_run_font(
    run,
    size: float = 10.5,
    bold: bool = False,
    color: str = INK_SOFT,
    east_asia: str = "Songti SC",
    latin: str = "Times New Roman",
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
    run.font.size = Pt(size)
    run.bold = bold
    run.font.color.rgb = RGBColor.from_string(color)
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


def set_cell_text(cell, text: str, bold=False, color=INK_SOFT, size=10):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, color=color)


def add_inline_runs(paragraph, text: str, size=10.5, color=INK_SOFT):
    text = text.replace("`", "")
    parts = re.split(r"(\*\*.*?\*\*)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            run = paragraph.add_run(part[2:-2])
            set_run_font(run, size=size, bold=True, color=INK)
        else:
            run = paragraph.add_run(part)
            set_run_font(run, size=size, bold=False, color=color)


def add_header_footer(section):
    hp = section.header.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    hp.paragraph_format.space_after = Pt(0)
    set_run_font(hp.add_run("《数智编程技术基础及应用》个人标志性成果 · AI 使用说明"), 8, False, MUTED)
    p_pr = hp._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "4")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), LINE)
    p_bdr.append(bottom)
    p_pr.append(p_bdr)

    fp = section.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.LEFT
    set_run_font(fp.add_run("周俊屹  |  衣间 · 我的衣柜  |  AI 使用说明"), 8, False, MUTED)
    tab = OxmlElement("w:ptab")
    for attribute, value in (("alignment", "right"), ("relativeTo", "margin"), ("leader", "none")):
        tab.set(qn("w:" + attribute), value)
    fp.add_run()._r.append(tab)
    set_run_font(fp.add_run("第 "), 8, False, MUTED)
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    fp._p.append(field)
    set_run_font(fp.add_run(" 页"), 8, False, MUTED)


def build():
    document = Document()
    section = document.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(2.2)
    section.right_margin = Cm(2.1)
    section.header_distance = Cm(0.75)
    section.footer_distance = Cm(0.8)

    normal = document.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), "Songti SC")
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = RGBColor.from_string(INK_SOFT)
    for style_name, size, color in (("Heading 1", 15, INK), ("Heading 2", 12, CORAL)):
        style = document.styles[style_name]
        style.font.name = "Times New Roman"
        style._element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), "Hiragino Sans GB")
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor.from_string(color)

    add_header_footer(section)

    eyebrow = document.add_paragraph()
    eyebrow.paragraph_format.space_after = Pt(4)
    set_run_font(eyebrow.add_run("《数智编程技术基础及应用》 · 个人标志性成果"), 9.5, True, CORAL, "Hiragino Sans GB")
    title = document.add_paragraph()
    title.paragraph_format.space_after = Pt(3)
    set_run_font(title.add_run("AI 使用说明"), 24, True, INK, "Hiragino Sans GB")
    subtitle = document.add_paragraph()
    subtitle.paragraph_format.space_after = Pt(12)
    set_run_font(subtitle.add_run("开发协作 AI 与运行时 DeepSeek 的范围、判断、策略和真实边界"), 11, False, MUTED)

    info = document.add_table(rows=3, cols=4)
    info.alignment = 1
    info.style = "Table Grid"
    pairs = [
        ("作品名称", "衣间 · 我的衣柜", "姓名", "周俊屹"),
        ("班级", "数字经济2502", "学号", "1025007367"),
        ("指导教师", "曹洪江", "日期", "2026 年 12 月 27 日"),
    ]
    for row, values in zip(info.rows, pairs):
        for idx in range(2):
            set_cell_text(row.cells[idx * 2], values[idx * 2], bold=True, color=MUTED, size=9.5)
            set_cell_shading(row.cells[idx * 2], "F6F0E7")
            set_cell_text(row.cells[idx * 2 + 1], values[idx * 2 + 1], bold=False, color=INK, size=9.5)
    document.add_paragraph().paragraph_format.space_after = Pt(2)

    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    paragraph_buffer: list[str] = []

    def flush_paragraph():
        if not paragraph_buffer:
            return
        text = " ".join(part.strip() for part in paragraph_buffer if part.strip())
        paragraph_buffer.clear()
        if not text:
            return
        p = document.add_paragraph()
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.line_spacing = 1.45
        add_inline_runs(p, text)

    for raw in lines:
        line = raw.rstrip()
        if line.startswith("## "):
            flush_paragraph()
            p = document.add_paragraph(style="Heading 1")
            p.paragraph_format.space_before = Pt(12)
            p.paragraph_format.space_after = Pt(5)
            p.paragraph_format.keep_with_next = True
            set_run_font(p.add_run(line[3:]), 15, True, INK, "Hiragino Sans GB")
        elif line.startswith("### "):
            flush_paragraph()
            p = document.add_paragraph(style="Heading 2")
            p.paragraph_format.space_before = Pt(8)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.keep_with_next = True
            set_run_font(p.add_run(line[4:]), 12, True, CORAL, "Hiragino Sans GB")
        elif line.startswith("- "):
            flush_paragraph()
            p = document.add_paragraph(style="List Bullet")
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.38
            add_inline_runs(p, line[2:])
        elif re.match(r"^\d+\.\s", line):
            flush_paragraph()
            p = document.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.6)
            p.paragraph_format.first_line_indent = Cm(-0.4)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.38
            add_inline_runs(p, line)
        elif not line.strip():
            flush_paragraph()
        elif line.startswith("# "):
            continue
        else:
            paragraph_buffer.append(line)
    flush_paragraph()

    document.core_properties.title = "衣间 · 我的衣柜——AI 使用说明"
    document.core_properties.subject = "《数智编程技术基础及应用》个人标志性成果"
    document.core_properties.author = "周俊屹"
    document.core_properties.keywords = "AI使用说明, DeepSeek, Electron, React, SQLite"

    DOCS_OUT.parent.mkdir(parents=True, exist_ok=True)
    SUBMISSION_OUT.parent.mkdir(parents=True, exist_ok=True)
    document.save(DOCS_OUT)
    document.save(SUBMISSION_OUT)
    print(DOCS_OUT)
    print(SUBMISSION_OUT)


if __name__ == "__main__":
    build()
