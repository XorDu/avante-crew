#!/usr/bin/env python3
"""
AVANTE Crew — Executive Presentation & Commercial Proposal PDF Generator.

Produces the boardroom-ready 11-page Spanish commercial & technical proposal:
  docs/AVANTE_Crew_Propuesta_Ejecutiva_2026.pdf
aligned 100% with docs/API_CONTRACT.md and AVANTE Bureau Shipping's brand system.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from reportlab.graphics.shapes import (
    Circle,
    Drawing,
    Group,
    Line,
    Path as RLPath,
    Polygon,
    Rect,
    String,
)
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

# ---------------------------------------------------------------------------
# Brand Palette (Extracted from avantebureaushipping.com & official SVG)
# ---------------------------------------------------------------------------
ABYSS_NAVY = colors.HexColor("#0A182B")
BRIDGE_SLATE = colors.HexColor("#10243E")
BRIDGE_SLATE_LIGHT = colors.HexColor("#173357")
CERULEAN = colors.HexColor("#007CA3")
CERULEAN_SOFT = colors.HexColor("#E8F4F8")
CRIMSON = colors.HexColor("#DA0202")
CRIMSON_SOFT = colors.HexColor("#FDECEC")
STEEL_GREY = colors.HexColor("#7E8080")
WAKE_SILVER = colors.HexColor("#CBD5E1")
CHART_TINT = colors.HexColor("#F2F6F9")
EMERALD = colors.HexColor("#0F9D6E")
EMERALD_SOFT = colors.HexColor("#E8F7F1")
AMBER = colors.HexColor("#D98A16")
AMBER_SOFT = colors.HexColor("#FDF4E6")
INK_DARK = colors.HexColor("#132033")
INK_BODY = colors.HexColor("#27364B")
INK_MUTED = colors.HexColor("#5B6B7F")
BORDER_SUBTLE = colors.HexColor("#D4DFEA")
WHITE = colors.white

PAGE_W, PAGE_H = letter  # 612 x 792 pt
MARGIN_X = 48
CONTENT_W = PAGE_W - 2 * MARGIN_X  # 516 pt

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PDF = ROOT_DIR / "docs" / "AVANTE_Crew_Propuesta_Ejecutiva_2026.pdf"

SECTION_TITLES = {
    2: "01 · Resumen Ejecutivo y Propuesta de Valor",
    3: "02 · El Costo Oculto de la Demora en Tripulación",
    4: "03 · Comparativa Estratégica (Benchmarking)",
    5: "04 · Arquitectura Funcional (6 Módulos)",
    6: "05 · Ingeniería, Seguridad y Stack Tecnológico",
    7: "06 · Presupuesto Real de Implementación",
    8: "07 · Costos Cloud (OPEX) y TCO a 3 Años",
    9: "08 · Análisis de Retorno de Inversión (ROI)",
    10: "09 · Cronograma (Gantt) y Propiedad Intelectual",
    11: "10 · Piloto en Vivo, Hitos y Próximos Pasos",
}


# ---------------------------------------------------------------------------
# Font Registration (DejaVuSans for crisp full-Unicode Spanish & symbols)
# ---------------------------------------------------------------------------
def register_fonts() -> tuple[str, str, str, str]:
    """Register DejaVuSans TTF family when available, else fallback to Helvetica."""
    search_dirs = [
        Path("/data/data/com.termux/files/usr/share/fonts/TTF"),
        Path("/usr/share/fonts/truetype/dejavu"),
        Path("/usr/share/fonts/dejavu"),
    ]
    for d in search_dirs:
        reg = d / "DejaVuSans.ttf"
        bold = d / "DejaVuSans-Bold.ttf"
        obl = d / "DejaVuSans-Oblique.ttf"
        bobl = d / "DejaVuSans-BoldOblique.ttf"
        if reg.exists() and bold.exists():
            pdfmetrics.registerFont(TTFont("AvanteSans", str(reg)))
            pdfmetrics.registerFont(TTFont("AvanteSans-Bold", str(bold)))
            pdfmetrics.registerFont(
                TTFont("AvanteSans-Italic", str(obl if obl.exists() else reg))
            )
            pdfmetrics.registerFont(
                TTFont("AvanteSans-BoldItalic", str(bobl if bobl.exists() else bold))
            )
            pdfmetrics.registerFontFamily(
                "AvanteSans",
                normal="AvanteSans",
                bold="AvanteSans-Bold",
                italic="AvanteSans-Italic",
                boldItalic="AvanteSans-BoldItalic",
            )
            return ("AvanteSans", "AvanteSans-Bold", "AvanteSans-Italic", "AvanteSans-BoldItalic")
    return ("Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique")


FONT_REG, FONT_BOLD, FONT_ITALIC, FONT_BOLD_ITALIC = register_fonts()


# ---------------------------------------------------------------------------
# Custom ReportLab Vector Brand Graphics (Avante Bow-Wave + Compass Rose)
# ---------------------------------------------------------------------------
def draw_avante_bow_mark(
    c: canvas.Canvas,
    x: float,
    y: float,
    scale: float = 1.0,
    dark_bg: bool = True,
    with_wordmark: bool = True,
) -> None:
    """
    Draw the geometric Avante Crimson Bow Arrow + Twin Wake Chevrons directly
    on a ReportLab canvas using the exact proportions of avante-logo-dark.svg.
    Anchor (x, y) is the bottom-left corner of the emblem box.
    """
    c.saveState()
    c.translate(x, y)
    c.scale(scale, scale)

    # SVG source box for emblem: x in [49..205], y in [19..121] -> normalize to (0..160, 0..105)
    # ReportLab Y points UP, so y_rl = 122 - y_svg
    def p_to_rl(svg_x: float, svg_y: float) -> tuple[float, float]:
        return (svg_x - 45.0, 122.0 - svg_y)

    wake_color = WAKE_SILVER if dark_bg else STEEL_GREY

    # Top Wake Chevron (arrow_2)
    p2 = c.beginPath()
    x0, y0 = p_to_rl(123.7, 19.6)
    p2.moveTo(x0, y0)
    p2.curveTo(*p_to_rl(117.1, 20.0), *p_to_rl(95.9, 35.3), *p_to_rl(95.9, 35.3))
    p2.curveTo(*p_to_rl(64.2, 58.2), *p_to_rl(58.5, 67.9), *p_to_rl(58.5, 67.9))
    p2.curveTo(*p_to_rl(58.5, 67.9), *p_to_rl(86.5, 40.6), *p_to_rl(118.6, 27.7))
    p2.curveTo(*p_to_rl(127.1, 24.3), *p_to_rl(125.6, 39.4), *p_to_rl(125.6, 39.4))
    p2.curveTo(*p_to_rl(125.6, 39.4), *p_to_rl(127.7, 32.5), *p_to_rl(128.4, 26.4))
    p2.curveTo(*p_to_rl(129.3, 18.7), *p_to_rl(123.7, 19.6), *p_to_rl(123.7, 19.6))
    p2.close()
    c.setFillColor(wake_color)
    c.drawPath(p2, stroke=0, fill=1)

    # Middle Wake Chevron (arrow_3)
    p3 = c.beginPath()
    x0, y0 = p_to_rl(147.3, 33.0)
    p3.moveTo(x0, y0)
    p3.curveTo(*p_to_rl(131.4, 37.0), *p_to_rl(122.8, 41.4), *p_to_rl(122.8, 41.4))
    p3.curveTo(*p_to_rl(103.5, 51.2), *p_to_rl(81.9, 66.2), *p_to_rl(81.9, 66.2))
    p3.curveTo(*p_to_rl(81.9, 66.2), *p_to_rl(121.5, 44.5), *p_to_rl(142.8, 40.5))
    p3.curveTo(*p_to_rl(155.1, 38.2), *p_to_rl(154.3, 52.5), *p_to_rl(154.3, 52.5))
    p3.curveTo(*p_to_rl(154.3, 52.5), *p_to_rl(156.4, 45.6), *p_to_rl(157.1, 39.5))
    p3.curveTo(*p_to_rl(158.0, 31.8), *p_to_rl(147.3, 33.0), *p_to_rl(147.3, 33.0))
    p3.close()
    c.setFillColor(wake_color)
    c.drawPath(p3, stroke=0, fill=1)

    # Crimson Bow Arrow (arrow_1)
    p1 = c.beginPath()
    x0, y0 = p_to_rl(204.8, 53.9)
    p1.moveTo(x0, y0)
    p1.curveTo(*p_to_rl(170.9, 53.1), *p_to_rl(141.2, 61.4), *p_to_rl(141.2, 61.4))
    p1.curveTo(*p_to_rl(95.5, 74.2), *p_to_rl(49.8, 101.4), *p_to_rl(49.8, 101.4))
    p1.curveTo(*p_to_rl(49.8, 101.4), *p_to_rl(95.3, 85.0), *p_to_rl(132.6, 76.2))
    p1.curveTo(*p_to_rl(146.6, 72.9), *p_to_rl(174.5, 71.1), *p_to_rl(174.5, 71.1))
    p1.curveTo(*p_to_rl(174.5, 71.1), *p_to_rl(170.0, 87.3), *p_to_rl(170.0, 95.4))
    p1.curveTo(*p_to_rl(170.0, 111.5), *p_to_rl(178.1, 121.4), *p_to_rl(178.1, 121.4))
    p1.curveTo(*p_to_rl(178.1, 121.4), *p_to_rl(174.5, 106.5), *p_to_rl(181.3, 91.8))
    p1.curveTo(*p_to_rl(189.3, 74.6), *p_to_rl(204.8, 53.9), *p_to_rl(204.8, 53.9))
    p1.close()
    c.setFillColor(CRIMSON)
    c.drawPath(p1, stroke=0, fill=1)

    if with_wordmark:
        c.setFillColor(WHITE if dark_bg else CERULEAN)
        c.setFont(FONT_BOLD, 34)
        c.drawString(172, 34, "AVANTE")
        c.setFillColor(WAKE_SILVER if dark_bg else STEEL_GREY)
        c.setFont(FONT_BOLD, 10.5)
        c.drawString(174, 16, "B U R E A U   S H I P P I N G")

    c.restoreState()


def draw_compass_rose(
    c: canvas.Canvas,
    cx: float,
    cy: float,
    radius: float,
    ring_color: colors.Color,
    accent_color: colors.Color,
    alpha: float = 0.85,
) -> None:
    """Draw a sharp geometric 8-point nautical Compass Rose using canvas paths."""
    c.saveState()
    c.translate(cx, cy)
    c.setStrokeAlpha(alpha)
    c.setFillAlpha(alpha)

    # Outer precision rings
    c.setStrokeColor(ring_color)
    c.setLineWidth(1.0)
    c.circle(0, 0, radius, stroke=1, fill=0)
    c.setLineWidth(0.5)
    c.circle(0, 0, radius * 0.84, stroke=1, fill=0)

    # Degree ticks around perimeter
    import math

    for deg in range(0, 360, 15):
        rad = math.radians(deg)
        r_in = radius * (0.84 if deg % 45 == 0 else 0.91)
        c.line(
            math.cos(rad) * r_in,
            math.sin(rad) * r_in,
            math.cos(rad) * radius,
            math.sin(rad) * radius,
        )

    # Minor diagonal points (NE, NW, SE, SW)
    diag_r = radius * 0.62
    inner_r = radius * 0.16
    for angle in (45, 135, 225, 315):
        a = math.radians(angle)
        a_l = math.radians(angle + 22)
        a_r = math.radians(angle - 22)
        p = c.beginPath()
        p.moveTo(0, 0)
        p.lineTo(math.cos(a_l) * inner_r, math.sin(a_l) * inner_r)
        p.lineTo(math.cos(a) * diag_r, math.sin(a) * diag_r)
        p.lineTo(math.cos(a_r) * inner_r, math.sin(a_r) * inner_r)
        p.close()
        c.setFillColor(ring_color)
        c.drawPath(p, stroke=0, fill=1)

    # Major cardinal points (N, E, S, W) split into light/shaded facets
    card_r = radius * 0.92
    for idx, angle in enumerate((90, 0, 270, 180)):
        a = math.radians(angle)
        a_l = math.radians(angle + 20)
        a_r = math.radians(angle - 20)
        # Left facet
        pl = c.beginPath()
        pl.moveTo(0, 0)
        pl.lineTo(math.cos(a_l) * inner_r, math.sin(a_l) * inner_r)
        pl.lineTo(math.cos(a) * card_r, math.sin(a) * card_r)
        pl.close()
        c.setFillColor(accent_color if idx == 0 else WHITE)
        c.drawPath(pl, stroke=0, fill=1)

        # Right facet
        pr = c.beginPath()
        pr.moveTo(0, 0)
        pr.lineTo(math.cos(a) * card_r, math.sin(a) * card_r)
        pr.lineTo(math.cos(a_r) * inner_r, math.sin(a_r) * inner_r)
        pr.close()
        c.setFillColor(CRIMSON if idx == 0 else ring_color)
        c.drawPath(pr, stroke=0, fill=1)

    # Center pivot
    c.setFillColor(ABYSS_NAVY)
    c.circle(0, 0, radius * 0.08, stroke=0, fill=1)
    c.setFillColor(WHITE)
    c.circle(0, 0, radius * 0.04, stroke=0, fill=1)
    c.restoreState()


# ---------------------------------------------------------------------------
# Cover Page & Running Interior Page Templates
# ---------------------------------------------------------------------------
def draw_cover_background(c: canvas.Canvas, doc) -> None:
    """Render full-bleed Abyss Navy cover with bathymetric contours and vector mark."""
    c.saveState()

    # Full-bleed Abyss Navy background
    c.setFillColor(ABYSS_NAVY)
    c.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)

    # Subtle navigational chart grid
    c.setStrokeColor(BRIDGE_SLATE_LIGHT)
    c.setStrokeAlpha(0.35)
    c.setLineWidth(0.5)
    for gx in range(48, int(PAGE_W), 64):
        c.line(gx, 0, gx, PAGE_H)
    for gy in range(48, int(PAGE_H), 64):
        c.line(0, gy, PAGE_W, gy)

    # Layered Bathymetric Contour Curves (Lower & Right Nautical Swell)
    contour_specs = [
        (0, 290, 180, 355, 390, 220, 612, 310, BRIDGE_SLATE, 0.95, 1.4),
        (0, 240, 160, 310, 410, 165, 612, 265, BRIDGE_SLATE_LIGHT, 0.55, 1.1),
        (0, 190, 210, 255, 430, 115, 612, 215, CERULEAN, 0.25, 1.0),
        (0, 140, 195, 210, 420, 75, 612, 165, BRIDGE_SLATE_LIGHT, 0.50, 0.9),
        (0, 95, 230, 155, 445, 35, 612, 115, CERULEAN, 0.18, 0.8),
        (260, 792, 360, 690, 480, 710, 612, 620, BRIDGE_SLATE_LIGHT, 0.45, 1.0),
        (320, 792, 415, 715, 515, 735, 612, 665, CERULEAN, 0.22, 0.9),
    ]
    for x0, y0, cx1, cy1, cx2, cy2, x1, y1, col, alpha, lw in contour_specs:
        p = c.beginPath()
        p.moveTo(x0, y0)
        p.curveTo(cx1, cy1, cx2, cy2, x1, y1)
        c.setStrokeColor(col)
        c.setStrokeAlpha(alpha)
        c.setLineWidth(lw)
        c.drawPath(p, stroke=1, fill=0)

    # Top-left Crimson Bow Vertical Rule
    c.setStrokeAlpha(1.0)
    c.setFillAlpha(1.0)
    c.setFillColor(CRIMSON)
    c.rect(0, 0, 10, PAGE_H, stroke=0, fill=1)

    # Top Brand Lockup (Avante Bow Mark + Compass Rose)
    draw_avante_bow_mark(c, MARGIN_X, PAGE_H - 102, scale=0.46, dark_bg=True, with_wordmark=True)
    draw_compass_rose(c, PAGE_W - 86, PAGE_H - 78, radius=34, ring_color=CERULEAN, accent_color=CERULEAN, alpha=0.88)

    # Coordinate Telemetry Bar near top
    c.setStrokeColor(CERULEAN)
    c.setLineWidth(0.75)
    c.line(MARGIN_X, PAGE_H - 118, PAGE_W - MARGIN_X, PAGE_H - 118)
    c.setFillColor(WAKE_SILVER)
    c.setFont(FONT_BOLD, 8)
    c.drawString(MARGIN_X, PAGE_H - 133, "08°21'N 62°43'W  ·  PUERTO ORDAZ / ORINOCO — VENEZUELA")
    c.setFillColor(CERULEAN)
    c.drawRightString(PAGE_W - MARGIN_X, PAGE_H - 133, "CÓDIGO: AVANTE-PROP-2026-01  ·  DICIEMBRE 2026")

    # Crimson accent bar above Main Title
    c.setFillColor(CRIMSON)
    c.rect(MARGIN_X, PAGE_H - 210, 74, 4.5, stroke=0, fill=1)

    # Category Pill
    c.setFillColor(BRIDGE_SLATE_LIGHT)
    c.roundRect(MARGIN_X, PAGE_H - 242, 318, 22, 4, stroke=0, fill=1)
    c.setFillColor(WHITE)
    c.setFont(FONT_BOLD, 8.5)
    c.drawString(MARGIN_X + 10, PAGE_H - 234, "PROPUESTA EJECUTIVA Y COMERCIAL DE IMPLEMENTACIÓN")

    # Hero Title
    c.setFillColor(WHITE)
    c.setFont(FONT_BOLD, 31)
    c.drawString(MARGIN_X, PAGE_H - 290, "AVANTE CREW")
    c.setFillColor(CERULEAN)
    c.setFont(FONT_BOLD, 24)
    c.drawString(MARGIN_X, PAGE_H - 322, "CAST A NET & CHOOSE")

    # Subtitle
    c.setFillColor(WAKE_SILVER)
    c.setFont(FONT_REG, 13.5)
    c.drawString(MARGIN_X, PAGE_H - 356, "Plataforma Integral de Reclutamiento, Cumplimiento INEA/STCW")
    c.drawString(MARGIN_X, PAGE_H - 375, "y Gestión de Tripulaciones Marítimas")

    # Executive Value Box
    box_y = PAGE_H - 472
    c.setFillColor(BRIDGE_SLATE)
    c.roundRect(MARGIN_X, box_y, CONTENT_W, 74, 6, stroke=0, fill=1)
    c.setFillColor(CERULEAN)
    c.rect(MARGIN_X, box_y, 5, 74, stroke=0, fill=1)
    c.setFillColor(WHITE)
    c.setFont(FONT_BOLD, 10.5)
    c.drawString(MARGIN_X + 18, box_y + 51, "TESIS OPERATIVA — LANZAR RED, LEER Y ELEGIR")
    c.setFillColor(WAKE_SILVER)
    c.setFont(FONT_REG, 9.8)
    c.drawString(
        MARGIN_X + 18,
        box_y + 33,
        "Continuidad operativa sin interrupciones para la flota administrada por AVANTE:",
    )
    c.drawString(
        MARGIN_X + 18,
        box_y + 18,
        "de semanas de búsqueda manual y riesgo de off-hire a ternas certificadas en minutos.",
    )

    # Bottom Metadata Card
    meta_y = 66
    c.setFillColor(BRIDGE_SLATE)
    c.setStrokeColor(CERULEAN)
    c.setLineWidth(0.75)
    c.roundRect(MARGIN_X, meta_y, CONTENT_W, 134, 6, stroke=1, fill=1)

    c.setFillColor(CERULEAN)
    c.setFont(FONT_BOLD, 8.5)
    c.drawString(MARGIN_X + 18, meta_y + 112, "PREPARADO EXCLUSIVAMENTE PARA")
    c.setFillColor(WHITE)
    c.setFont(FONT_BOLD, 14)
    c.drawString(MARGIN_X + 18, meta_y + 92, "AVANTE Bureau Shipping Corporación, C.A.")
    c.setFillColor(WAKE_SILVER)
    c.setFont(FONT_REG, 10)
    c.drawString(MARGIN_X + 18, meta_y + 74, "Atención: Anajulia  ·  Dirección de Operaciones y Manning")

    c.setStrokeColor(BRIDGE_SLATE_LIGHT)
    c.line(MARGIN_X + 18, meta_y + 58, MARGIN_X + CONTENT_W - 18, meta_y + 58)

    # 3-column footer grid inside card
    cols = [
        ("DOCUMENTO", "AVANTE-PROP-2026-01"),
        ("FECHA DE EMISIÓN", "Diciembre 2026"),
        ("ALCANCE / COBERTURA", "Flota Nacional e Internacional · PWA + API"),
    ]
    col_x = MARGIN_X + 18
    for idx, (lbl, val) in enumerate(cols):
        cx = col_x + idx * 168
        c.setFillColor(CERULEAN)
        c.setFont(FONT_BOLD, 7.5)
        c.drawString(cx, meta_y + 40, lbl)
        c.setFillColor(WHITE)
        c.setFont(FONT_BOLD, 9.2)
        c.drawString(cx, meta_y + 24, val)

    # Bottom confidentiality strip
    c.setFillColor(STEEL_GREY)
    c.setFont(FONT_REG, 7.3)
    c.drawString(
        MARGIN_X,
        32,
        "CONFIDENCIAL · PROPUESTA TÉCNICA Y ECONÓMICA · PROPIEDAD INTELECTUAL 100% TRANSFERIBLE A AVANTE",
    )
    c.setFillColor(CRIMSON)
    c.setFont(FONT_BOLD, 8)
    c.drawRightString(PAGE_W - MARGIN_X, 32, "GO AVANTE FULL AHEAD")

    c.restoreState()


def draw_interior_chrome(c: canvas.Canvas, doc) -> None:
    """Render running executive header & footer on interior pages (2..11)."""
    c.saveState()
    page_num = c.getPageNumber()
    section_title = SECTION_TITLES.get(page_num, "AVANTE Crew · Propuesta Ejecutiva")

    # Small Avante Bow-Wave mark top-left
    draw_avante_bow_mark(c, MARGIN_X, PAGE_H - 41, scale=0.165, dark_bg=False, with_wordmark=False)

    # Header titles
    c.setFillColor(ABYSS_NAVY)
    c.setFont(FONT_BOLD, 8.5)
    c.drawString(MARGIN_X + 32, PAGE_H - 32, "AVANTE CREW")
    c.setFillColor(STEEL_GREY)
    c.setFont(FONT_REG, 8)
    c.drawString(MARGIN_X + 96, PAGE_H - 32, "·  Propuesta Ejecutiva 2026")

    c.setFillColor(CERULEAN)
    c.setFont(FONT_BOLD, 8.5)
    c.drawRightString(PAGE_W - MARGIN_X, PAGE_H - 32, section_title)

    # Header accent rule: short crimson segment + cerulean + subtle line
    rule_y = PAGE_H - 44
    c.setStrokeColor(BORDER_SUBTLE)
    c.setLineWidth(0.75)
    c.line(MARGIN_X, rule_y, PAGE_W - MARGIN_X, rule_y)
    c.setStrokeColor(CRIMSON)
    c.setLineWidth(2.0)
    c.line(MARGIN_X, rule_y, MARGIN_X + 42, rule_y)
    c.setStrokeColor(CERULEAN)
    c.line(MARGIN_X + 44, rule_y, MARGIN_X + 120, rule_y)

    # Footer rule & confidentiality notice
    foot_y = 36
    c.setStrokeColor(BORDER_SUBTLE)
    c.setLineWidth(0.75)
    c.line(MARGIN_X, foot_y, PAGE_W - MARGIN_X, foot_y)

    c.setFillColor(INK_MUTED)
    c.setFont(FONT_REG, 7.8)
    c.drawString(
        MARGIN_X,
        22,
        "Confidencial · AVANTE Bureau Shipping Corporación, C.A. · Documento AVANTE-PROP-2026-01",
    )

    c.restoreState()


class NumberedCanvas(canvas.Canvas):
    """Canvas subclass that stamps exact 'Página X de Y' onto interior pages."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_page_total(total_pages)
            super().showPage()
        super().save()

    def _draw_page_total(self, total_pages: int) -> None:
        page_num = self._pageNumber
        if page_num <= 1:
            return
        self.saveState()
        self.setFillColor(ABYSS_NAVY)
        self.setFont(FONT_BOLD, 8)
        self.drawRightString(PAGE_W - MARGIN_X, 22, f"Página {page_num} de {total_pages}")
        self.restoreState()


