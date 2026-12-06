import io
import re
import textwrap
from typing import Annotated, Literal, Union

import pymupdf
from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor as PptxRGBColor
from pptx.enum.chart import XL_CHART_TYPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.exc import PackageNotFoundError
from pptx.util import Inches as PptxInches, Pt as PptxPt
from pydantic import BaseModel, Field, field_validator, model_validator


class DocumentStyle(BaseModel):
    font_family: Literal["Arial", "Calibri", "Georgia", "Times New Roman", "Courier New"] = "Arial"
    body_size: int = Field(default=11, ge=8, le=16)
    title_size: int = Field(default=28, ge=20, le=40)
    heading_1_size: int = Field(default=18, ge=14, le=28)
    heading_2_size: int = Field(default=14, ge=12, le=22)
    heading_3_size: int = Field(default=12, ge=10, le=18)
    text_color: str = "263238"
    heading_color: str = "17365D"
    accent_color: str = "2878A5"
    background_color: str = "FFFFFF"
    alignment: Literal["left", "center", "right", "justify"] = "left"
    line_spacing: float = Field(default=1.15, ge=1, le=2)
    paragraph_spacing: int = Field(default=7, ge=0, le=24)
    margin_top: float = Field(default=0.75, ge=0.4, le=1.5)
    margin_bottom: float = Field(default=0.75, ge=0.4, le=1.5)
    margin_left: float = Field(default=0.85, ge=0.4, le=1.5)
    margin_right: float = Field(default=0.85, ge=0.4, le=1.5)
    header: str = Field(default="", max_length=160)
    footer: str = Field(default="", max_length=160)
    page_numbers: bool = True
    table_of_contents: bool = False

    @field_validator("text_color", "heading_color", "accent_color", "background_color")
    @classmethod
    def validate_hex_color(cls, value: str) -> str:
        normalized = value.lstrip("#").upper()
        if not re.fullmatch(r"[0-9A-F]{6}", normalized):
            raise ValueError("Colors must be six-digit hexadecimal values.")
        return normalized


class ParagraphBlock(BaseModel):
    kind: Literal["paragraph"] = "paragraph"
    text: str = Field(max_length=8_000)
    bold: bool = False
    italic: bool = False
    underline: bool = False
    alignment: Literal["left", "center", "right", "justify"] | None = None


class ListBlock(BaseModel):
    kind: Literal["bullets", "numbered"]
    items: list[str] = Field(default_factory=list, max_length=40)


class TableBlock(BaseModel):
    kind: Literal["table"] = "table"
    headers: list[str] = Field(min_length=1, max_length=8)
    rows: list[list[str]] = Field(default_factory=list, max_length=40)

    @model_validator(mode="after")
    def validate_row_widths(self):
        if any(len(row) != len(self.headers) for row in self.rows):
            raise ValueError("Every table row must have the same number of cells as its header.")
        return self


