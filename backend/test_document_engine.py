import io
import unittest

import pymupdf
from docx import Document
from pptx import Presentation
from pydantic import ValidationError

from document_engine import (
    GeneratedDocument,
    export_document,
)


def build_document():
    return GeneratedDocument.model_validate(
        {
            "title": "Field Study: Water Quality",
            "subtitle": "A concise methods and findings report",
            "document_type": "research report",
            "template": "research-paper",
            "sections": [
                {
                    "heading": "Introduction",
                    "level": 1,
                    "blocks": [
                        {
                            "kind": "paragraph",
                            "text": "This report describes the study scope and measured observations.",
                            "bold": True,
                            "italic": True,
                            "underline": True,
                        },
                        {"kind": "bullets", "items": ["Site A", "Site B"]},
                        {
                            "kind": "table",
                            "headers": ["Site", "Reading"],
                            "rows": [["Site A", "7.1"], ["Site B", "6.8"]],
                        },
                        {
                            "kind": "chart",
                            "chart_type": "column",
                            "title": "Readings by site",
                            "categories": ["Site A", "Site B"],
                            "series": [{"name": "pH", "values": [7.1, 6.8]}],
                        },
                    ],
                },
                {
                    "heading": "Conclusion",
                    "level": 2,
                    "page_break_before": True,
                    "blocks": [{"kind": "paragraph", "text": "The observations are limited to these two sites."}],
                },
            ],
            "references": ["User-provided field notes, 2026."],
            "style": {
                "heading_color": "17365D",
                "accent_color": "2878A5",
                "header": "Luma field study",
                "footer": "Review draft",
                "table_of_contents": True,
                "page_numbers": True,
            },
        }
    )


class DocumentEngineTests(unittest.TestCase):
    def test_docx_export_is_editable_and_retains_hierarchy_tables_and_formatting(self):
        content, mime_type, extension = export_document(build_document(), "docx")
        self.assertEqual(extension, ".docx")
        self.assertIn("wordprocessingml", mime_type)
        document = Document(io.BytesIO(content))
        paragraphs = [paragraph for paragraph in document.paragraphs if paragraph.text]
        self.assertEqual(paragraphs[0].text, "Field Study: Water Quality")
        self.assertEqual(paragraphs[0].runs[0].font.size.pt, 28)
        self.assertEqual(paragraphs[1].text, "A concise methods and findings report")
        self.assertEqual(paragraphs[2].text, "Contents")
        self.assertIn("Heading 1", [paragraph.style.name for paragraph in paragraphs])
        body_paragraph = next(paragraph for paragraph in paragraphs if paragraph.text.startswith("This report"))
        self.assertTrue(body_paragraph.runs[0].bold)
        self.assertTrue(body_paragraph.runs[0].italic)
        self.assertTrue(body_paragraph.runs[0].underline)
        self.assertEqual(len(document.tables), 2)
        self.assertEqual(document.tables[0].cell(1, 1).text, "7.1")
        self.assertIn("PAGE", document.sections[0].footer._element.xml)
        self.assertIn('w:type="page"', document._element.xml)
        self.assertIn('w:val="17365D"', document._element.xml)

    def test_pdf_export_has_readable_pages_table_content_headers_and_page_numbers(self):
        content, mime_type, extension = export_document(build_document(), "pdf")
        self.assertEqual((mime_type, extension), ("application/pdf", ".pdf"))
        with pymupdf.open(stream=content, filetype="pdf") as pdf:
            self.assertGreaterEqual(pdf.page_count, 2)
            text = "\n".join(page.get_text() for page in pdf)
            for expected in ("Field Study: Water Quality", "Introduction", "Site A", "Reading", "Readings by site", "Conclusion", "Page 1 of"):
                self.assertIn(expected, text)
            spans = [
                span
                for block in pdf[0].get_text("dict")["blocks"]
                for line in block.get("lines", [])
                for span in line.get("spans", [])
            ]
            title = next(span for span in spans if span["text"] == "Field Study: Water Quality")
            self.assertEqual(title["color"], 0x17365D)

    def test_pptx_export_keeps_editable_slide_text_and_tables(self):
        content, mime_type, extension = export_document(build_document(), "pptx")
        self.assertEqual(extension, ".pptx")
        self.assertIn("presentationml", mime_type)
        presentation = Presentation(io.BytesIO(content))
        self.assertGreaterEqual(len(presentation.slides), 3)
        slide_text = "\n".join(
            shape.text
            for slide in presentation.slides
            for shape in slide.shapes
            if shape.has_text_frame
        )
        self.assertIn("Field Study: Water Quality", slide_text)
        self.assertIn("Introduction", slide_text)
        self.assertTrue(any(shape.has_table for slide in presentation.slides for shape in slide.shapes))
        self.assertTrue(any(shape.has_chart for slide in presentation.slides for shape in slide.shapes))
        self.assertIn("Site A", slide_text)

    def test_txt_export_keeps_section_order_lists_tables_and_references(self):
        content, mime_type, extension = export_document(build_document(), "txt")
        text = content.decode("utf-8")
        self.assertEqual((mime_type, extension), ("text/plain; charset=utf-8", ".txt"))
        self.assertLess(text.index("# Introduction"), text.index("## Conclusion"))
        self.assertIn("- Site A", text)
        self.assertIn("Site | Reading", text)
        self.assertIn("Readings by site", text)
        self.assertIn("pH", text)
        self.assertIn("User-provided field notes, 2026.", text)

    def test_invalid_style_colors_are_rejected(self):
        with self.assertRaises(ValidationError):
            GeneratedDocument.model_validate(
                {"title": "Invalid color", "style": {"heading_color": "blue"}}
            )

    def test_chart_series_must_match_category_count(self):
        with self.assertRaises(ValidationError):
            GeneratedDocument.model_validate(
                {
                    "title": "Invalid chart",
                    "sections": [
                        {
                            "heading": "Results",
                            "blocks": [
                                {
                                    "kind": "chart",
                                    "categories": ["A", "B"],
                                    "series": [{"name": "Values", "values": [1]}],
                                }
                            ],
                        }
                    ],
                }
            )


if __name__ == "__main__":
    unittest.main()