# ---------------------------------------------------------------------------
# Typography & Reusable UI Flowables
# ---------------------------------------------------------------------------
def build_styles() -> dict[str, ParagraphStyle]:
    """Create crisp executive paragraph styles."""
    base = getSampleStyleSheet()
    return {
        "kicker": ParagraphStyle(
            "Kicker",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=8.5,
            leading=11,
            textColor=CRIMSON,
            spaceAfter=3,
        ),
        "h1": ParagraphStyle(
            "H1",
            parent=base["Heading1"],
            fontName=FONT_BOLD,
            fontSize=17.5,
            leading=22,
            textColor=ABYSS_NAVY,
            spaceAfter=6,
        ),
        "h2": ParagraphStyle(
            "H2",
            parent=base["Heading2"],
            fontName=FONT_BOLD,
            fontSize=11.5,
            leading=15,
            textColor=BRIDGE_SLATE,
            spaceBefore=6,
            spaceAfter=4,
        ),
        "lead": ParagraphStyle(
            "Lead",
            parent=base["Normal"],
            fontName=FONT_REG,
            fontSize=9.8,
            leading=14,
            textColor=INK_BODY,
            spaceAfter=8,
        ),
        "body": ParagraphStyle(
            "Body",
            parent=base["Normal"],
            fontName=FONT_REG,
            fontSize=8.9,
            leading=12.6,
            textColor=INK_BODY,
            spaceAfter=4,
        ),
        "body_sm": ParagraphStyle(
            "BodySm",
            parent=base["Normal"],
            fontName=FONT_REG,
            fontSize=8.1,
            leading=11.2,
            textColor=INK_BODY,
        ),
        "body_white": ParagraphStyle(
            "BodyWhite",
            parent=base["Normal"],
            fontName=FONT_REG,
            fontSize=8.6,
            leading=12.2,
            textColor=WAKE_SILVER,
        ),
        "card_title": ParagraphStyle(
            "CardTitle",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=9.4,
            leading=12.5,
            textColor=ABYSS_NAVY,
            spaceAfter=3,
        ),
        "card_title_white": ParagraphStyle(
            "CardTitleWhite",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=9.6,
            leading=13,
            textColor=WHITE,
            spaceAfter=3,
        ),
        "th": ParagraphStyle(
            "TH",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=8.0,
            leading=10.5,
            textColor=WHITE,
        ),
        "td": ParagraphStyle(
            "TD",
            parent=base["Normal"],
            fontName=FONT_REG,
            fontSize=8.0,
            leading=10.8,
            textColor=INK_BODY,
        ),
        "td_bold": ParagraphStyle(
            "TDBold",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=8.0,
            leading=10.8,
            textColor=ABYSS_NAVY,
        ),
        "td_right": ParagraphStyle(
            "TDRight",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=8.0,
            leading=10.8,
            textColor=ABYSS_NAVY,
            alignment=TA_RIGHT,
        ),
        "kpi_val": ParagraphStyle(
            "KPIVal",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=16.5,
            leading=20,
            textColor=ABYSS_NAVY,
            spaceAfter=2,
        ),
        "kpi_lbl": ParagraphStyle(
            "KPILbl",
            parent=base["Normal"],
            fontName=FONT_BOLD,
            fontSize=7.8,
            leading=10,
            textColor=CERULEAN,
            spaceAfter=2,
        ),
        "kpi_desc": ParagraphStyle(
            "KPIDesc",
            parent=base["Normal"],
            fontName=FONT_REG,
            fontSize=7.6,
            leading=10,
            textColor=INK_MUTED,
        ),
    }