class ChartSeries(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    values: list[float] = Field(min_length=1, max_length=20)


class ChartBlock(BaseModel):
    kind: Literal["chart"] = "chart"
    chart_type: Literal["column", "bar", "line", "pie"] = "column"
    title: str = Field(default="", max_length=180)
    categories: list[str] = Field(min_length=1, max_length=20)
    series: list[ChartSeries] = Field(min_length=1, max_length=5)

    @model_validator(mode="after")
    def validate_series(self):
        if any(len(item.values) != len(self.categories) for item in self.series):
            raise ValueError("Every chart series must have one value for each category.")
        if self.chart_type == "pie" and len(self.series) != 1:
            raise ValueError("Pie charts must have exactly one data series.")
        return self


DocumentBlock = Annotated[
    Union[ParagraphBlock, ListBlock, TableBlock, ChartBlock],
    Field(discriminator="kind"),
]


class DocumentSection(BaseModel):
    heading: str = Field(min_length=1, max_length=180)
    level: int = Field(default=1, ge=1, le=3)
    page_break_before: bool = False
    blocks: list[DocumentBlock] = Field(default_factory=list, max_length=40)


class GeneratedDocument(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    subtitle: str = Field(default="", max_length=300)
    document_type: str = Field(default="document", max_length=80)
    template: str = Field(default="auto", max_length=40)
    clarifying_questions: list[str] = Field(default_factory=list, max_length=5)
    sections: list[DocumentSection] = Field(default_factory=list, max_length=40)
    references: list[str] = Field(default_factory=list, max_length=30)
    style: DocumentStyle = Field(default_factory=DocumentStyle)


TEMPLATES = {
    "academic-report": {
        "name": "Academic Report",
        "guidance": "Use an abstract or executive summary, introduction, evidence-based main sections, conclusion, and references when needed.",
    },
    "research-paper": {
        "name": "Research Paper",
        "guidance": "Use a title, abstract, keywords when relevant, introduction, literature/background, methodology if applicable, findings/discussion, conclusion, and references. Do not invent research data or citations.",
    },
    "project-report": {
        "name": "Project Report",
        "guidance": "Cover objectives, scope, approach, requirements/design, implementation, results or evaluation, limitations, and next steps as appropriate.",
    },
    "business-proposal": {
        "name": "Business Proposal",
        "guidance": "Present the executive summary, business need, proposed solution, delivery plan, assumptions, risks, and a clear recommendation.",
    },
    "professional-resume": {
        "name": "Professional Resume",
        "guidance": "Use concise resume sections and include only user-provided facts. Ask for missing essential personal details; never invent credentials, employers, dates, or achievements.",
    },
    "internship-report": {
        "name": "Internship Report",
        "guidance": "Include organization and role context, objectives, work performed, skills gained, outcomes supported by supplied facts, reflection, and conclusion.",
    },
    "technical-documentation": {
        "name": "Technical Documentation",
        "guidance": "Use a clear overview, prerequisites, architecture or concepts, procedures/API details, examples, troubleshooting, and references where relevant.",
    },
    "meeting-report": {
        "name": "Meeting Report",
        "guidance": "Include meeting purpose, date/attendees only if supplied, agenda, discussion, decisions, action items with owners/dates only if supplied, and follow-up.",
    },
    "company-profile": {
        "name": "Company Profile",
        "guidance": "Organize company overview, mission, products/services, markets, differentiators, and contact information only when provided. Never invent corporate facts.",
    },
    "college-assignment": {
        "name": "College Assignment",
        "guidance": "Use a clear introduction, logically ordered topic sections, conclusion, and citations/references where appropriate. Follow the user's level and assignment prompt.",
    },
}


def _hex(value: str) -> tuple[float, float, float]:
    return tuple(int(value[index:index + 2], 16) / 255 for index in (0, 2, 4))


def _docx_color(value: str) -> RGBColor:
    return RGBColor.from_string(value)


def _set_cell_shading(cell, fill: str) -> None:
    properties = cell._tc.get_or_add_tcPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), fill)
    properties.append(shading)


def _set_cell_borders(cell, color: str = "D7DFE8") -> None:
    properties = cell._tc.get_or_add_tcPr()
    borders = properties.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        properties.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = borders.find(qn(f"w:{edge}"))
        if element is None:
            element = OxmlElement(f"w:{edge}")
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:color"), color)


def _add_word_field(paragraph, instruction: str) -> None:
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction_node = OxmlElement("w:instrText")
    instruction_node.set(qn("xml:space"), "preserve")
    instruction_node.text = instruction
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    value = OxmlElement("w:t")
    value.text = "1"
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend((begin, instruction_node, separate, value, end))


def _set_run_font(run, style: DocumentStyle, size: int, color: str, bold: bool = False) -> None:
    run.font.name = style.font_family
    run.font.size = Pt(size)
    run.font.color.rgb = _docx_color(color)
    run.bold = bold


