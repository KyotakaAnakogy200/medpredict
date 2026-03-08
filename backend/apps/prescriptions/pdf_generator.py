from __future__ import annotations

from datetime import datetime
from io import BytesIO
import unicodedata

from django.utils import timezone

from apps.consultations.models import Consultation

from .models import Prescription


def _normalize_text(value: object) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    if not text:
        return ""
    text = " ".join(chunk for chunk in text.replace("\r", "\n").splitlines() if chunk.strip())
    text = unicodedata.normalize("NFKD", text)
    text = text.encode("ascii", "ignore").decode("ascii")
    return text


def _escape_pdf_text(value: str) -> str:
    return value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_text(value: str, max_chars: int) -> list[str]:
    words = value.split()
    if not words:
        return [""]
    lines: list[str] = []
    current = words[0]
    for word in words[1:]:
        if len(current) + 1 + len(word) <= max_chars:
            current = f"{current} {word}"
        else:
            lines.append(current)
            current = word
    lines.append(current)
    return lines


def _format_datetime(value: datetime | None) -> str:
    if value is None:
        return "-"
    try:
        local = timezone.localtime(value)
    except Exception:
        local = value
    return local.strftime("%d/%m/%Y %H:%M")


def _add_text(commands: list[str], text: str, x: float, y: float, size: int = 10, bold: bool = False) -> None:
    clean = _normalize_text(text)
    if not clean:
        return
    font = "F2" if bold else "F1"
    commands.append(f"BT /{font} {size} Tf 1 0 0 1 {x:.2f} {y:.2f} Tm ({_escape_pdf_text(clean)}) Tj ET")


def _draw_line(commands: list[str], x1: float, y1: float, x2: float, y2: float, width: float = 0.6) -> None:
    commands.append(f"{width:.2f} w")
    commands.append(f"{x1:.2f} {y1:.2f} m {x2:.2f} {y2:.2f} l S")


def _draw_rect(commands: list[str], x: float, y: float, width: float, height: float, stroke_width: float = 0.6) -> None:
    commands.append(f"{stroke_width:.2f} w")
    commands.append(f"{x:.2f} {y:.2f} {width:.2f} {height:.2f} re S")


def _build_pdf_from_commands(commands: list[str]) -> bytes:
    content = ("\n".join(commands) + "\n").encode("latin-1", errors="replace")

    objects: dict[int, bytes] = {
        1: b"<< /Type /Catalog /Pages 2 0 R >>",
        2: b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: (
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            b"/Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> "
            b"/Contents 4 0 R >>"
        ),
        4: b"<< /Length " + str(len(content)).encode("ascii") + b" >>\nstream\n" + content + b"endstream",
        5: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        6: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    }

    buffer = BytesIO()
    buffer.write(b"%PDF-1.4\n")
    buffer.write(b"%\xe2\xe3\xcf\xd3\n")

    object_count = len(objects)
    offsets = [0] * (object_count + 1)

    for index in range(1, object_count + 1):
        offsets[index] = buffer.tell()
        buffer.write(f"{index} 0 obj\n".encode("ascii"))
        buffer.write(objects[index])
        buffer.write(b"\nendobj\n")

    xref_pos = buffer.tell()
    buffer.write(f"xref\n0 {object_count + 1}\n".encode("ascii"))
    buffer.write(b"0000000000 65535 f \n")
    for index in range(1, object_count + 1):
        buffer.write(f"{offsets[index]:010d} 00000 n \n".encode("ascii"))
    buffer.write(b"trailer\n")
    buffer.write(f"<< /Size {object_count + 1} /Root 1 0 R >>\n".encode("ascii"))
    buffer.write(b"startxref\n")
    buffer.write(f"{xref_pos}\n".encode("ascii"))
    buffer.write(b"%%EOF\n")
    return buffer.getvalue()


def _draw_info_box(commands: list[str], title: str, lines: list[str], x: float, y_top: float, width: float) -> float:
    line_height = 12
    current_y = y_top - 16
    for line in lines:
        wrapped = _wrap_text(_normalize_text(line), 40)
        current_y -= (len(wrapped) - 1) * line_height
        current_y -= line_height
    box_height = max(64, y_top - current_y + 8)

    commands.append("0.98 0.99 1 rg")
    commands.append(f"{x:.2f} {y_top - box_height:.2f} {width:.2f} {box_height:.2f} re f")
    commands.append("0 g")
    _draw_rect(commands, x, y_top - box_height, width, box_height, 0.7)

    _add_text(commands, title, x + 8, y_top - 14, size=10, bold=True)
    text_y = y_top - 28
    for line in lines:
        for chunk in _wrap_text(_normalize_text(line), 40):
            _add_text(commands, chunk, x + 8, text_y, size=9)
            text_y -= line_height

    return y_top - box_height