def section_header(kicker: str, title: str, lead: str, S: dict) -> list:
    """Standardized executive page header block."""
    return [
        Paragraph(kicker, S["kicker"]),
        Paragraph(title, S["h1"]),
        Paragraph(lead, S["lead"]),
    ]


def make_callout(
    title: str,
    body: str,
    S: dict,
    bg: colors.Color = CHART_TINT,
    accent: colors.Color = CERULEAN,
    dark: bool = False,
) -> Table:
    """Create a crisp left-accented executive callout card."""
    t_style = S["card_title_white"] if dark else S["card_title"]
    b_style = S["body_white"] if dark else S["body_sm"]
    content = [[Paragraph(title, t_style)], [Paragraph(body, b_style)]]
    tbl = Table(content, colWidths=[CONTENT_W])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), bg),
                ("LINEBEFORE", (0, 0), (0, -1), 4, accent),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ("TOPPADDING", (0, 0), (0, 0), 8),
                ("BOTTOMPADDING", (0, 0), (0, 0), 2),
                ("TOPPADDING", (0, 1), (0, 1), 0),
                ("BOTTOMPADDING", (0, 1), (0, 1), 8),
            ]
        )
    )
    return tbl


def make_kpi_row(items: list[tuple[str, str, str, colors.Color]], S: dict) -> Table:
    """Build asymmetric 4-column KPI callout row with colored top accents."""
    col_w = (CONTENT_W - 18) / 4.0
    widths = [col_w, 6, col_w, 6, col_w, 6, col_w]
    row = []
    ts_cmds = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ]
    for idx, (val, lbl, desc, top_col) in enumerate(items):
        c_idx = idx * 2
        card = Table(
            [
                [Paragraph(lbl, S["kpi_lbl"])],
                [Paragraph(val, S["kpi_val"])],
                [Paragraph(desc, S["kpi_desc"])],
            ],
            colWidths=[col_w],
        )
        card.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), CHART_TINT),
                    ("LINEABOVE", (0, 0), (-1, 0), 3, top_col),
                    ("BOX", (0, 0), (-1, -1), 0.5, BORDER_SUBTLE),
                    ("LEFTPADDING", (0, 0), (-1, -1), 9),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                    ("TOPPADDING", (0, 0), (0, 0), 7),
                    ("BOTTOMPADDING", (0, -1), (-1, -1), 7),
                    ("TOPPADDING", (0, 1), (0, -1), 1),
                    ("BOTTOMPADDING", (0, 0), (0, -2), 1),
                ]
            )
        )
        row.append(card)
        if idx < 3:
            row.append("")
    outer = Table([row], colWidths=widths)
    outer.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    return outer


def style_exec_table(
    data: list[list],
    col_widths: list[float],
    header_bg: colors.Color = ABYSS_NAVY,
    highlight_last: bool = False,
) -> Table:
    """Apply consistent executive table styling with alternating tint rows."""
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), header_bg),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ("LINEBELOW", (0, 0), (-1, 0), 1.5, CERULEAN),
        ("GRID", (0, 0), (-1, -1), 0.4, BORDER_SUBTLE),
    ]
    for r in range(1, len(data)):
        if r % 2 == 0:
            cmds.append(("BACKGROUND", (0, r), (-1, r), CHART_TINT))
        else:
            cmds.append(("BACKGROUND", (0, r), (-1, r), WHITE))
    if highlight_last and len(data) > 1:
        last = len(data) - 1
        cmds.append(("BACKGROUND", (0, last), (-1, last), CERULEAN_SOFT))
        cmds.append(("LINEABOVE", (0, last), (-1, last), 1.2, CERULEAN))
    tbl.setStyle(TableStyle(cmds))
    return tbl


# ---------------------------------------------------------------------------
# 3 Custom Vector Diagrams (ReportLab Drawing)
# ---------------------------------------------------------------------------
def build_architecture_diagram() -> Drawing:
    """Vector Diagram #1: Full-stack System Architecture (PWA -> Express 5 -> Engines -> DB)."""
    w, h = CONTENT_W, 212
    d = Drawing(w, h)

    # Outer frame
    d.add(Rect(0, 0, w, h, fillColor=CHART_TINT, strokeColor=BORDER_SUBTLE, strokeWidth=0.8, rx=6, ry=6))
    d.add(String(12, h - 16, "ARQUITECTURA TÉCNICA AVANTE CREW · FLUJO DE EXTREMOS Y MOTORES DE DOMINIO",
                 fontName=FONT_BOLD, fontSize=8.2, fillColor=ABYSS_NAVY))

    def draw_box(x, y, bw, bh, title, sub1, sub2, fill=WHITE, border=CERULEAN, title_col=ABYSS_NAVY):
        d.add(Rect(x, y, bw, bh, fillColor=fill, strokeColor=border, strokeWidth=1.1, rx=4, ry=4))
        d.add(Rect(x, y + bh - 4, bw, 4, fillColor=border, strokeColor=None))
        d.add(String(x + 7, y + bh - 16, title, fontName=FONT_BOLD, fontSize=7.6, fillColor=title_col))
        d.add(String(x + 7, y + bh - 28, sub1, fontName=FONT_REG, fontSize=6.8, fillColor=INK_BODY))
        if sub2:
            d.add(String(x + 7, y + bh - 38, sub2, fontName=FONT_REG, fontSize=6.6, fillColor=INK_MUTED))

    def draw_arrow(x1, y1, x2, y2, col=CERULEAN):
        d.add(Line(x1, y1, x2, y2, strokeColor=col, strokeWidth=1.3))
        if x2 > x1:  # rightward
            d.add(Polygon([x2, y2, x2 - 5, y2 + 3, x2 - 5, y2 - 3], fillColor=col, strokeColor=None))
        elif y2 < y1:  # downward
            d.add(Polygon([x2, y2, x2 - 3, y2 + 5, x2 + 3, y2 + 5], fillColor=col, strokeColor=None))

    # Column 1: Clients (x=12..126)
    draw_box(12, 118, 114, 62, "Móvil PWA (Puerto)", "HTML5 + CSS3 Modular", "Service Worker + Offline", WHITE, CERULEAN)
    draw_box(12, 34, 114, 62, "PC Puente / Escritorio", "ES6 Nativo sin bloat", "Carga rápida satelital", WHITE, ABYSS_NAVY)

    # Column 2: Express 5 API & Security (x=148..258)
    d.add(Rect(148, 34, 112, 146, fillColor=ABYSS_NAVY, strokeColor=ABYSS_NAVY, rx=5, ry=5))
    d.add(Rect(148, 174, 112, 6, fillColor=CRIMSON, strokeColor=None))
    d.add(String(156, 160, "Express 5.1.0 API", fontName=FONT_BOLD, fontSize=8.3, fillColor=WHITE))
    d.add(String(156, 147, "Node.js 24 LTS (ESM)", fontName=FONT_REG, fontSize=7.0, fillColor=WAKE_SILVER))
    mw_items = [
        "• Auth HMAC-SHA256",
        "• Rate Limiter HTTP",
        "• Validación Esquemas",
        "• Carga Segura Multer",
        "• RBAC Marino/Reclut.",
    ]
    for i, txt in enumerate(mw_items):
        d.add(Rect(155, 120 - i * 19, 98, 15, fillColor=BRIDGE_SLATE_LIGHT, strokeColor=CERULEAN, strokeWidth=0.5, rx=2, ry=2))
        d.add(String(160, 124 - i * 19, txt, fontName=FONT_REG, fontSize=6.7, fillColor=WHITE))

    draw_arrow(126, 149, 147, 140, CERULEAN)
    draw_arrow(126, 65, 147, 74, ABYSS_NAVY)

    # Column 3: Core Domain Engines (x=282..394)
    engines = [
        ("Motor Cast a Net", "Scoring 0-100 + Comparador", "WhatsApp 1-clic + Kanban", CERULEAN),
        ("Matriz INEA / STCW", "Reglas por Rango y Buque", "Semáforo Ready-to-Board", EMERALD),
        ("Parser CV Local", "PDF / DOCX (adm-zip)", "Estandariza códigos OMI", AMBER),
        ("Generador PDFKit", "CV Corporativo ES / EN", "Sin marcas de agua", ABYSS_NAVY),
    ]
    for idx, (t, s1, s2, col) in enumerate(engines):
        ey = 144 - idx * 38
        draw_box(282, ey, 114, 34, t, s1, s2, WHITE, col)
        draw_arrow(260, ey + 17, 281, ey + 17, col)

    # Column 4: Data & Optional AI (x=416..504)
    draw_box(416, 102, 88, 78, "Persistencia", "SQLite WAL (Piloto)", "→ PostgreSQL Prod.", EMERALD_SOFT, EMERALD)
    draw_box(416, 34, 88, 54, "Conector Opcional", "IA Gemini / OpenAI", "OCR Escaneos (F2)", AMBER_SOFT, AMBER)

    draw_arrow(396, 152, 415, 146, EMERALD)
    draw_arrow(396, 118, 415, 126, EMERALD)
    draw_arrow(396, 78, 415, 66, AMBER)

    d.add(String(12, 12, "Cero deuda técnica: JS ES Modules puro · Sin costos por token en operación base · Migración limpia a PostgreSQL multi-sede.",
                 fontName=FONT_ITALIC, fontSize=7.0, fillColor=INK_MUTED))
    return d