def _chart_as_table(block: ChartBlock) -> tuple[list[str], list[list[str]]]:
    headers = ["Category", *(series.name for series in block.series)]
    rows = [
        [category, *(str(series.values[index]) for series in block.series)]
        for index, category in enumerate(block.categories)
    ]
    return headers, rows


def make_docx(document: GeneratedDocument) -> bytes:
    style = document.style
    output = Document()
    background = OxmlElement("w:background")
    background.set(qn("w:color"), style.background_color)
    output.element.insert(0, background)
    section = output.sections[0]
    section.top_margin = Inches(style.margin_top)
    section.bottom_margin = Inches(style.margin_bottom)
    section.left_margin = Inches(style.margin_left)
    section.right_margin = Inches(style.margin_right)

    normal = output.styles["Normal"]
    normal.font.name = style.font_family
    normal.font.size = Pt(style.body_size)
    normal.font.color.rgb = _docx_color(style.text_color)
    normal.paragraph_format.line_spacing = style.line_spacing
    normal.paragraph_format.space_after = Pt(style.paragraph_spacing)
    for style_name, size, color in (
        ("Heading 1", style.heading_1_size, style.heading_color),
        ("Heading 2", style.heading_2_size, style.heading_color),
        ("Heading 3", style.heading_3_size, style.accent_color),
    ):
        heading_style = output.styles[style_name]
        heading_style.font.name = style.font_family
        heading_style.font.size = Pt(size)
        heading_style.font.color.rgb = _docx_color(color)
        heading_style.font.bold = True

    header = section.header.paragraphs[0]
    if style.header:
        header.text = style.header
        header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        for run in header.runs:
            _set_run_font(run, style, 9, style.accent_color)
    footer = section.footer.paragraphs[0]
    if style.footer:
        footer.add_run(style.footer)
    if style.page_numbers:
        if style.footer:
            footer.add_run("  ·  ")
        footer.add_run("Page ")
        _add_word_field(footer, "PAGE")
    for run in footer.runs:
        _set_run_font(run, style, 9, style.accent_color)

    title = output.add_paragraph()
    title.alignment = {
        "left": WD_ALIGN_PARAGRAPH.LEFT,
        "center": WD_ALIGN_PARAGRAPH.CENTER,
        "right": WD_ALIGN_PARAGRAPH.RIGHT,
        "justify": WD_ALIGN_PARAGRAPH.JUSTIFY,
    }[style.alignment]
    title.paragraph_format.space_after = Pt(8)
    title_run = title.add_run(document.title)
    _set_run_font(title_run, style, style.title_size, style.heading_color, True)
    if document.subtitle:
        subtitle = output.add_paragraph()
        subtitle.alignment = title.alignment
        subtitle.paragraph_format.space_after = Pt(22)
        subtitle_run = subtitle.add_run(document.subtitle)
        _set_run_font(subtitle_run, style, max(style.body_size, 12), style.accent_color)

    if style.table_of_contents and document.sections:
        output.add_heading("Contents", level=1)
        for item in document.sections:
            paragraph = output.add_paragraph(style="List Bullet")
            paragraph.add_run(item.heading)

    for item in document.sections:
        if item.page_break_before:
            output.add_page_break()
        output.add_heading(item.heading, level=item.level)
        for block in item.blocks:
            if block.kind == "paragraph":
                paragraph = output.add_paragraph(block.text)
                paragraph.paragraph_format.line_spacing = style.line_spacing
                paragraph.paragraph_format.space_after = Pt(style.paragraph_spacing)
                alignment = {
                    "left": WD_ALIGN_PARAGRAPH.LEFT,
                    "center": WD_ALIGN_PARAGRAPH.CENTER,
                    "right": WD_ALIGN_PARAGRAPH.RIGHT,
                    "justify": WD_ALIGN_PARAGRAPH.JUSTIFY,
                }[block.alignment or style.alignment]
                paragraph.alignment = alignment
                for run in paragraph.runs:
                    run.bold = block.bold
                    run.italic = block.italic
                    run.underline = block.underline
            elif block.kind in {"bullets", "numbered"}:
                list_style = "List Bullet" if block.kind == "bullets" else "List Number"
                for text in block.items:
                    output.add_paragraph(text, style=list_style)
            else:
                if block.kind == "chart" and block.title:
                    output.add_heading(block.title, level=3)
                headers, rows = (
                    (block.headers, block.rows)
                    if block.kind == "table"
                    else _chart_as_table(block)
                )
                table = output.add_table(rows=1, cols=len(headers))
                table.alignment = WD_TABLE_ALIGNMENT.CENTER
                table.style = "Table Grid"
                for index, text in enumerate(headers):
                    cell = table.rows[0].cells[index]
                    cell.text = text
                    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                    _set_cell_shading(cell, style.heading_color)
                    _set_cell_borders(cell)
                    for run in cell.paragraphs[0].runs:
                        _set_run_font(run, style, style.body_size, "FFFFFF", True)
                for row in rows:
                    cells = table.add_row().cells
                    for index, cell in enumerate(cells):
                        cell.text = row[index] if index < len(row) else ""
                        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                        _set_cell_borders(cell)
                        for run in cell.paragraphs[0].runs:
                            _set_run_font(run, style, style.body_size, style.text_color)
    if document.references:
        output.add_heading("References", level=1)
        for reference in document.references:
            output.add_paragraph(reference, style="List Number")
    buffer = io.BytesIO()
    output.save(buffer)
    return buffer.getvalue()


