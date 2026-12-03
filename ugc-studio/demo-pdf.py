"""Generate the fictional product included with this template (requires ReportLab)."""
from pathlib import Path

from reportlab.pdfgen import canvas

OUTPUT = Path(__file__).with_name("produto-demo.pdf")
PAGES = [
    ("00 / GUIA", ["Semana", "em Foco"], "Um plano simples para\norganizar sua semana.", "#243A31", "#E8F19A"),
    ("01 / CLAREZA", ["Comece", "pelo essencial"], "Uma semana mais leve\ncomeça com uma escolha.", "#F1EBD9", "#243A31"),
    ("02 / PRIORIDADES", ["Três coisas", "que importam"], "Escolha o que merece\nespaço na sua agenda.", "#E8F19A", "#243A31"),
    ("03 / PLANEJAMENTO", ["Dê tempo", "ao que conta"], "Reserve um bloco\npara cada prioridade.", "#F1EBD9", "#243A31"),
    ("04 / REVISÃO", ["Volte ao", "seu plano"], "Reveja e ajuste o que\nficou pelo caminho.", "#D6E2D6", "#243A31"),
    ("05 / PRÁTICA", ["A próxima", "semana"], "Anote o que funcionou.\nRepita o que fez sentido.", "#F1EBD9", "#243A31"),
]

pdf = canvas.Canvas(str(OUTPUT), pagesize=(300, 405), invariant=1)
pdf.setTitle("Semana em Foco — PDF demonstrativo")
for number, (label, title, description, paper, ink) in enumerate(PAGES, 1):
    pdf.setFillColor(paper)
    pdf.rect(0, 0, 300, 405, fill=1, stroke=0)
    pdf.setFillColor(ink)
    pdf.setStrokeColor(ink)
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(25, 370, label)
    pdf.line(25, 353, 275, 353)
    pdf.setFont("Times-Bold", 36)
    for line, y in zip(title, (300, 261)):
        pdf.drawString(25, y, line)
    pdf.setFont("Helvetica", 13)
    for line, y in zip(description.splitlines(), (222, 203)):
        pdf.drawString(25, y, line)
    if number == 1:
        pdf.setLineWidth(1.15)
        for offset in range(0, 84, 12):
            pdf.ellipse(44 + offset, 54, 202 + offset / 2, 172, fill=0)
    else:
        for row in range(3):
            y = 151 - row * 36
            pdf.roundRect(26, y, 13, 13, 2, fill=0)
            pdf.line(52, y + 3, 271, y + 3)
    pdf.setFont("Helvetica-Bold", 9)
    pdf.drawString(25, 28, "SEMANA EM FOCO")
    pdf.drawRightString(275, 28, f"{number:02d}")
    pdf.showPage()
pdf.save()