def build_tco_chart() -> Drawing:
    """Vector Diagram #2: 3-Year Cumulative TCO Bar Chart (Foreign Maritime SaaS vs AVANTE Crew)."""
    w, h = CONTENT_W, 206
    d = Drawing(w, h)

    d.add(Rect(0, 0, w, h, fillColor=CHART_TINT, strokeColor=BORDER_SUBTLE, strokeWidth=0.8, rx=6, ry=6))
    d.add(String(14, h - 17, "COMPARATIVA TCO ACUMULADO A 3 AÑOS (USD) — FLOTA DE REFERENCIA 8 A 10 BUQUES",
                 fontName=FONT_BOLD, fontSize=8.3, fillColor=ABYSS_NAVY))

    # Legend top right
    legend = [
        ("SaaS Marítimo (10 buques, ~$350/mes)", CRIMSON, 14),
        ("SaaS Marítimo (8 buques, ~$350/mes)", AMBER, 194),
        ("AVANTE Crew Propia (Fase 1 + OPEX)", EMERALD, 370),
    ]
    for lbl, col, lx in legend:
        d.add(Rect(lx, h - 33, 9, 9, fillColor=col, strokeColor=None, rx=1.5, ry=1.5))
        d.add(String(lx + 13, h - 31.5, lbl, fontName=FONT_REG, fontSize=6.9, fillColor=INK_BODY))

    # Plot area
    px0, py0 = 58, 34
    pw, ph = 434, 122
    max_val = 135000.0

    # Grid lines & Y ticks
    for val in (0, 30000, 60000, 90000, 120000):
        gy = py0 + (val / max_val) * ph
        d.add(Line(px0, gy, px0 + pw, gy, strokeColor=BORDER_SUBTLE, strokeWidth=0.6))
        lbl = f"${val // 1000}k" if val > 0 else "$0"
        d.add(String(px0 - 28, gy - 2.5, lbl, fontName=FONT_REG, fontSize=7.0, fillColor=INK_MUTED))

    d.add(Line(px0, py0, px0, py0 + ph, strokeColor=INK_MUTED, strokeWidth=0.8))
    d.add(Line(px0, py0, px0 + pw, py0, strokeColor=INK_MUTED, strokeWidth=0.8))

    groups = [
        ("AÑO 1 (12 meses)", [(42000, CRIMSON, "$42.0k"), (33600, AMBER, "$33.6k"), (10940, EMERALD, "$10.9k")]),
        ("AÑO 2 (24 meses)", [(84000, CRIMSON, "$84.0k"), (67200, AMBER, "$67.2k"), (12080, EMERALD, "$12.1k")]),
        ("AÑO 3 (36 meses)", [(126000, CRIMSON, "$126.0k"), (100800, AMBER, "$100.8k"), (13220, EMERALD, "$13.2k")]),
    ]

    grp_w = pw / 3.0
    bar_w = 28
    gap = 10
    for g_idx, (g_lbl, bars) in enumerate(groups):
        gx_center = px0 + grp_w * (g_idx + 0.5)
        start_x = gx_center - (3 * bar_w + 2 * gap) / 2.0
        d.add(String(gx_center - 32, py0 - 13, g_lbl, fontName=FONT_BOLD, fontSize=7.6, fillColor=ABYSS_NAVY))
        for b_idx, (val, col, txt) in enumerate(bars):
            bx = start_x + b_idx * (bar_w + gap)
            bh = (val / max_val) * ph
            d.add(Rect(bx, py0, bar_w, bh, fillColor=col, strokeColor=None, rx=2, ry=2))
            d.add(String(bx + 1, py0 + bh + 3.5, txt, fontName=FONT_BOLD, fontSize=6.8, fillColor=INK_DARK))

    # Savings Callout Badge inside chart upper-left (clear of Año 2 bar)
    d.add(Rect(px0 + 4, py0 + ph - 30, 158, 28, fillColor=ABYSS_NAVY, strokeColor=CERULEAN, strokeWidth=1, rx=4, ry=4))
    d.add(String(px0 + 10, py0 + ph - 14, "AHORRO 3 AÑOS: $87.5k – $112.8k USD",
                 fontName=FONT_BOLD, fontSize=6.8, fillColor=WHITE))
    d.add(String(px0 + 10, py0 + ph - 24, "100% código fuente y datos propiedad AVANTE",
                 fontName=FONT_REG, fontSize=6.2, fillColor=WAKE_SILVER))

    d.add(String(14, 9, "Base AVANTE Crew: Fase 1 ($9,800) + OPEX Cloud promedio ($95/mes = $1,140/año). SaaS: alquiler sin propiedad.",
                 fontName=FONT_ITALIC, fontSize=6.8, fillColor=INK_MUTED))
    return d


def build_gantt_chart() -> Drawing:
    """Vector Diagram #3: Visual Gantt Implementation Timeline (Weeks 1-8 + Optional Phase 2)."""
    w, h = CONTENT_W, 208
    d = Drawing(w, h)

    d.add(Rect(0, 0, w, h, fillColor=CHART_TINT, strokeColor=BORDER_SUBTLE, strokeWidth=0.8, rx=6, ry=6))
    d.add(String(12, h - 17, "CRONOGRAMA VISUAL DE IMPLEMENTACIÓN — FASE 1 PRODUCCIÓN (8 SEMANAS) Y EXPANSIÓN",
                 fontName=FONT_BOLD, fontSize=8.2, fillColor=ABYSS_NAVY))

    label_w = 186
    cols = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "M3-M4", "M5-M6"]
    grid_x = 12 + label_w
    grid_w = w - grid_x - 12
    col_w = grid_w / len(cols)
    top_y = h - 38
    row_h = 23

    # Column Headers
    for i, cname in enumerate(cols):
        cx = grid_x + i * col_w
        bg = BRIDGE_SLATE if i < 8 else STEEL_GREY
        d.add(Rect(cx + 1, top_y, col_w - 2, 16, fillColor=bg, strokeColor=None, rx=2, ry=2))
        d.add(String(cx + col_w / 2.0, top_y + 4.5, cname, fontName=FONT_BOLD, fontSize=6.8, fillColor=WHITE, textAnchor="middle"))

    tasks = [
        ("1. Levantamiento INEA/STCW & UI", 0, 2, CERULEAN, "S1–S2"),
        ("2. API Express 5, HMAC & PostgreSQL", 1, 3, ABYSS_NAVY, "S2–S4"),
        ("3. Cast a Net, Flota & Relevos AVANTE", 2, 3, CERULEAN, "S3–S5"),
        ("4. Portal Marino, Parser CV, PDF & PWA", 4, 2, EMERALD, "S5–S6"),
        ("5. Carga Data Real, QA & Go-Live Prod.", 6, 2, CRIMSON, "S7–S8"),
        ("6. Fase 2 Opcional (OCR IA, WhatsApp, BI)", 8, 2, AMBER, "Mes 3–6"),
    ]

    for idx, (tname, start_c, span_c, col, tag) in enumerate(tasks):
        ry = top_y - (idx + 1) * row_h - 4
        # Alternating row bg
        if idx % 2 == 0:
            d.add(Rect(10, ry - 2, w - 20, row_h - 2, fillColor=WHITE, strokeColor=None, rx=2, ry=2))
        # Vertical grid separators
        for c_i in range(len(cols) + 1):
            vx = grid_x + c_i * col_w
            d.add(Line(vx, ry - 2, vx, ry + row_h - 4, strokeColor=BORDER_SUBTLE, strokeWidth=0.5))

        d.add(String(14, ry + 5.5, tname, fontName=FONT_BOLD, fontSize=7.2, fillColor=INK_DARK))

        bx = grid_x + start_c * col_w + 3
        bw = span_c * col_w - 6
        d.add(Rect(bx, ry + 2.5, bw, 13, fillColor=col, strokeColor=None, rx=3, ry=3))
        d.add(String(bx + 5, ry + 6, tag, fontName=FONT_BOLD, fontSize=6.5, fillColor=WHITE))

        # Milestone diamond at bar end
        mx = bx + bw
        my = ry + 9
        d.add(Polygon([mx, my + 4.5, mx + 4.5, my, mx, my - 4.5, mx - 4.5, my],
                      fillColor=ABYSS_NAVY, strokeColor=WHITE, strokeWidth=0.6))

    d.add(String(12, 10, "Hitos críticos: S1 Kick-off & Staging · S5 Validación Matriz INEA/STCW · S8 Salida a Producción y Capacitación.",
                 fontName=FONT_ITALIC, fontSize=7.0, fillColor=INK_MUTED))
    return d