def _wrap_pdf_text(text: str, font, font_size: float, max_width: float) -> list[str]:
    words = text.split()
    if not words:
        return [""]
    lines = []
    current = words[0]
    for word in words[1:]:
        candidate = f"{current} {word}"
        if font.text_length(candidate, fontsize=font_size) <= max_width:
            current = candidate
        else:
            lines.append(current)
            current = word
    lines.append(current)
    return lines


def make_pdf(document: GeneratedDocument) -> bytes:
    style = document.style
    page_width, page_height = 595, 842
    left = style.margin_left * 72
    right = page_width - style.margin_right * 72
    top = style.margin_top * 72
    bottom = page_height - style.margin_bottom * 72 - 30
    body_font = pymupdf.Font("helv")
    bold_font = pymupdf.Font("hebo")
    pdf = pymupdf.open()
    page = pdf.new_page(width=page_width, height=page_height)
    y = top

    def new_page():
        nonlocal page, y
        page = pdf.new_page(width=page_width, height=page_height)
        page.draw_rect(page.rect, color=None, fill=_hex(style.background_color), overlay=False)
        if style.header:
            page.insert_text((left, max(18, top - 22)), style.header[:160], fontsize=8, color=_hex(style.accent_color))
        y = top

    page.draw_rect(page.rect, color=None, fill=_hex(style.background_color), overlay=False)
    if style.header:
        page.insert_text((left, max(18, top - 22)), style.header[:160], fontsize=8, color=_hex(style.accent_color))

    def ensure(height: float):
        nonlocal y
        if y + height > bottom:
            new_page()

    def write_lines(text: str, size: float, color: str, bold: bool = False, indent: float = 0, after: float = 0, italic: bool = False, underline: bool = False, alignment: str | None = None):
        nonlocal y
        font_name = "hebi" if bold and italic else "heit" if italic else "hebo" if bold else "helv"
        font = pymupdf.Font(font_name)
        width = right - left - indent
        line_height = size * style.line_spacing
        lines = _wrap_pdf_text(text, font, size, width)
        for line in lines:
            ensure(line_height + 2)
            align = alignment or style.alignment
            line_width = font.text_length(line, fontsize=size)
            x = left + indent
            if align == "center":
                x += max(0, (width - line_width) / 2)
            elif align == "right":
                x += max(0, width - line_width)
            page.insert_text(
                pymupdf.Point(x, y + size),
                line,
                fontsize=size,
                fontname=font_name,
                color=_hex(color),
            )
            if underline:
                page.draw_line(
                    pymupdf.Point(x, y + size + 1),
                    pymupdf.Point(x + font.text_length(line, fontsize=size), y + size + 1),
                    color=_hex(color),
                    width=0.5,
                )
            y += line_height
        y += after

    title_lines = _wrap_pdf_text(document.title, bold_font, style.title_size, right - left)
    title_start = y
    for line in title_lines:
        title_width = bold_font.text_length(line, fontsize=style.title_size)
        title_align = style.alignment
        title_x = left
        if title_align == "center":
            title_x += max(0, ((right - left) - title_width) / 2)
        elif title_align == "right":
            title_x += max(0, (right - left) - title_width)
        page.insert_text(
            pymupdf.Point(title_x, y + style.title_size),
            line,
            fontsize=style.title_size,
            fontname="hebo",
            color=_hex(style.heading_color),
        )
        y += style.title_size * 1.15
    y = max(y, title_start + style.title_size) + 10
    if document.subtitle:
        write_lines(document.subtitle, max(style.body_size, 12), style.accent_color, after=16)
    if style.table_of_contents:
        write_lines("Contents", style.heading_1_size, style.heading_color, True, after=7)
        for item in document.sections:
            write_lines(f"•  {item.heading}", style.body_size, style.text_color, indent=8, after=2)
        y += 10

    for item in document.sections:
        if item.page_break_before and y > top:
            new_page()
        heading_size = {
            1: style.heading_1_size,
            2: style.heading_2_size,
            3: style.heading_3_size,
        }[item.level]
        ensure(heading_size * 2 + 8)
        page.draw_rect(
            pymupdf.Rect(left - 4, y, right, y + heading_size * 1.7),
            color=None,
            fill=tuple(value * 0.94 + 0.06 for value in _hex(style.background_color)),
        )
        write_lines(item.heading, heading_size, style.heading_color, True, after=6)
        for block in item.blocks:
            if block.kind == "paragraph":
                write_lines(
                    block.text,
                    style.body_size,
                    style.text_color,
                    bold=block.bold,
                    after=style.paragraph_spacing,
                    italic=block.italic,
                    underline=block.underline,
                    alignment=block.alignment,
                )
            elif block.kind in {"bullets", "numbered"}:
                for index, text in enumerate(block.items, start=1):
                    bullet = f"{index}." if block.kind == "numbered" else "•"
                    write_lines(f"{bullet}  {text}", style.body_size, style.text_color, indent=10, after=3)
            else:
                if block.kind == "chart" and block.title:
                    write_lines(block.title, style.body_size + 1, style.heading_color, True, after=4)
                headers, rows = (
                    (block.headers, block.rows)
                    if block.kind == "table"
                    else _chart_as_table(block)
                )
                columns = len(headers)
                widths = (right - left) / columns
                for row_index, row in enumerate([headers, *rows]):
                    values = list(row[:columns]) + [""] * max(0, columns - len(row))
                    cell_lines = [
                        _wrap_pdf_text(value, bold_font if row_index == 0 else body_font, style.body_size, widths - 10)
                        for value in values
                    ]
                    row_height = max(24, max(len(lines) for lines in cell_lines) * (style.body_size * 1.2) + 10)
                    ensure(row_height)
                    for index, lines in enumerate(cell_lines):
                        x0 = left + index * widths
                        rect = pymupdf.Rect(x0, y, x0 + widths, y + row_height)
                        page.draw_rect(
                            rect,
                            color=_hex("D7DFE8"),
                            fill=_hex(style.heading_color if row_index == 0 else "FFFFFF"),
                            width=0.5,
                        )
                        for line_index, line in enumerate(lines):
                            page.insert_text(
                                pymupdf.Point(x0 + 5, y + 6 + style.body_size + line_index * style.body_size * 1.2),
                                line,
                                fontsize=style.body_size,
                                fontname="hebo" if row_index == 0 else "helv",
                                color=_hex("FFFFFF" if row_index == 0 else style.text_color),
                            )
                    y += row_height
                y += 8
    if document.references:
        write_lines("References", style.heading_1_size, style.heading_color, True, after=6)
        for index, reference in enumerate(document.references, start=1):
            write_lines(f"{index}. {reference}", style.body_size, style.text_color, indent=8, after=3)

    page_count = len(pdf)
    for index, current in enumerate(pdf, start=1):
        if style.footer or style.page_numbers:
            footer_text = style.footer
            if style.page_numbers:
                footer_text = f"{footer_text}  ·  " if footer_text else ""
                footer_text += f"Page {index} of {page_count}"
            current.insert_text(
                (left, page_height - 18),
                footer_text[:180],
                fontsize=8,
                color=_hex(style.accent_color),
            )
    output = pdf.tobytes()
    pdf.close()
    return output