def _draw_medication_table(commands: list[str], start_y: float, items: list[dict]) -> tuple[float, bool]:
    table_x = 50.0
    table_width = 495.0
    col_widths = [25.0, 145.0, 95.0, 70.0, 55.0, 105.0]
    headers = ["N", "Medicament", "Posologie", "Duree", "Voie", "Instructions"]
    char_limits = [3, 24, 18, 12, 10, 18]

    y = start_y

    commands.append("0.93 0.95 0.98 rg")
    commands.append(f"{table_x:.2f} {y - 20:.2f} {table_width:.2f} 20 re f")
    commands.append("0 g")
    _draw_rect(commands, table_x, y - 20, table_width, 20, 0.8)

    x = table_x
    for idx, header in enumerate(headers):
        _add_text(commands, header, x + 3, y - 14, size=9, bold=True)
        x += col_widths[idx]
        if idx < len(headers) - 1:
            _draw_line(commands, x, y, x, y - 20, 0.6)

    y -= 20
    truncated = False

    for index, item in enumerate(items, start=1):
        row_values = [
            str(index),
            _normalize_text(item.get("name", "") if isinstance(item, dict) else "") or "-",
            _normalize_text(item.get("freq", "") if isinstance(item, dict) else "") or "-",
            _normalize_text(item.get("duration", "") if isinstance(item, dict) else "") or "-",
            _normalize_text(item.get("route", "") if isinstance(item, dict) else "") or "-",
            _normalize_text(item.get("instructions", "") if isinstance(item, dict) else "") or "-",
        ]

        cell_lines = [_wrap_text(value, char_limits[i]) for i, value in enumerate(row_values)]
        max_lines = max(len(lines) for lines in cell_lines)
        row_height = max(20, 8 + max_lines * 10)

        if y - row_height < 190:
            truncated = True
            break

        _draw_rect(commands, table_x, y - row_height, table_width, row_height, 0.6)

        x = table_x
        for idx, width in enumerate(col_widths):
            if idx < len(col_widths) - 1:
                _draw_line(commands, x + width, y, x + width, y - row_height, 0.5)
            text_y = y - 12
            for line in cell_lines[idx]:
                _add_text(commands, line, x + 3, text_y, size=8)
                text_y -= 10
            x += width

        y -= row_height

    return y, truncated


def build_prescription_pdf(
    *,
    consultation: Consultation,
    prescription: Prescription | None,
    doctor_display_name: str,
    generated_at: datetime | None = None,
) -> bytes:
    patient = consultation.patient
    generated_label = _format_datetime(generated_at or timezone.now())
    consultation_label = _format_datetime(consultation.created_at)

    patient_name = _normalize_text(f"{patient.first_name} {patient.last_name}") or f"Patient #{patient.id}"
    doctor_name = _normalize_text(doctor_display_name) or "Medecin MedPredict"
    allergies = _normalize_text(patient.allergies) or "Aucune allergie renseignee"
    diagnosis = _normalize_text(consultation.diagnosis) or "Diagnostic non renseigne"
    clinical_exam = _normalize_text(consultation.clinical_exam)
    notes = _normalize_text(consultation.doctor_notes)

    items = prescription.items if prescription and isinstance(prescription.items, list) else []

    commands: list[str] = []
    commands.append("0.94 0.97 1 rg")
    commands.append("40 772 515 40 re f")
    commands.append("0 g")
    _draw_line(commands, 40, 768, 555, 768, 0.8)

    _add_text(commands, "CABINET MEDICAL MEDPREDICT", 50, 794, size=18, bold=True)
    _add_text(commands, "Ordonnance medicale professionnelle", 50, 779, size=10, bold=False)
    _add_text(commands, f"Genere le {generated_label}", 372, 779, size=9, bold=False)

    left_lines = [
        f"Nom complet: {patient_name}",
        f"ID patient: {patient.patient_id or '-'}",
        f"Date de naissance: {patient.date_of_birth.strftime('%d/%m/%Y') if patient.date_of_birth else '-'}",
        f"Groupe sanguin: {patient.blood_group or '-'}",
        f"Allergies: {allergies}",
    ]
    right_lines = [
        f"Medecin: Dr {doctor_name}",
        f"Consultation ID: {consultation.id}",
        f"Date consultation: {consultation_label}",
        f"Diagnostic: {diagnosis}",
    ]

    left_bottom = _draw_info_box(commands, "INFORMATIONS PATIENT", left_lines, 50, 748, 240)
    right_bottom = _draw_info_box(commands, "MEDECIN ET CONSULTATION", right_lines, 305, 748, 240)

    section_y = min(left_bottom, right_bottom) - 16
    _draw_line(commands, 50, section_y + 12, 545, section_y + 12, 0.7)
    _add_text(commands, "PRESCRIPTION", 50, section_y - 2, size=12, bold=True)
    table_start_y = section_y - 16

    if not items:
        _add_text(commands, "Aucun medicament enregistre pour cette consultation.", 50, table_start_y - 6, size=10)
        current_y = table_start_y - 22
        table_truncated = False
    else:
        current_y, table_truncated = _draw_medication_table(commands, table_start_y, items)

    if table_truncated:
        _add_text(commands, "Liste tronquee: ajouter une seconde ordonnance pour les medicaments restants.", 50, current_y - 12, size=8)
        current_y -= 22

    if clinical_exam and current_y > 158:
        _add_text(commands, "Examen clinique:", 50, current_y - 2, size=10, bold=True)
        text_y = current_y - 14
        for chunk in _wrap_text(clinical_exam, 92):
            if text_y < 138:
                break
            _add_text(commands, chunk, 50, text_y, size=9)
            text_y -= 10
        current_y = text_y - 6

    if notes and current_y > 138:
        _add_text(commands, "Notes du medecin:", 50, current_y, size=10, bold=True)
        text_y = current_y - 12
        for chunk in _wrap_text(notes, 92):
            if text_y < 126:
                break
            _add_text(commands, chunk, 50, text_y, size=9)
            text_y -= 10

    _draw_line(commands, 340, 122, 540, 122, 0.8)
    _add_text(commands, "Signature et cachet du medecin", 350, 108, size=9)
    _add_text(commands, f"Dr {doctor_name}", 350, 92, size=10, bold=True)

    _add_text(commands, "Document medical confidentiel - usage professionnel uniquement.", 50, 92, size=8)
    _add_text(commands, f"Consultation #{consultation.id} - Patient ID {patient.patient_id}", 50, 79, size=8)

    return _build_pdf_from_commands(commands)