# ---------------------------------------------------------------------------
# 11-Page Executive Content Builder
# ---------------------------------------------------------------------------
def build_story(S: dict) -> list:
    """Assemble the exact 11-page executive document story."""
    story = []

    # =========================================================================
    # PAGE 1: Full-Bleed Abyss Navy Cover (drawn by Cover PageTemplate onPage)
    # =========================================================================
    story.append(Spacer(1, 1))
    story.append(NextPageTemplate("Interior"))
    story.append(PageBreak())

    # =========================================================================
    # PAGE 2: Resumen Ejecutivo & Propuesta de Valor
    # =========================================================================
    story.extend(
        section_header(
            "01 · RESUMEN EJECUTIVO Y PROPUESTA DE VALOR",
            "Continuidad Operativa Total: «Cast a Net &amp; Choose»",
            "AVANTE Crew transforma la gestión de tripulaciones de AVANTE Bureau Shipping Corporación, C.A. "
            "desde procesos manuales fragmentados hacia un centro de comando marítimo unificado — reduciendo "
            "ciclos de armado de ternas y validación documental de semanas a minutos.",
            S,
        )
    )
    story.append(
        make_kpi_row(
            [
                ("< 5 min", "LANZAR RED (CAST A NET)", "Ranking ponderado 0–100 de marinos aptos y listos.", CERULEAN),
                ("100%", "TRAZABILIDAD INEA/STCW", "Semáforo automático por rango, tipo de buque y vigencia.", EMERALD),
                ("$0 USD", "CUOTAS POR MARINO/BUQUE", "Propiedad intelectual y código fuente 100% de AVANTE.", CRIMSON),
                ("6–8 Sem.", "SALIDA A PRODUCCIÓN", "Piloto funcional hoy + despliegue cloud empresarial.", AMBER),
            ],
            S,
        )
    )
    story.append(Spacer(1, 10))
    story.append(
        Paragraph(
            "¿Qué resuelve exactamente «Lanzar Red, Leer y Elegir» en Venezuela?",
            S["h2"],
        )
    )
    story.append(
        Paragraph(
            "En las operaciones portuarias de Puerto Ordaz / Orinoco, Puerto Cabello, La Guaira, Puerto La Cruz y "
            "Maracaibo, la disponibilidad de oficiales y marinería con documentación vigente define la puntualidad "
            "del zarpe. Hoy, la recepción de CVs por correo y WhatsApp, la verificación manual de vigencias INEA/OMI y "
            "el seguimiento de relevos en hojas de cálculo generan cuellos de botella críticos.",
            S["body"],
        )
    )
    story.append(Spacer(1, 4))

    before_after = [
        [
            Paragraph("Operación Tradicional (Riesgo Latente)", S["th"]),
            Paragraph("Con AVANTE Crew (Control Ejecutivo)", S["th"]),
        ],
        [
            Paragraph("• CVs en formatos dispares (PDF escaneado, Word, WhatsApp) que exigen lectura manual línea por línea.", S["td"]),
            Paragraph("• <b>Portal del Marino + Parser CV</b>: extrae datos, estandariza códigos OMI/STCW y genera CV PDF corporativo ES/EN.", S["td"]),
        ],
        [
            Paragraph("• Verificación tardía de Cédula de Marino, Refrendos INEA, Certificado Médico o cursos de tanquero.", S["td"]),
            Paragraph("• <b>Matriz Editable INEA/STCW</b>: define reglas obligatorias por cargo y buque, alertando vencimientos a 30/60/90 días.", S["td"]),
        ],
        [
            Paragraph("• Búsqueda reactiva de reemplazos cuando un tripulante ya está próximo a desembarcar.", S["td"]),
            Paragraph("• <b>Flota y Relevos + Cast a Net</b>: cuenta regresiva de relevo y vacante urgente en 1 clic con terna ordenada por puntaje.", S["td"]),
        ],
        [
            Paragraph("• Dependencia de software extranjero alquilado por buque/mes o planillas sin auditoría.", S["td"]),
            Paragraph("• <b>Activo Tecnológico Propio</b>: plataforma PC + Móvil PWA instalable, auditable y sin rentas por usuario.", S["td"]),
        ],
    ]
    story.append(style_exec_table(before_after, [CONTENT_W * 0.48, CONTENT_W * 0.52]))
    story.append(Spacer(1, 10))
    story.append(
        make_callout(
            "DIFERENCIADOR ESTRATÉGICO INMEDIATO",
            "A diferencia de un concepto teórico, AVANTE Crew ya cuenta con un núcleo funcional operativo "
            "listo para demostración en vivo (Puente Ejecutivo, Cast a Net, Comparador lado a lado, Matriz INEA/STCW y "
            "Portal del Marino), acortando drásticamente el tiempo y riesgo de llegada a producción.",
            S,
            bg=ABYSS_NAVY,
            accent=CRIMSON,
            dark=True,
        )
    )
    story.append(PageBreak())

    # =========================================================================
    # PAGE 3: El Costo Oculto de la Demora en Tripulación (Contexto Marítimo Real)
    # =========================================================================
    story.extend(
        section_header(
            "02 · EL COSTO OCULTO DE LA DEMORA EN TRIPULACIÓN",
            "Exposición Financiera (Off-Hire) y Complejidad Regulatoria",
            "En el negocio marítimo, el software de manning no es un gasto administrativo: es una póliza "
            "operativa contra la paralización del buque y las sanciones por incumplimiento documental.",
            S,
        )
    )
    story.append(Paragraph("Impacto Económico Directo por «Deficiency of Men» (Contratos NYPE)", S["h2"]))
    story.append(
        Paragraph(
            "Bajo contratos de fletamento estándar (ej. NYPE <i>Off-Hire Clause</i>), cualquier incapacidad del buque "
            "para operar por tripulación incompleta o certificados vencidos — denominada <i>deficiency of men</i> — "
            "suspende inmediatamente el devengo del flete mientras el armador u operador continúa asumiendo sus costos fijos:",
            S["body"],
        )
    )
    story.append(Spacer(1, 4))

    cost_table = [
        [
            Paragraph("Concepto de Exposición Marítima", S["th"]),
            Paragraph("Segmento / Escenario", S["th"]),
            Paragraph("Costo Diario Estimado", S["th"]),
            Paragraph("Impacto Operativo Real", S["th"]),
        ],
        [
            Paragraph("<b>OPEX Base Diario en Puerto / Fondeo</b>", S["td"]),
            Paragraph("Buque detenido sin operar", S["td"]),
            Paragraph("<b>$8,300+ USD/día</b>", S["td_right"]),
            Paragraph("Tripulación, P&amp;I / H&amp;M, lubricantes y gestión técnica siguen corriendo.", S["td"]),
        ],
        [
            Paragraph("<b>Demurrage / Lucro Cesante Medio</b>", S["td"]),
            Paragraph("Handysize / Tanquero MR", S["td"]),
            Paragraph("<b>$5,000 – $15,000 USD/día</b>", S["td_right"]),
            Paragraph("Pérdida directa de flete o penalidad portuaria por ventana perdida.", S["td"]),
        ],
        [
            Paragraph("<b>Demurrage / Lucro Cesante Mayor</b>", S["td"]),
            Paragraph("Tanqueros Mayores (Aframax+)", S["td"]),
            Paragraph("<b>$30,000 – $80,000+ USD/día</b>", S["td_right"]),
            Paragraph("Escalamiento severo en terminales petroleros y contratos spot.", S["td"]),
        ],
        [
            Paragraph("<b>Exposición Total por 1 Día de Demora</b>", S["td_bold"]),
            Paragraph("OPEX + Demurrage (Handysize/MR)", S["td_bold"]),
            Paragraph("<b>$13,300 – $23,300+ USD</b>", S["td_right"]),
            Paragraph("<b>Un único día detenido supera el costo total de la Fase 1.</b>", S["td_bold"]),
        ],
    ]
    story.append(style_exec_table(cost_table, [132, 118, 108, 158], highlight_last=True))
    story.append(Spacer(1, 10))

    story.append(Paragraph("El Reto Documental en Venezuela: Doble Cumplimiento INEA + OMI/STCW", S["h2"]))
    reg_table = [
        [
            Paragraph("Autoridad / Marco", S["th"]),
            Paragraph("Credenciales y Cursos Críticos Controlados por AVANTE Crew", S["th"]),
        ],
        [
            Paragraph("<b>INEA / SINEA</b><br/>(Autoridad Acuática Nacional)", S["td_bold"]),
            Paragraph(
                "• <b>Cédula de Marino</b> vigente y categoría acorde al arqueo/potencia.<br/>"
                "• <b>Refrendos de Títulos</b> de Cubierta y Máquinas emitidos bajo normativa venezolana.<br/>"
                "• <b>Certificado Médico Marítimo</b> (aptitud física/psicológica) con control estricto de expiración.<br/>"
                "• Libreta de Embarque, Pasaporte y Visas aplicables según ruta.",
                S["td"],
            ),
        ],
        [
            Paragraph("<b>OMI / STCW</b><br/>(Estándar Internacional)", S["td_bold"]),
            Paragraph(
                "• <b>Básicos obligatorios:</b> OMI <b>1.13</b> (Primeros Auxilios), <b>1.19</b> (Supervivencia en el Mar), "
                "<b>1.20</b> (Prevención y Lucha Contra Incendios), <b>1.21</b> (Seguridad Personal y Resp. Sociales), "
                "<b>1.38</b> (Conciencia de Protección / PBIP).<br/>"
                "• <b>Especializados de Flota:</b> Tanqueros <b>1.01–1.06</b> (Familiarización y Avanzado Petrolero/Quimiquero/Gasero), "
                "<b>1.30</b> (Oficial de Protección del Buque — SSO), <b>2.07</b> (Gestión de Recursos de Máquinas — ERM) y <b>GMDSS</b>.",
                S["td"],
            ),
        ],
    ]
    story.append(style_exec_table(reg_table, [145, CONTENT_W - 145], header_bg=BRIDGE_SLATE))
    story.append(Spacer(1, 10))
    story.append(
        make_callout(
            "ALERTA DE INSPECCIÓN PSC (PORT STATE CONTROL)",
            "Un solo curso OMI vencido o un refrendo INEA desactualizado en el expediente de embarque puede "
            "detonar una observación o detención PSC en puerto extranjero, activando off-hire inmediato y "
            "afectando la calificación de vetting ante clientes fletadores.",
            S,
            bg=CRIMSON_SOFT,
            accent=CRIMSON,
        )
    )
    story.append(PageBreak())

    # =========================================================================
    # PAGE 4: Comparativa Estratégica (Benchmarking Real)
    # =========================================================================
    story.extend(
        section_header(
            "03 · COMPARATIVA ESTRATÉGICA (BENCHMARKING REAL)",
            "SeaStride AI vs. ERPs Marítimos Extranjeros vs. AVANTE Crew",
            "Evaluamos el referente audiovisual presentado (SeaStride AI) y los principales SaaS internacionales "
            "de manning (Martide, COMPAS, Adonis, MariApps) frente a una plataforma diseñada a la medida de AVANTE.",
            S,
        )
    )

    bench_rows = [
        [
            Paragraph("Capacidad / Criterio", S["th"]),
            Paragraph("SeaStride AI<br/>(Video Referencia)", S["th"]),
            Paragraph("ERPs Extranjeros<br/>(Martide/COMPAS/Adonis)", S["th"]),
            Paragraph("AVANTE Crew<br/>(Propuesta Propia)", S["th"]),
        ],
        [
            Paragraph("<b>Centro de Comando Reclutamiento (Cast a Net)</b>", S["td_bold"]),
            Paragraph("Limitado: enfocado en el CV individual del marino.", S["td"]),
            Paragraph("Sí, con filtros estándar pero complejos de operar.", S["td"]),
            Paragraph("<b>Sí — Scoring 0–100</b> instantáneo por rango, mar y validez.", S["td"]),
        ],
        [
            Paragraph("<b>Comparador Lado a Lado («Leer y Elegir»)</b>", S["td_bold"]),
            Paragraph("No incluido.", S["td"]),
            Paragraph("Básico o requiere reportes exportados.", S["td"]),
            Paragraph("<b>Sí — Matriz comparativa</b> de 2–3 finalistas en una pantalla.", S["td"]),
        ],
        [
            Paragraph("<b>Embudo Kanban de Selección</b>", S["td_bold"]),
            Paragraph("No incluido.", S["td"]),
            Paragraph("Flujos rígidos tipo ERP corporativo.", S["td"]),
            Paragraph("<b>Sí — 6 etapas ágiles</b> (postulado → embarcado) + rating.", S["td"]),
        ],
        [
            Paragraph("<b>Flota y Alertas de Relevo en 1 Clic</b>", S["td_bold"]),
            Paragraph("No incluido.", S["td"]),
            Paragraph("Sí (módulo separado de alto costo).", S["td"]),
            Paragraph("<b>Sí — Integrado</b> con cuenta regresiva y vacante urgente.", S["td"]),
        ],
        [
            Paragraph("<b>Matriz Editable INEA / SINEA + OMI/STCW</b>", S["td_bold"]),
            Paragraph("Genérica internacional (sin INEA/SINEA).", S["td"]),
            Paragraph("Personalización costosa por consultoría.", S["td"]),
            Paragraph("<b>Sí — 100% editable</b> en vivo por cargo y tipo de buque.", S["td"]),
        ],
        [
            Paragraph("<b>Portal Marino (Carga CV + PDF ES/EN)</b>", S["td_bold"]),
            Paragraph("Sí (con costo IA por uso).", S["td"]),
            Paragraph("Portal básico; pocos generan PDF bilingüe.", S["td"]),
            Paragraph("<b>Sí — Parser local</b> sin costo/token + CV PDF limpio ES/EN.", S["td"]),
        ],
        [
            Paragraph("<b>Acceso PC + Celular (PWA Ligera)</b>", S["td_bold"]),
            Paragraph("Web estándar.", S["td"]),
            Paragraph("Interfaz pesada; lenta en red portuaria.", S["td"]),
            Paragraph("<b>Sí — PWA instalable</b> optimizada para redes lentas en Vzla.", S["td"]),
        ],
        [
            Paragraph("<b>Modelo Económico y Propiedad (IP)</b>", S["td_bold"]),
            Paragraph("SaaS externo / sin IP.", S["td"]),
            Paragraph("$300–$1,200/buque/mes en alquiler perpetuo.", S["td"]),
            Paragraph("<b>100% Propiedad AVANTE</b> · $0 por marino ni por buque.", S["td_bold"]),
        ],
    ]
    story.append(style_exec_table(bench_rows, [126, 114, 132, 144], highlight_last=True))
    story.append(Spacer(1, 10))

    # Two-column strategic takeaways
    c1 = Table(
        [
            [Paragraph("POR QUÉ SUPERA AL VIDEO (SEASTRIDE)", S["card_title"])],
            [
                Paragraph(
                    "SeaStride resuelve el lado del marino (armar un CV), pero no le da al reclutador "
                    "un puente de mando para <b>lanzar la red, comparar ternas, gestionar buques y controlar "
                    "reglas venezolanas INEA</b>. AVANTE Crew cubre ambos extremos de la mesa.",
                    S["body_sm"],
                )
            ],
        ],
        colWidths=[CONTENT_W * 0.485],
    )
    c1.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CERULEAN_SOFT),
                ("LINEABOVE", (0, 0), (-1, 0), 3, CERULEAN),
                ("PADDING", (0, 0), (-1, -1), 9),
            ]
        )
    )
    c2 = Table(
        [
            [Paragraph("RESPUESTA DIRECTA A ANAJULIA (MATRIZ VIVA)", S["card_title"])],
            [
                Paragraph(
                    "Responde exactamente a las dos preguntas operativas clave: <b>(1) dónde viven los "
                    "requisitos</b> (en una Matriz INEA/STCW editable por la empresa) y <b>(2) cómo se "
                    "validan</b> (cruce automático inmediato contra el perfil de cada marino).",
                    S["body_sm"],
                )
            ],
        ],
        colWidths=[CONTENT_W * 0.485],
    )
    c2.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), EMERALD_SOFT),
                ("LINEABOVE", (0, 0), (-1, 0), 3, EMERALD),
                ("PADDING", (0, 0), (-1, -1), 9),
            ]
        )
    )
    split_cards = Table([[c1, "", c2]], colWidths=[CONTENT_W * 0.485, CONTENT_W * 0.03, CONTENT_W * 0.485])
    split_cards.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    story.append(split_cards)
    story.append(PageBreak())

    # =========================================================================
    # PAGE 5: Arquitectura Funcional Completa (Los 6 Módulos)
    # =========================================================================
    story.extend(
        section_header(
            "04 · ARQUITECTURA FUNCIONAL COMPLETA",
            "Seis Módulos Integrados (Ya Construidos y Demostrables)",
            "Cada módulo refleja fielmente los endpoints documentados en API_CONTRACT.md, operando de forma "
            "sincronizada en PC de escritorio y teléfono móvil (PWA) con cambio rápido Español / Inglés.",
            S,
        )
    )

    modules = [
        (
            "1. PUENTE EJECUTIVO (Puente / Bridge)",
            "GET /api/dashboard/summary",
            "Tablero gerencial con KPIs en vivo: total de marinos, listos para embarcar (Ready-to-Board), "
            "personal embarcado, vacantes activas, documentos por vencer o vencidos, cuenta regresiva de "
            "próximos relevos y acceso directo a Lanzar Red.",
            CERULEAN,
        ),
        (
            "2. LANZAR RED &amp; COMPARADOR (Cast a Net &amp; Choose)",
            "GET /api/vacancies/:id/cast-net · POST /api/pipeline/compare",
            "Motor de matching ponderado (0–100) evaluando rango, cumplimiento documental, meses de mar, "
            "experiencia en tipo de buque, nivel de inglés y disponibilidad. Incluye comparador lado a lado "
            "(«Leer y Elegir») y contacto directo por WhatsApp en 1 clic.",
            CRIMSON,
        ),
        (
            "3. EMBUDO DE SELECCIÓN (Selección / Pipeline)",
            "GET / POST / PATCH /api/pipeline",
            "Tablero Kanban interactivo en 6 etapas: Postulado → Revisión Documental → Entrevista → "
            "Terna Final → Embarcado / Descartado. Permite calificación de 1 a 5 estrellas, agendamiento "
            "de entrevistas y bitácora de notas del reclutador.",
            ABYSS_NAVY,
        ),
        (
            "4. FLOTA Y RELEVOS (Flota / Fleet)",
            "GET / POST /api/vessels · /assign · /relief-vacancy",
            "Registro completo de buques administrados por AVANTE (IMO, bandera, tipo, DWT, potencia, puerto), "
            "tripulación asignada a bordo, contador de días hasta desembarque (daysToRelief) y creación en "
            "1 clic de vacante urgente de relevo.",
            EMERALD,
        ),
        (
            "5. MATRIZ EDITABLE INEA / STCW (Requisitos)",
            "GET /api/matrix · POST /api/matrix/rules &amp; /catalog",
            "Catálogo maestro de cursos y documentos (INEA/SINEA, OMI/STCW y políticas internas AVANTE). "
            "Permite definir obligatoriedad y vigencia en meses por cargo y tipo de buque, recalculando al "
            "instante el semáforo de cumplimiento de toda la base de marinos.",
            AMBER,
        ),
        (
            "6. PORTAL DEL MARINO (Portal Marino / Crew Portal)",
            "POST /api/crew/:id/parse-cv · GET /api/crew/:id/cv.pdf",
            "Autogestión del tripulante: carga de CV (PDF/DOCX/TXT) con extracción y estandarización automática "
            "a códigos OMI/STCW/INEA, constructor guiado en 8 pasos, matriz personal Ready-to-Board, descarga "
            "de CV PDF corporativo ES/EN sin marcas de agua y postulación a vacantes.",
            CERULEAN,
        ),
    ]

    grid_rows = []
    for i in range(0, len(modules), 2):
        row_cells = []
        for j in (0, 1):
            m_title, m_api, m_desc, m_col = modules[i + j]
            card = Table(
                [
                    [Paragraph(m_title, S["card_title"])],
                    [Paragraph(f"<font color='#007CA3'><b>API:</b></font> {m_api}", S["kpi_desc"])],
                    [Paragraph(m_desc, S["body_sm"])],
                ],
                colWidths=[CONTENT_W * 0.485],
            )
            card.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), CHART_TINT),
                        ("LINEABOVE", (0, 0), (-1, 0), 3, m_col),
                        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_SUBTLE),
                        ("LEFTPADDING", (0, 0), (-1, -1), 9),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                        ("TOPPADDING", (0, 0), (0, 0), 7),
                        ("BOTTOMPADDING", (0, -1), (-1, -1), 7),
                        ("TOPPADDING", (0, 1), (-1, -1), 2),
                        ("BOTTOMPADDING", (0, 0), (-1, -2), 2),
                    ]
                )
            )
            row_cells.append(card)
        grid_rows.append([row_cells[0], "", row_cells[1]])

    mod_grid = Table(
        grid_rows,
        colWidths=[CONTENT_W * 0.485, CONTENT_W * 0.03, CONTENT_W * 0.485],
    )
    mod_grid.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(mod_grid)

    story.append(
        make_callout(
            "EXPERIENCIA DE MARCA ÚNICA: CORTINA TIMÓN + MODOS DÍA / GUARDIA NOCTURNA",
            "Incluye cortina de entrada interactiva con timón náutico SVG (con opción de acceso directo para trabajo "
            "diario), barras laterales navales en escritorio, dock táctil inferior de 5 pestañas en celular y "
            "alternancia entre Carta Náutica (Día) y Guardia Nocturna.",
            S,
            bg=CERULEAN_SOFT,
            accent=ABYSS_NAVY,
        )
    )
    story.append(PageBreak())

    # =========================================================================
    # PAGE 6: Ingeniería y Stack Tecnológico (+ Diagrama Vectorial #1)
    # =========================================================================
    story.extend(
        section_header(
            "05 · INGENIERÍA Y STACK TECNOLÓGICO (SIN DEUDA TÉCNICA)",
            "Arquitectura Ligera, Determinista y Lista para Escalar",
            "Diseñada específicamente para la realidad operativa marítima: veloz en conexiones portuarias o "
            "satelitales de bajo ancho de banda, auditable y libre de dependencias frágiles.",
            S,
        )
    )
    story.append(build_architecture_diagram())
    story.append(Spacer(1, 10))

    tech_rows = [
        [
            Paragraph("Capa del Sistema", S["th"]),
            Paragraph("Tecnología Real Implementada", S["th"]),
            Paragraph("Ventaja Operativa y Financiera para AVANTE", S["th"]),
        ],
        [
            Paragraph("<b>Backend &amp; API</b>", S["td_bold"]),
            Paragraph("Node.js 24 LTS (JavaScript ES Modules puro, sin TypeScript innecesario) + <b>Express 5.1.0</b>", S["td"]),
            Paragraph("Código limpio, mantenible por cualquier ingeniero senior JS, sin pipelines complejos de compilación.", S["td"]),
        ],
        [
            Paragraph("<b>Seguridad &amp; Middlewares</b>", S["td_bold"]),
            Paragraph("Capa dedicada: cabeceras HTTP seguras, <i>rate limiting</i>, validación estricta, <b>HMAC-SHA256</b>, carga controlada (<b>Multer 2.0</b>)", S["td"]),
            Paragraph("Protección robusta contra accesos no autorizados, abuso de endpoints y archivos maliciosos.", S["td"]),
        ],
        [
            Paragraph("<b>Base de Datos</b>", S["td_bold"]),
            Paragraph("<b>SQLite en modo WAL</b> (piloto/arranque) → migración limpia a <b>PostgreSQL</b> multi-sede en producción", S["td"]),
            Paragraph("Cero fricción para demostraciones locales y alta concurrencia con backups diarios en la nube.", S["td"]),
        ],
        [
            Paragraph("<b>Frontend &amp; Móvil PWA</b>", S["td_bold"]),
            Paragraph("HTML5 + CSS3 Modular + JavaScript ES6 Nativo + <b>PWA (Service Worker + Manifest)</b>", S["td"]),
            Paragraph("Instalable en Android/iOS/PC sin pasar por App Stores; consumo mínimo de datos en puerto o a bordo.", S["td"]),
        ],
        [
            Paragraph("<b>Inteligencia Documental</b>", S["td_bold"]),
            Paragraph("Parser determinista local PDF/DOCX (<b>adm-zip</b>) + estandarización OMI/STCW + <b>PDFKit 0.16</b> + conector IA opcional", S["td"]),
            Paragraph("<b>$0 costo recurrente por token</b> en operación normal; listo para conectar Gemini/OpenAI si se desea OCR visual.", S["td"]),
        ],
    ]
    story.append(style_exec_table(tech_rows, [110, 198, 208]))
    story.append(PageBreak())

    # =========================================================================
    # PAGE 7: Presupuesto Real de Implementación (Mercado Venezuela / LatAm 2026)
    # =========================================================================
    story.extend(
        section_header(
            "06 · PRESUPUESTO REAL DE IMPLEMENTACIÓN (2026)",
            "Estructura de Inversión Transparente — Mercado Venezuela / LatAm",
            "Tarifario realista basado en ingeniería senior dedicada en Venezuela ($25–$45/h), frente a "
            "agencias nearshore LatAm ($35–$90/h, donde un MVP oscila entre $15k–$30k y una plataforma media $35k–$75k).",
            S,
        )
    )

    story.append(Paragraph("Opción A — Despliegue a Producción Fase 1 (Sistema Completo + Adaptación AVANTE · 6–8 Semanas)", S["h2"]))
    p1_rows = [
        [
            Paragraph("Partida de Ingeniería", S["th"]),
            Paragraph("Entregables Clave Incluidos", S["th"]),
            Paragraph("Inversión (USD)", S["th"]),
        ],
        [
            Paragraph("<b>1. Diseño UX/UI Corporativo &amp; PWA Móvil/PC</b>", S["td_bold"]),
            Paragraph("Identidad AVANTE oficial, modo Día/Guardia Nocturna, PWA instalable y responsividad total móvil/escritorio.", S["td"]),
            Paragraph("$1,800", S["td_right"]),
        ],
        [
            Paragraph("<b>2. Backend API, Seguridad, BD &amp; PostgreSQL</b>", S["td_bold"]),
            Paragraph("Express 5, autenticación HMAC-SHA256, roles RBAC, migración SQLite WAL → PostgreSQL y almacenamiento seguro.", S["td"]),
            Paragraph("$2,400", S["td_right"]),
        ],
        [
            Paragraph("<b>3. Motor Cast a Net + Matriz INEA/STCW</b>", S["td_bold"]),
            Paragraph("Algoritmo scoring 0–100, comparador lado a lado, WhatsApp 1-clic y matriz editable calibrada con reglas reales AVANTE.", S["td"]),
            Paragraph("$1,900", S["td_right"]),
        ],
        [
            Paragraph("<b>4. Portal Marino, Parser CV &amp; PDF ES/EN</b>", S["td_bold"]),
            Paragraph("Extracción PDF/DOCX, estandarización OMI/STCW, constructor 8 pasos y generador PDF corporativo bilingüe.", S["td"]),
            Paragraph("$1,600", S["td_right"]),
        ],
        [
            Paragraph("<b>5. Gestión de Flota/Relevos &amp; Kanban</b>", S["td_bold"]),
            Paragraph("Registro de buques AVANTE, asignaciones a bordo, alertas de relevo en 1 clic y embudo de selección de 6 etapas.", S["td"]),
            Paragraph("$1,100", S["td_right"]),
        ],
        [
            Paragraph("<b>6. QA, Despliegue Cloud, Capacitación y Manuales</b>", S["td_bold"]),
            Paragraph("Pruebas integrales, puesta en producción con SSL, carga asistida de flota inicial y entrenamiento al equipo.", S["td"]),
            Paragraph("$1,000", S["td_right"]),
        ],
        [
            Paragraph("<b>TOTAL INVERSIÓN FASE 1 (LLAVE EN MANO — 100% PROPIEDAD AVANTE)</b>", S["td_bold"]),
            Paragraph("<b>Plazo de entrega: 6 a 8 semanas · Sin cuotas por marino ni por buque</b>", S["td_bold"]),
            Paragraph("<b>$9,800 USD</b>", S["td_right"]),
        ],
    ]
    story.append(style_exec_table(p1_rows, [175, 255, 86], highlight_last=True))
    story.append(Spacer(1, 10))

    story.append(Paragraph("Opción B — Suite Empresarial Escalable Fase 2 (Opcional · 12–16 Semanas): $24,500 USD", S["h2"]))
    p2_box = Table(
        [
            [Paragraph("ALCANCE AMPLIADO DE LA SUITE EMPRESARIAL FASE 2 (INCLUYE TODA LA FASE 1)", S["card_title"])],
            [
                Paragraph(
                    "• <b>OCR Visual con IA:</b> lectura automática de escaneos y fotografías de cédulas INEA, certificados médicos y pasaportes.<br/>"
                    "• <b>WhatsApp Business API Automatizado:</b> recordatorios automáticos a tripulantes por vencimientos a 60/30/15 días y citaciones.<br/>"
                    "• <b>Sincronización Offline Avanzada a Bordo:</b> operación desconectada en buques con replicación al recuperar enlace satelital.<br/>"
                    "• <b>Contratos Digitales MLC 2006 &amp; BI Multi-Flota:</b> generación de SEA (Seafarer Employment Agreements) y tableros ejecutivos por armador.",
                    S["body_sm"],
                )
            ],
        ],
        colWidths=[CONTENT_W],
    )
    p2_box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), AMBER_SOFT),
                ("LINEBEFORE", (0, 0), (0, -1), 4, AMBER),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER_SUBTLE),
                ("PADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(p2_box)
    story.append(PageBreak())

    # =========================================================================
    # PAGE 8: Costos Cloud (OPEX), Soporte & Comparativa TCO a 3 Años
    # =========================================================================
    story.extend(
        section_header(
            "07 · COSTOS OPERATIVOS CLOUD (OPEX) Y TCO A 3 AÑOS",
            "Infraestructura Fija para Toda la Flota (Sin Licencias por Usuario)",
            "AVANTE contrata y controla directamente su nube operativa con costos previsibles y auditablemente "
            "bajos, eliminando de raíz el modelo de renta perpetua de los ERPs marítimos extranjeros.",
            S,
        )
    )

    opex_rows = [
        [
            Paragraph("Componente de Infraestructura Cloud", S["th"]),
            Paragraph("Especificación Recomendada", S["th"]),
            Paragraph("Costo Mensual (USD)", S["th"]),
        ],
        [
            Paragraph("<b>Servidor Cloud Gestionado</b>", S["td_bold"]),
            Paragraph("VPS / Railway / DigitalOcean (4 GB RAM, SSD, SSL TLS automático)", S["td"]),
            Paragraph("$25 – $40 / mes", S["td_right"]),
        ],
        [
            Paragraph("<b>Base de Datos PostgreSQL Gestionada</b>", S["td_bold"]),
            Paragraph("Instancia dedicada con respaldos automáticos diarios (Point-in-Time)", S["td"]),
            Paragraph("$15 – $30 / mes", S["td_right"]),
        ],
        [
            Paragraph("<b>Almacenamiento Cifrado de Documentos</b>", S["td_bold"]),
            Paragraph("Cloudflare R2 / Amazon S3 para certificados PDF, escaneos y CVs", S["td"]),
            Paragraph("$5 – $15 / mes", S["td_right"]),
        ],
        [
            Paragraph("<b>Dominio + Monitoreo + Correo Transaccional</b>", S["td_bold"]),
            Paragraph("Subdominio corporativo AVANTE, alertas uptime y envíos Resend/SES", S["td"]),
            Paragraph("$10 – $20 / mes", S["td_right"]),
        ],
        [
            Paragraph("<b>API de IA Opcional (Solo si se activa)</b>", S["td_bold"]),
            Paragraph("Gemini Flash OCR / resúmenes ejecutivos (0 USD en modo determinista)", S["td"]),
            Paragraph("$0 – $25 / mes", S["td_right"]),
        ],
        [
            Paragraph("<b>TOTAL OPEX CLOUD MENSUAL ESTIMADO</b>", S["td_bold"]),
            Paragraph("<b>Tarifa plana para toda la flota — $0 adicional por marino o buque</b>", S["td_bold"]),
            Paragraph("<b>$55 – $130 / mes</b>", S["td_right"]),
        ],
    ]
    story.append(style_exec_table(opex_rows, [175, 241, 100], highlight_last=True))
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            "<b>Mantenimiento &amp; Soporte Técnico Opcional (SLA): $350 – $650 USD/mes</b> — Incluye actualizaciones "
            "normativas INEA/OMI, soporte operativo prioritario, monitoreo preventivo y mejoras evolutivas menores.",
            S["body_sm"],
        )
    )
    story.append(Spacer(1, 8))
    story.append(build_tco_chart())
    story.append(PageBreak())

    # =========================================================================
    # PAGE 9: Análisis de Retorno de Inversión (ROI)
    # =========================================================================
    story.extend(
        section_header(
            "08 · ANÁLISIS DE RETORNO DE INVERSIÓN (ROI)",
            "Cómo AVANTE Crew Se Paga Sola desde el Primer Evento Prevenido",
            "Más allá del ahorro directo frente a licencias SaaS extranjeras, el retorno financiero real de "
            "AVANTE Crew reside en eliminar demoras de relevo y proteger la continuidad facturable de cada buque.",
            S,
        )
    )

    story.append(
        make_callout(
            "PUNTO DE EQUILIBRIO INMEDIATO (BREAK-EVEN EN 1 SOLO DÍA)",
            "Evitar apenas <b>1 día de off-hire</b> en un buque administrado ($8,300+ USD OPEX base diario + "
            "$5,000–$15,000 USD de demurrage en segmento Handysize/MR = <b>$13,300 a $23,300+ USD</b>) equivale a "
            "recuperar entre el <b>135% y el 237% de toda la inversión de Fase 1 ($9,800 USD)</b> en un único evento prevenido.",
            S,
            bg=EMERALD_SOFT,
            accent=EMERALD,
        )
    )
    story.append(Spacer(1, 10))

    roi_rows = [
        [
            Paragraph("Escenario de Valor / Retorno", S["th"]),
            Paragraph("Línea Base Sin Sistema", S["th"]),
            Paragraph("Con AVANTE Crew", S["th"]),
            Paragraph("Impacto Neto / ROI", S["th"]),
        ],
        [
            Paragraph("<b>1. Prevención de 1 día Off-Hire (Handysize / MR)</b>", S["td_bold"]),
            Paragraph("-$13,300 a -$23,300 USD en un solo retraso de zarpe.", S["td"]),
            Paragraph("Alerta temprana de vencimiento + terna lista en &lt; 5 min.", S["td"]),
            Paragraph("<b>ROI 135% – 237%</b><br/>(Payback inmediato)", S["td_bold"]),
        ],
        [
            Paragraph("<b>2. Sustitución de SaaS Extranjero (Flota 8 Buques)</b>", S["td_bold"]),
            Paragraph("~$350/buque/mes = $33,600/año → <b>$100,800 USD en 3 años</b>.", S["td"]),
            Paragraph("Fase 1 ($9,800) + OPEX (~$95/mes) = <b>~$13,220 USD en 3 años</b>.", S["td"]),
            Paragraph("<b>Ahorro &gt; $87,500 USD</b><br/>(-87% en TCO a 3 años)", S["td_bold"]),
        ],
        [
            Paragraph("<b>3. Productividad Equipo de Manning &amp; Operaciones</b>", S["td_bold"]),
            Paragraph("4–8 horas hombre por vacante revisando PDFs y vigencias.", S["td"]),
            Paragraph("Parser CV + Matriz INEA automática + Comparador visual.", S["td"]),
            Paragraph("<b>-65% horas operativas</b><br/>en armado de ternas", S["td_bold"]),
        ],
        [
            Paragraph("<b>4. Prevención en Tanqueros Mayores</b>", S["td_bold"]),
            Paragraph("$38,300 – $88,300+ USD/día (OPEX + demurrage mayor).", S["td"]),
            Paragraph("Validación estricta de cursos OMI 1.01–1.06, SSO y ERM.", S["td"]),
            Paragraph("<b>Retorno 4x – 9x</b><br/>por evento evitado", S["td_bold"]),
        ],
    ]
    story.append(style_exec_table(roi_rows, [130, 134, 134, 118]))
    story.append(Spacer(1, 10))

    story.append(Paragraph("Beneficios Estratégicos Intangibles de Alto Valor Comercial", S["h2"]))
    intangibles = [
        [
            Paragraph("• <b>Auditorías y Vetting (SIRE / TMSA / Fletadores):</b> evidencia instantánea de control documental y matrices de competencia para clientes petroleros e industriales.", S["body_sm"]),
        ],
        [
            Paragraph("• <b>Estándar Corporativo Unificado:</b> todos los CVs enviados a armadores y autoridades salen en formato AVANTE limpio (ES/EN), reforzando la imagen institucional.", S["body_sm"]),
        ],
        [
            Paragraph("• <b>Base de Talento Propia y Viva:</b> capitalización de un banco propio de oficiales y marinería venezolana pre-calificada, lista para embarcar en cualquier puerto del país.", S["body_sm"]),
        ],
    ]
    int_tbl = Table(intangibles, colWidths=[CONTENT_W])
    int_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CHART_TINT),
                ("LINEBEFORE", (0, 0), (0, -1), 3, CERULEAN),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(int_tbl)
    story.append(PageBreak())

    # =========================================================================
    # PAGE 10: Cronograma (Gantt Visual), Seguridad & Propiedad Intelectual
    # =========================================================================
    story.extend(
        section_header(
            "09 · CRONOGRAMA DE EJECUCIÓN, SEGURIDAD Y PROPIEDAD INTELECTUAL",
            "Plan de Entrega en 8 Semanas con Control Total de Activos",
            "El desarrollo parte sobre un núcleo funcional ya operativo, lo que permite concentrar las "
            "8 semanas en calibración real de flota, seguridad productiva, migración PostgreSQL y adopción.",
            S,
        )
    )
    story.append(build_gantt_chart())
    story.append(Spacer(1, 10))

    sec_ip = [
        [
            Paragraph("Garantías de Propiedad Intelectual (100% AVANTE)", S["th"]),
            Paragraph("Estándares de Seguridad y Continuidad Técnica", S["th"]),
        ],
        [
            Paragraph(
                "• <b>Código Fuente Exclusivo:</b> entrega completa en repositorio privado Git bajo titularidad de AVANTE Bureau Shipping.<br/>"
                "• <b>Soberanía de Datos:</b> la base de datos de tripulantes, buques y documentos pertenece íntegramente a AVANTE, exportable en cualquier momento.<br/>"
                "• <b>Cero Vendor Lock-In:</b> stack estándar (Node.js 24, Express 5, PostgreSQL, HTML/JS) sin frameworks propietarios cerrados.",
                S["td"],
            ),
            Paragraph(
                "• <b>Autenticación y RBAC:</b> tokens firmados HMAC-SHA256, separación estricta de permisos entre Reclutador/Operaciones y Marino.<br/>"
                "• <b>Protección Perimetral:</b> rate limiting anti-abuso, validación de esquemas y control estricto de archivos subidos (MIME/tamaño).<br/>"
                "• <b>Respaldo y Disponibilidad:</b> backups diarios automáticos cifrados de PostgreSQL y documentos en la nube.",
                S["td"],
            ),
        ],
    ]
    story.append(style_exec_table(sec_ip, [CONTENT_W * 0.5, CONTENT_W * 0.5], header_bg=BRIDGE_SLATE))
    story.append(PageBreak())

    # =========================================================================
    # PAGE 11: Piloto en Vivo, Hitos Comerciales y Próximos Pasos (48 Horas)
    # =========================================================================
    story.extend(
        section_header(
            "10 · PILOTO EN VIVO, ESQUEMA COMERCIAL Y PRÓXIMOS PASOS",
            "Demostración Inmediata y Hoja de Ruta de Arranque en 48 Horas",
            "AVANTE no necesita esperar meses para ver el sistema: el piloto funcional ya opera con los 6 "
            "módulos activos y puede validarse hoy mismo junto al equipo de Operaciones y Manning.",
            S,
        )
    )

    story.append(Paragraph("Esquema de Pagos por Hitos Verificables (Fase 1 — $9,800 USD)", S["h2"]))
    pay_rows = [
        [
            Paragraph("Hito", S["th"]),
            Paragraph("Momento de Entrega", S["th"]),
            Paragraph("Entregable Verificable", S["th"]),
            Paragraph("%", S["th"]),
            Paragraph("Monto (USD)", S["th"]),
        ],
        [
            Paragraph("<b>Hito 1 · Arranque</b>", S["td_bold"]),
            Paragraph("Semana 1 (Firma)", S["td"]),
            Paragraph("Kick-off, provisión de repositorio/cloud y entorno staging activo.", S["td"]),
            Paragraph("40%", S["td_right"]),
            Paragraph("$3,920", S["td_right"]),
        ],
        [
            Paragraph("<b>Hito 2 · Staging AVANTE</b>", S["td_bold"]),
            Paragraph("Semana 5", S["td"]),
            Paragraph("Matriz INEA/STCW real calibrada, Flota AVANTE, Cast a Net y PostgreSQL.", S["td"]),
            Paragraph("30%", S["td_right"]),
            Paragraph("$2,940", S["td_right"]),
        ],
        [
            Paragraph("<b>Hito 3 · Go-Live</b>", S["td_bold"]),
            Paragraph("Semana 8", S["td"]),
            Paragraph("Salida a producción con SSL, QA aprobado, manuales y capacitación.", S["td"]),
            Paragraph("30%", S["td_right"]),
            Paragraph("$2,940", S["td_right"]),
        ],
        [
            Paragraph("<b>TOTAL FASE 1</b>", S["td_bold"]),
            Paragraph("<b>6–8 Semanas</b>", S["td_bold"]),
            Paragraph("<b>Plataforma completa en producción + 100% Propiedad Intelectual</b>", S["td_bold"]),
            Paragraph("<b>100%</b>", S["td_right"]),
            Paragraph("<b>$9,800 USD</b>", S["td_right"]),
        ],
    ]
    story.append(style_exec_table(pay_rows, [100, 86, 206, 44, 80], highlight_last=True))
    story.append(Spacer(1, 10))

    story.append(Paragraph("Checklist de Arranque en 48 Horas", S["h2"]))
    check_rows = [
        [
            Paragraph("Paso", S["th"]),
            Paragraph("Acción Inmediata", S["th"]),
            Paragraph("Responsable / Resultado", S["th"]),
        ],
        [
            Paragraph("<b>01</b>", S["td_bold"]),
            Paragraph("Sesión de demostración en vivo (30 min) probando Cast a Net, Matriz INEA/STCW y Portal del Marino.", S["td"]),
            Paragraph("Anajulia / Operaciones + Equipo Técnico", S["td"]),
        ],
        [
            Paragraph("<b>02</b>", S["td_bold"]),
            Paragraph("Entrega de listado de buques activos y matriz interna de certificados exigidos por AVANTE.", S["td"]),
            Paragraph("Manning AVANTE (plantilla de carga provista)", S["td"]),
        ],
        [
            Paragraph("<b>03</b>", S["td_bold"]),
            Paragraph("Aprobación de Opción A (Fase 1 — $9,800 USD) y definición de subdominio corporativo (ej. crew.avantebureaushipping.com).", S["td"]),
            Paragraph("Dirección AVANTE Bureau Shipping", S["td"]),
        ],
        [
            Paragraph("<b>04</b>", S["td_bold"]),
            Paragraph("Despliegue de entorno staging privado en la nube con los buques reales en los primeros 5 días hábiles.", S["td"]),
            Paragraph("Ingeniería AVANTE Crew · Inicio Semana 1", S["td"]),
        ],
    ]
    story.append(style_exec_table(check_rows, [42, 310, 164], header_bg=CERULEAN))
    story.append(Spacer(1, 14))

    # Closing Sign-off Banner
    closing = Table(
        [
            [
                Paragraph("AVANTE BUREAU SHIPPING CORPORACIÓN, C.A.  ·  PROPUESTA AVANTE-PROP-2026-01", S["card_title_white"]),
            ],
            [
                Paragraph(
                    "Listos para zarpar: tecnología marítima venezolana de estándar internacional, diseñada para "
                    "proteger cada relevo, cada certificación INEA/STCW y cada día operativo de su flota.<br/>"
                    "<b>Contacto &amp; Coordinación de Demostración:</b> Dirección de Ingeniería AVANTE Crew · Puerto Ordaz / Venezuela · Diciembre 2026  ·  "
                    "<font color='#007CA3'><b>GO AVANTE FULL AHEAD</b></font>",
                    S["body_white"],
                )
            ],
        ],
        colWidths=[CONTENT_W],
    )
    closing.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), ABYSS_NAVY),
                ("LINEBEFORE", (0, 0), (0, -1), 5, CRIMSON),
                ("LINEABOVE", (0, 0), (-1, 0), 1, CERULEAN),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (0, 0), 10),
                ("BOTTOMPADDING", (0, 0), (0, 0), 3),
                ("TOPPADDING", (0, 1), (0, 1), 0),
                ("BOTTOMPADDING", (0, 1), (0, 1), 10),
            ]
        )
    )
    story.append(closing)

    return story