def _pptx_color(value: str) -> PptxRGBColor:
    return PptxRGBColor.from_string(value)


def make_pptx(document: GeneratedDocument) -> bytes:
    style = document.style
    presentation = Presentation()
    presentation.slide_width = PptxInches(13.333)
    presentation.slide_height = PptxInches(7.5)
    blank_layout = presentation.slide_layouts[6]

    def add_text(slide, text: str, x, y, width, height, size: int, color: str, bold=False, align=PP_ALIGN.LEFT, italic=False, underline=False):
        shape = slide.shapes.add_textbox(x, y, width, height)
        frame = shape.text_frame
        frame.clear()
        frame.word_wrap = True
        frame.vertical_anchor = MSO_ANCHOR.TOP
        paragraph = frame.paragraphs[0]
        paragraph.text = text
        paragraph.alignment = align
        paragraph.font.name = style.font_family
        paragraph.font.size = PptxPt(size)
        paragraph.font.bold = bold
        paragraph.font.italic = italic
        paragraph.font.underline = underline
        paragraph.font.color.rgb = _pptx_color(color)
        return shape

    def add_footer(slide, slide_number: int):
        text = style.footer or document.title
        if style.page_numbers:
            text = f"{text}  ·  {slide_number}" if text else str(slide_number)
        add_text(
            slide,
            text[:160],
            PptxInches(0.55),
            PptxInches(7.12),
            PptxInches(12.1),
            PptxInches(0.2),
            9,
            style.accent_color,
        )

    title_slide = presentation.slides.add_slide(blank_layout)
    title_slide.background.fill.solid()
    title_slide.background.fill.fore_color.rgb = _pptx_color(style.background_color)
    add_text(title_slide, document.title, PptxInches(0.8), PptxInches(2.2), PptxInches(11.8), PptxInches(1.3), max(28, style.title_size), style.heading_color, True, PP_ALIGN.CENTER)
    if document.subtitle:
        add_text(title_slide, document.subtitle, PptxInches(1.2), PptxInches(3.7), PptxInches(10.9), PptxInches(0.8), 20, style.accent_color, False, PP_ALIGN.CENTER)
    add_footer(title_slide, 1)

    def section_slide(section_title: str):
        slide = presentation.slides.add_slide(blank_layout)
        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = _pptx_color(style.background_color)
        add_text(slide, section_title, PptxInches(0.65), PptxInches(0.35), PptxInches(12), PptxInches(0.65), 26, style.heading_color, True)
        add_footer(slide, len(presentation.slides))
        return slide

    for section in document.sections:
        slide = section_slide(section.heading)
        y = 1.25
        for block in section.blocks:
            if block.kind == "paragraph":
                fragments = textwrap.wrap(block.text, width=90) or [""]
                chunks = [" ".join(fragments[index:index + 3]) for index in range(0, len(fragments), 3)]
                for text in chunks:
                    if y > 5.8:
                        slide = section_slide(f"{section.heading} (continued)")
                        y = 1.25
                    align = {
                        "left": PP_ALIGN.LEFT,
                        "center": PP_ALIGN.CENTER,
                        "right": PP_ALIGN.RIGHT,
                        "justify": PP_ALIGN.JUSTIFY,
                    }[block.alignment or style.alignment]
                    add_text(slide, text, PptxInches(0.8), PptxInches(y), PptxInches(11.7), PptxInches(1.05), max(16, style.body_size + 5), style.text_color, block.bold, align, block.italic, block.underline)
                    y += 1.15
            elif block.kind in {"bullets", "numbered"}:
                for index, text in enumerate(block.items):
                    if y > 5.9:
                        slide = section_slide(f"{section.heading} (continued)")
                        y = 1.25
                    marker = "•" if block.kind == "bullets" else f"{index + 1}."
                    wrapped = textwrap.wrap(text, width=100) or [""]
                    for line_offset in range(0, len(wrapped), 2):
                        if y > 6:
                            slide = section_slide(f"{section.heading} (continued)")
                            y = 1.25
                        prefix = f"{marker}  " if line_offset == 0 else "   "
                        add_text(slide, prefix + " ".join(wrapped[line_offset:line_offset + 2]), PptxInches(0.9), PptxInches(y), PptxInches(11.5), PptxInches(0.68), 18, style.text_color)
                        y += 0.7
            elif block.kind == "chart":
                slide = section_slide(block.title or section.heading)
                chart_data = CategoryChartData()
                chart_data.categories = block.categories
                for series in block.series:
                    chart_data.add_series(series.name, series.values)
                chart_type = {
                    "column": XL_CHART_TYPE.COLUMN_CLUSTERED,
                    "bar": XL_CHART_TYPE.BAR_CLUSTERED,
                    "line": XL_CHART_TYPE.LINE,
                    "pie": XL_CHART_TYPE.PIE,
                }[block.chart_type]
                chart = slide.shapes.add_chart(
                    chart_type,
                    PptxInches(0.8),
                    PptxInches(1.35),
                    PptxInches(11.7),
                    PptxInches(5.4),
                    chart_data,
                ).chart
                chart.has_legend = len(block.series) > 1 or block.chart_type == "pie"
                if block.chart_type != "pie":
                    chart.value_axis.has_major_gridlines = True
                    chart.category_axis.tick_labels.font.name = style.font_family
                    chart.value_axis.tick_labels.font.name = style.font_family
                palette = [style.accent_color, style.heading_color, style.text_color]
                for index, series in enumerate(chart.series):
                    color = _pptx_color(palette[index % len(palette)])
                    if block.chart_type == "line":
                        series.format.line.color.rgb = color
                    elif block.chart_type == "pie":
                        for point_index, point in enumerate(series.points):
                            point.format.fill.solid()
                            point.format.fill.fore_color.rgb = _pptx_color(
                                palette[point_index % len(palette)]
                            )
                    else:
                        series.format.fill.solid()
                        series.format.fill.fore_color.rgb = color
                y = 6.1
            else:
                for row_offset in range(0, len(block.rows), 8):
                    rows = block.rows[row_offset:row_offset + 8]
                    slide = section_slide(section.heading if row_offset == 0 else f"{section.heading} (continued)")
                    table = slide.shapes.add_table(
                        len(rows) + 1,
                        len(block.headers),
                        PptxInches(0.7),
                        PptxInches(1.3),
                        PptxInches(12),
                        PptxInches(min(5.2, 0.46 * (len(rows) + 1))),
                    ).table
                    for column_index, header in enumerate(block.headers):
                        cell = table.cell(0, column_index)
                        cell.text = header
                        cell.fill.solid()
                        cell.fill.fore_color.rgb = _pptx_color(style.heading_color)
                        for paragraph in cell.text_frame.paragraphs:
                            paragraph.font.size = PptxPt(14)
                            paragraph.font.bold = True
                            paragraph.font.color.rgb = _pptx_color("FFFFFF")
                    for row_index, row in enumerate(rows, start=1):
                        for column_index in range(len(block.headers)):
                            cell = table.cell(row_index, column_index)
                            cell.text = row[column_index] if column_index < len(row) else ""
                            for paragraph in cell.text_frame.paragraphs:
                                paragraph.font.size = PptxPt(12)
                                paragraph.font.color.rgb = _pptx_color(style.text_color)
                y = 6.1
    if document.references:
        slide = section_slide("References")
        y = 1.3
        for reference in document.references:
            if y > 6:
                slide = section_slide("References (continued)")
                y = 1.3
            wrapped = textwrap.wrap(reference, width=112) or [""]
            add_text(slide, "\n".join(wrapped), PptxInches(0.8), PptxInches(y), PptxInches(11.7), PptxInches(0.7), 15, style.text_color)
            y += 0.72 * max(1, (len(wrapped) + 1) // 2)
    buffer = io.BytesIO()
    presentation.save(buffer)
    return buffer.getvalue()


def make_txt(document: GeneratedDocument) -> bytes:
    lines = [document.title, "=" * min(len(document.title), 80)]
    if document.subtitle:
        lines.extend((document.subtitle, ""))
    for section in document.sections:
        if section.page_break_before:
            lines.extend(("", "[Page break]", ""))
        prefix = "#" * section.level
        lines.extend(("", f"{prefix} {section.heading}", ""))
        for block in section.blocks:
            if block.kind == "paragraph":
                lines.extend((block.text, ""))
            elif block.kind == "bullets":
                lines.extend(f"- {item}" for item in block.items)
                lines.append("")
            elif block.kind == "numbered":
                lines.extend(f"{index}. {item}" for index, item in enumerate(block.items, start=1))
                lines.append("")
            elif block.kind == "table":
                lines.append(" | ".join(block.headers))
                lines.append("-" * min(100, max(12, len(" | ".join(block.headers)))))
                lines.extend(" | ".join(row) for row in block.rows)
                lines.append("")
            else:
                headers, rows = _chart_as_table(block)
                lines.extend((block.title or "Chart data", " | ".join(headers)))
                lines.extend(" | ".join(row) for row in rows)
                lines.append("")
    if document.references:
        lines.extend(("", "# References", ""))
        lines.extend(f"{index}. {reference}" for index, reference in enumerate(document.references, start=1))
    return ("\n".join(lines).strip() + "\n").encode("utf-8")


def export_document(document: GeneratedDocument, file_format: str) -> tuple[bytes, str, str]:
    exporters = {
        "docx": (make_docx, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        "pdf": (make_pdf, "application/pdf"),
        "pptx": (make_pptx, "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
        "txt": (make_txt, "text/plain; charset=utf-8"),
    }
    if file_format not in exporters:
        raise ValueError("Unsupported document export format.")
    exporter, mime_type = exporters[file_format]
    return exporter(document), mime_type, f".{file_format}"


def extract_pptx_text(file_bytes: bytes) -> str:
    try:
        presentation = Presentation(io.BytesIO(file_bytes))
    except (PackageNotFoundError, ValueError) as error:
        raise ValueError("This file is not a valid PowerPoint presentation.") from error
    lines = []
    for slide_number, slide in enumerate(presentation.slides, start=1):
        slide_lines = []
        for shape in slide.shapes:
            if shape.has_text_frame and shape.text.strip():
                slide_lines.append(shape.text.strip())
            if shape.has_table:
                for row in shape.table.rows:
                    cells = [cell.text.strip() for cell in row.cells]
                    if any(cells):
                        slide_lines.append("\t".join(cells))
        if slide_lines:
            lines.append(f"Slide {slide_number}\n" + "\n".join(slide_lines))
    return "\n\n".join(lines)
