from __future__ import annotations

from datetime import datetime
from pathlib import Path
import re

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
UML = DOCS / "uml"
ASSETS = DOCS / "assets"
SOURCE_MD = DOCS / "MedPredict_Dossier_Architecture_UML.md"
OUT_PDF = DOCS / "MedPredict_Memoire_Soutenance.pdf"
ISGA_LOGO = ASSETS / "isga-logo.png"

STUDENTS_LINE = "Réalisé par LOUA Pépé Marcel et BADJAMALAH Essorong"


def add_page_number(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 9)
    canvas.setFillColor(colors.HexColor("#64748B"))
    canvas.drawRightString(A4[0] - 1.8 * cm, 1.1 * cm, f"Page {doc.page}")
    canvas.restoreState()


def is_major_heading(line: str) -> bool:
    return bool(re.match(r"^\d+\.\s+", line.strip()))


def is_sub_heading(line: str) -> bool:
    s = line.strip()
    if re.match(r"^\d+\.\d+\s+", s):
        return True
    return s.endswith(":") and len(s) < 120


def clean_text(line: str) -> str:
    # reportlab Paragraph supports basic XML-like markup
    return (
        line.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def build_styles():
    styles = getSampleStyleSheet()

    title = ParagraphStyle(
        "TitleCustom",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=24,
        leading=28,
        textColor=colors.HexColor("#0F172A"),
        alignment=1,
        spaceAfter=8,
    )

    subtitle = ParagraphStyle(
        "SubtitleCustom",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#334155"),
        alignment=1,
        spaceAfter=4,
    )

    students = ParagraphStyle(
        "Students",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=15,
        textColor=colors.HexColor("#111827"),
        alignment=1,
        spaceAfter=6,
    )

    h1 = ParagraphStyle(
        "H1",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=16,
        leading=20,
        textColor=colors.HexColor("#0B3D91"),
        spaceBefore=10,
        spaceAfter=6,
    )

    h2 = ParagraphStyle(
        "H2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=15,
        textColor=colors.HexColor("#1E3A8A"),
        spaceBefore=8,
        spaceAfter=4,
    )

    body = ParagraphStyle(
        "Body",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=2,
    )

    bullet = ParagraphStyle(
        "Bullet",
        parent=body,
        leftIndent=14,
        bulletIndent=4,
        spaceAfter=1,
    )

    return title, subtitle, students, h1, h2, body, bullet


def diagram_title_from_filename(name: str) -> str:
    base = Path(name).stem
    base = re.sub(r"^\d+-", "", base)
    return base.replace("-", " ").title()


def scaled_image(path: Path, max_w: float, max_h: float) -> Image:
    with PILImage.open(path) as img:
        w, h = img.size
    if w <= 0 or h <= 0:
        return Image(str(path), width=max_w, height=max_h)
    ratio = min(max_w / w, max_h / h)
    return Image(str(path), width=w * ratio, height=h * ratio)


def main() -> None:
    if not SOURCE_MD.exists():
        raise FileNotFoundError(f"Missing source markdown: {SOURCE_MD}")

    title_style, subtitle_style, students_style, h1_style, h2_style, body_style, bullet_style = build_styles()

    doc = SimpleDocTemplate(
        str(OUT_PDF),
        pagesize=A4,
        leftMargin=1.8 * cm,
        rightMargin=1.8 * cm,
        topMargin=1.6 * cm,
        bottomMargin=1.6 * cm,
        title="MedPredict - Memoire Soutenance",
        author=STUDENTS_LINE,
        subject="Architecture, database, UML and implementation details",
    )

    flow = []

    # Cover page
    flow.append(Spacer(1, 1.1 * cm))
    if ISGA_LOGO.exists():
        logo = scaled_image(ISGA_LOGO, max_w=9.8 * cm, max_h=5.2 * cm)
        logo.hAlign = "CENTER"
        flow.append(logo)
        flow.append(Spacer(1, 0.35 * cm))
    flow.append(Paragraph("MedPredict", title_style))
    flow.append(Paragraph("Memoire Technique de Soutenance", subtitle_style))
    flow.append(Paragraph("Architecture complete, base de donnees, API, IA et UML", subtitle_style))
    flow.append(Paragraph(clean_text(STUDENTS_LINE), students_style))
    flow.append(Spacer(1, 0.4 * cm))

    meta_data = [
        ["Date de generation", datetime.now().strftime("%d/%m/%Y %H:%M")],
        ["Stack", "React + Vite + Zustand | Django + DRF | Flask IA | PostgreSQL"],
        ["Document source", "docs/MedPredict_Dossier_Architecture_UML.md"],
        ["Diagrammes", "docs/uml/*.puml (rendus PNG integres)"],
    ]
    tbl = Table(meta_data, colWidths=[4.4 * cm, 10.5 * cm])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2FF")),
                ("BOX", (0, 0), (-1, -1), 0.7, colors.HexColor("#CBD5E1")),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E2E8F0")),
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0F172A")),
                ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.HexColor("#F8FAFC"), colors.white]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    flow.append(tbl)
    flow.append(Spacer(1, 0.8 * cm))
    flow.append(
        Paragraph(
            "Ce document presente la conception et la realisation complete du projet, "
            "avec un accent sur la modelisation de la base et la preparation des diagrammes UML.",
            body_style,
        )
    )
    flow.append(PageBreak())

    # Main textual sections from markdown source
    lines = SOURCE_MD.read_text(encoding="utf-8").splitlines()

    for raw in lines:
        line = raw.rstrip()
        stripped = line.strip()

        if not stripped:
            flow.append(Spacer(1, 0.16 * cm))
            continue

        if re.fullmatch(r"=+", stripped):
            continue

        text = clean_text(stripped)

        if is_major_heading(stripped):
            flow.append(Spacer(1, 0.12 * cm))
            flow.append(Paragraph(text, h1_style))
            continue

        if is_sub_heading(stripped):
            flow.append(Paragraph(text, h2_style))
            continue

        if stripped.startswith("- "):
            flow.append(Paragraph(clean_text(stripped[2:].strip()), bullet_style, bulletText="-"))
            continue

        if re.match(r"^\d+\.\s", stripped):
            flow.append(Paragraph(text, body_style))
            continue

        flow.append(Paragraph(text, body_style))

    # Diagrams appendix
    flow.append(PageBreak())
    flow.append(Paragraph("Annexe - Diagrammes UML", h1_style))
    flow.append(
        Paragraph(
            "Diagrammes rendus automatiquement depuis les fichiers PlantUML du dossier docs/uml.",
            body_style,
        )
    )
    flow.append(Spacer(1, 0.25 * cm))

    png_files = sorted(UML.glob("*.png"))
    for idx, png in enumerate(png_files, start=1):
        flow.append(Paragraph(f"{idx}. {clean_text(diagram_title_from_filename(png.name))}", h2_style))
        img = scaled_image(png, max_w=16.8 * cm, max_h=20 * cm)
        img.hAlign = "CENTER"
        flow.append(img)
        flow.append(Spacer(1, 0.2 * cm))

    doc.build(flow, onFirstPage=add_page_number, onLaterPages=add_page_number)
    print(f"Generated: {OUT_PDF}")


if __name__ == "__main__":
    main()
