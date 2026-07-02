"""Parse an uploaded Excel (.xlsx) of trip assignments.

Expected columns (header row, case-insensitive, order-independent):
  - Branch Name        (required)
  - Agent Name         (optional — leaves the row in the branch pool if blank)
  - Destination Location (required)
  - Customer Name      (optional)

Only the standard-library-friendly ``openpyxl`` reader is used. Parsing is
defensive: a clear error is raised for an unreadable file or a missing required
column, while individual bad rows are reported per-row by the caller.
"""
from __future__ import annotations

import io
from dataclasses import dataclass

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill


# Canonical header row and a couple of example rows for the downloadable
# template. These headers match the required/optional columns the parser expects
# so an admin can fill in their own data and upload it directly.
_TEMPLATE_HEADERS = [
    "Branch Name",
    "Agent Name",
    "Destination Location",
    "Customer Name",
]
_TEMPLATE_EXAMPLES = [
    ["Mumbai Central", "Ravi Kumar", "Bandra Kurla Complex, Mumbai", "Acme Corp"],
    ["Mumbai Central", "", "Andheri East, Mumbai", "Beta Ltd"],
    ["Pune Station", "Priya Sharma", "Hinjewadi Phase 1, Pune", "Gamma Traders"],
]


def build_template_xlsx() -> bytes:
    """Return an .xlsx template (header row + example rows) as bytes.

    The blank Agent Name in the second example illustrates that a row without an
    agent lands in the branch pool for manual assignment.
    """
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Trips"

    header_fill = PatternFill("solid", fgColor="1F2937")
    header_font = Font(bold=True, color="FFFFFF")
    for col_idx, title in enumerate(_TEMPLATE_HEADERS, start=1):
        cell = sheet.cell(row=1, column=col_idx, value=title)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")

    for row_idx, example in enumerate(_TEMPLATE_EXAMPLES, start=2):
        for col_idx, value in enumerate(example, start=1):
            sheet.cell(row=row_idx, column=col_idx, value=value)

    # Sensible column widths so the template is readable on open.
    for col_idx, width in enumerate((22, 20, 34, 22), start=1):
        sheet.column_dimensions[chr(64 + col_idx)].width = width
    sheet.freeze_panes = "A2"

    buffer = io.BytesIO()
    workbook.save(buffer)
    workbook.close()
    return buffer.getvalue()


@dataclass
class ParsedRow:
    row_number: int
    branch: str
    agent: str
    destination: str
    customer: str


# Accepted header spellings mapped to canonical field names.
_HEADER_ALIASES: dict[str, str] = {
    "branch name": "branch",
    "branch": "branch",
    "agent name": "agent",
    "agent": "agent",
    "employee name": "agent",
    "employee": "agent",
    "destination location": "destination",
    "destination": "destination",
    "destination address": "destination",
    "location": "destination",
    "customer name": "customer",
    "customer": "customer",
}


class ExcelParseError(Exception):
    """Raised when the workbook itself cannot be read or is missing columns."""


def _norm(value: object) -> str:
    return str(value).strip() if value is not None else ""


def parse_assignments_xlsx(content: bytes) -> list[ParsedRow]:
    try:
        workbook = load_workbook(
            io.BytesIO(content), read_only=True, data_only=True
        )
    except Exception as exc:  # noqa: BLE001 - surface a friendly message
        raise ExcelParseError(
            "Could not read the file. Please upload a valid .xlsx Excel file."
        ) from exc

    try:
        sheet = workbook.active
        rows = sheet.iter_rows(values_only=True)

        header: list[str] | None = None
        for raw in rows:
            # Skip fully-blank leading rows before the header.
            if any(_norm(cell) for cell in raw):
                header = [_norm(cell).lower() for cell in raw]
                break

        if not header:
            raise ExcelParseError("The Excel file is empty.")

        # Map each canonical field to its column index.
        col_index: dict[str, int] = {}
        for idx, name in enumerate(header):
            field = _HEADER_ALIASES.get(name)
            if field and field not in col_index:
                col_index[field] = idx

        missing = [f for f in ("branch", "destination") if f not in col_index]
        if missing:
            pretty = {"branch": "Branch Name", "destination": "Destination Location"}
            raise ExcelParseError(
                "Missing required column(s): "
                + ", ".join(pretty[m] for m in missing)
                + ". Expected columns: Branch Name, Agent Name, "
                "Destination Location, Customer Name."
            )

        def cell(raw: tuple, field: str) -> str:
            idx = col_index.get(field)
            if idx is None or idx >= len(raw):
                return ""
            return _norm(raw[idx])

        parsed: list[ParsedRow] = []
        # Data rows start after the header. Track the true spreadsheet row number
        # (header is row 1 unless preceded by blank rows — we approximate from a
        # running counter so error messages point users to the right area).
        row_number = 1
        for raw in rows:
            row_number += 1
            if not any(_norm(c) for c in raw):
                continue  # skip blank rows
            parsed.append(
                ParsedRow(
                    row_number=row_number,
                    branch=cell(raw, "branch"),
                    agent=cell(raw, "agent"),
                    destination=cell(raw, "destination"),
                    customer=cell(raw, "customer"),
                )
            )
        return parsed
    finally:
        workbook.close()