def generate_pdf(output_path: Path = OUTPUT_PDF) -> Path:
    """Build the 11-page PDF proposal and write it to output_path."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    styles = build_styles()

    doc = BaseDocTemplate(
        str(output_path),
        pagesize=letter,
        title="AVANTE Crew — Propuesta Ejecutiva y Comercial 2026",
        author="AVANTE Crew Engineering",
        subject="Plataforma Integral de Reclutamiento, Cumplimiento INEA/STCW y Gestión de Tripulaciones Marítimas",
    )

    cover_frame = Frame(MARGIN_X, 40, CONTENT_W, PAGE_H - 80, id="cover_frame", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    interior_frame = Frame(
        MARGIN_X,
        48,
        CONTENT_W,
        PAGE_H - 104,
        id="interior_frame",
        leftPadding=0,
        rightPadding=0,
        topPadding=0,
        bottomPadding=0,
    )

    doc.addPageTemplates(
        [
            PageTemplate(id="Cover", frames=[cover_frame], onPage=draw_cover_background),
            PageTemplate(id="Interior", frames=[interior_frame], onPage=draw_interior_chrome),
        ]
    )

    story = build_story(styles)
    doc.build(story, canvasmaker=NumberedCanvas)
    return output_path


if __name__ == "__main__":
    out = generate_pdf()
    print(f"Generated PDF: {out} ({out.stat().st_size:,} bytes)")
