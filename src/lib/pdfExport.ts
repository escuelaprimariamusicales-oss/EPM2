import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Branch, DailyIncome } from '../types';
import { formatCurrencyUSD, getCurrentMonthKey } from './scheduleUtils';

export interface FundPdfExportOptions {
  branches: Branch[];
  dailyIncome: DailyIncome[];
  branchId: string; // 'all' or specific branch ID
  dateMode: 'single' | 'range';
  singleDate: string; // YYYY-MM-DD
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

const CATEGORY_LABELS: Record<DailyIncome['category'], string> = {
  tuition: 'Colegiatura',
  enrollment: 'Matrícula',
  materials: 'Materiales',
  other: 'Otro',
};

export function exportFundDistributionPdf(options: FundPdfExportOptions): string {
  const { branches, dailyIncome, branchId, dateMode, singleDate, startDate, endDate } = options;

  const targetBranches =
    branchId === 'all' ? branches : branches.filter((b) => b.id === branchId);

  const normalizedStart =
    dateMode === 'single'
      ? singleDate
      : startDate <= endDate || !endDate
      ? startDate
      : endDate;
  const normalizedEnd =
    dateMode === 'single'
      ? singleDate
      : endDate >= startDate || !startDate
      ? endDate
      : startDate;

  const matchesExportDate = (dateStr: string): boolean => {
    const iso = (dateStr || '').slice(0, 10);
    if (!iso) return false;
    if (dateMode === 'single') {
      return iso === singleDate;
    }
    if (normalizedStart && normalizedEnd) {
      return iso >= normalizedStart && iso <= normalizedEnd;
    }
    if (normalizedStart) return iso >= normalizedStart;
    if (normalizedEnd) return iso <= normalizedEnd;
    return true;
  };

  const refMonthKey =
    dateMode === 'single' && /^\d{4}-\d{2}/.test(singleDate)
      ? singleDate.slice(0, 7)
      : /^\d{4}-\d{2}/.test(normalizedStart)
      ? normalizedStart.slice(0, 7)
      : getCurrentMonthKey();

  const [refYearNum, refMonthNum] = refMonthKey.split('-').map(Number);
  const daysInMonth =
    refYearNum && refMonthNum ? new Date(refYearNum, refMonthNum, 0).getDate() : 30;
  const dailyOperatingCost = Math.round((800 / daysInMonth) * 100) / 100;

  const rows = targetBranches.map((branch) => {
    const bIncomes = dailyIncome.filter(
      (inc) => inc.branchId === branch.id && matchesExportDate(inc.date)
    );
    const tuitionIncome = bIncomes
      .filter((i) => i.category === 'tuition')
      .reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const enrollmentIncome = bIncomes
      .filter((i) => i.category === 'enrollment')
      .reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const otherIncome = bIncomes
      .filter((i) => i.category !== 'tuition' && i.category !== 'enrollment')
      .reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const grossIncome = tuitionIncome + enrollmentIncome + otherIncome;
    const operatingCostsApplied = Boolean(branch.deductOperatingCosts);
    const operatingCostsMode: 'monthly' | 'daily' =
      branch.operatingCostsMode === 'daily' ? 'daily' : 'monthly';
    const operatingCostsAmount = operatingCostsApplied
      ? operatingCostsMode === 'daily'
        ? dailyOperatingCost
        : 800
      : 0;
    const partnerName = (branch.partnerName || '').trim();
    const hasPartner = partnerName.length > 0;
    const partnerTuitionShare = hasPartner ? tuitionIncome * 0.35 : 0;
    const partnerEnrollmentShare = hasPartner ? enrollmentIncome * 0.5 : 0;
    const partnerAmount = partnerTuitionShare + partnerEnrollmentShare;
    const generalAdminNet = grossIncome - operatingCostsAmount - partnerAmount;

    return {
      branch,
      tuitionIncome,
      enrollmentIncome,
      otherIncome,
      grossIncome,
      operatingCostsApplied,
      operatingCostsMode,
      operatingCostsAmount,
      partnerName,
      hasPartner,
      partnerAmount,
      generalAdminNet,
    };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      tuitionIncome: acc.tuitionIncome + r.tuitionIncome,
      enrollmentIncome: acc.enrollmentIncome + r.enrollmentIncome,
      otherIncome: acc.otherIncome + r.otherIncome,
      grossIncome: acc.grossIncome + r.grossIncome,
      operatingCostsAmount: acc.operatingCostsAmount + r.operatingCostsAmount,
      partnerAmount: acc.partnerAmount + r.partnerAmount,
      generalAdminNet: acc.generalAdminNet + r.generalAdminNet,
    }),
    {
      tuitionIncome: 0,
      enrollmentIncome: 0,
      otherIncome: 0,
      grossIncome: 0,
      operatingCostsAmount: 0,
      partnerAmount: 0,
      generalAdminNet: 0,
    }
  );

  const chartAdminPos = Math.max(0, totals.generalAdminNet);
  const chartDenom =
    totals.grossIncome > 0 && totals.generalAdminNet >= 0
      ? totals.grossIncome
      : totals.operatingCostsAmount + totals.partnerAmount + chartAdminPos;

  const opPct = chartDenom > 0 ? (totals.operatingCostsAmount / chartDenom) * 100 : 0;
  const partnerPct = chartDenom > 0 ? (totals.partnerAmount / chartDenom) * 100 : 0;
  const adminPct = chartDenom > 0 ? (chartAdminPos / chartDenom) * 100 : 0;

  const filteredMovements = dailyIncome
    .filter(
      (inc) =>
        (branchId === 'all' || inc.branchId === branchId) &&
        matchesExportDate(inc.date)
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  const branchLabel =
    branchId === 'all'
      ? 'Consolidado (Todas las sedes)'
      : targetBranches[0]?.name || 'Sucursal seleccionada';
  const periodLabel =
    dateMode === 'single'
      ? `Fecha: ${singleDate}`
      : `Rango: ${normalizedStart || 'Inicio'} al ${normalizedEnd || 'Actual'}`;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Header Banner
  doc.setFillColor(159, 18, 57); // #9F1239
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Escuela Primaria Musical · Fondo General EPM', margin, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Reporte de Distribución Porcentual y Liquidación por Sede', margin, 19);

  const generatedStamp = new Date().toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  doc.setFontSize(8);
  doc.text(`Emitido: ${generatedStamp}`, pageWidth - margin, 19, { align: 'right' });

  // Filter Summary Box
  let y = 35;
  doc.setFillColor(250, 248, 244); // #FAF8F4
  doc.setDrawColor(229, 224, 216); // #E5E0D8
  doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'FD');

  doc.setTextColor(28, 25, 23); // #1C1917
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Sede: ${branchLabel}`, margin + 4, y + 6.5);
  doc.text(periodLabel, pageWidth - margin - 4, y + 6.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(92, 86, 79); // #5C564F
  doc.text(
    `Movimientos en el período: ${filteredMovements.length} · Ingresos brutos: ${formatCurrencyUSD(
      totals.grossIncome
    )}`,
    margin + 4,
    y + 12.2
  );

  // Percentage Distribution Section
  y += 23;
  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Distribución porcentual del fondo', margin, y);

  y += 4;
  const cardGap = 3;
  const cardW = (contentWidth - cardGap * 2) / 3;
  const cardH = 22;

  const summaryCards = [
    {
      title: 'Costos operativos',
      pct: `${opPct.toFixed(1)}%`,
      amount: formatCurrencyUSD(totals.operatingCostsAmount),
      color: [51, 65, 85] as [number, number, number], // #334155
      bg: [248, 250, 252] as [number, number, number],
    },
    {
      title: 'Socio (35% col · 50% mat)',
      pct: `${partnerPct.toFixed(1)}%`,
      amount: formatCurrencyUSD(totals.partnerAmount),
      color: [180, 83, 9] as [number, number, number], // #B45309
      bg: [255, 251, 235] as [number, number, number],
    },
    {
      title: 'Admin General EPM',
      pct: `${adminPct.toFixed(1)}%`,
      amount: formatCurrencyUSD(totals.generalAdminNet),
      color: [159, 18, 57] as [number, number, number], // #9F1239
      bg: [255, 241, 242] as [number, number, number],
    },
  ];

  summaryCards.forEach((c, idx) => {
    const cx = margin + idx * (cardW + cardGap);
    doc.setFillColor(c.bg[0], c.bg[1], c.bg[2]);
    doc.setDrawColor(229, 224, 216);
    doc.roundedRect(cx, y, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(92, 86, 79);
    doc.text(c.title, cx + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(c.color[0], c.color[1], c.color[2]);
    doc.text(c.pct, cx + 3, y + 12.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(28, 25, 23);
    doc.text(c.amount, cx + 3, y + 18.5);
  });

  // Proportional Visual Stacked Bar
  y += cardH + 4;
  doc.setFillColor(235, 230, 223);
  doc.rect(margin, y, contentWidth, 4.5, 'F');

  let barX = margin;
  if (opPct > 0) {
    const w = (opPct / 100) * contentWidth;
    doc.setFillColor(51, 65, 85);
    doc.rect(barX, y, w, 4.5, 'F');
    barX += w;
  }
  if (partnerPct > 0) {
    const w = (partnerPct / 100) * contentWidth;
    doc.setFillColor(180, 83, 9);
    doc.rect(barX, y, w, 4.5, 'F');
    barX += w;
  }
  if (adminPct > 0) {
    const w = (adminPct / 100) * contentWidth;
    doc.setFillColor(159, 18, 57);
    doc.rect(barX, y, w, 4.5, 'F');
  }

  y += 9;
  if (totals.generalAdminNet < 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(159, 18, 57);
    doc.text(
      `Nota: Los costos operativos aplicados (${formatCurrencyUSD(
        totals.operatingCostsAmount
      )}) superan el ingreso disponible (${formatCurrencyUSD(totals.generalAdminNet)}).`,
      margin,
      y
    );
    y += 5;
  }

  // Branch Breakdown Table
  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Liquidación por sucursal', margin, y + 2);

  autoTable(doc, {
    startY: y + 5,
    margin: { left: margin, right: margin },
    head: [
      [
        'Sucursal',
        'Socio',
        'Coleg.',
        'Matríc.',
        'Otros',
        'Bruto',
        'Costos Op.',
        'Socio ($)',
        'Admin Gral.',
      ],
    ],
    body: [
      ...rows.map((r) => [
        r.branch.name,
        r.hasPartner ? r.partnerName : 'Sin socio',
        formatCurrencyUSD(r.tuitionIncome).replace(' USD', ''),
        formatCurrencyUSD(r.enrollmentIncome).replace(' USD', ''),
        formatCurrencyUSD(r.otherIncome).replace(' USD', ''),
        formatCurrencyUSD(r.grossIncome).replace(' USD', ''),
        r.operatingCostsApplied
          ? `-${formatCurrencyUSD(r.operatingCostsAmount).replace(' USD', '')} (${
              r.operatingCostsMode === 'daily' ? 'Diario' : 'Mes'
            })`
          : '$0.00',
        formatCurrencyUSD(r.partnerAmount).replace(' USD', ''),
        formatCurrencyUSD(r.generalAdminNet).replace(' USD', ''),
      ]),
      [
        'TOTALES (USD)',
        '',
        formatCurrencyUSD(totals.tuitionIncome).replace(' USD', ''),
        formatCurrencyUSD(totals.enrollmentIncome).replace(' USD', ''),
        formatCurrencyUSD(totals.otherIncome).replace(' USD', ''),
        formatCurrencyUSD(totals.grossIncome).replace(' USD', ''),
        `-${formatCurrencyUSD(totals.operatingCostsAmount).replace(' USD', '')}`,
        formatCurrencyUSD(totals.partnerAmount).replace(' USD', ''),
        formatCurrencyUSD(totals.generalAdminNet).replace(' USD', ''),
      ],
    ],
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [28, 25, 23],
      lineColor: [229, 224, 216],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [28, 25, 23],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.row.index === rows.length) {
        data.cell.styles.fillColor = [250, 248, 244];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const afterBranchTableY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 30;

  // Movements Detail Table
  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Detalle de ingresos del período', margin, afterBranchTableY + 9);

  if (filteredMovements.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(92, 86, 79);
    doc.text(
      'No se registraron movimientos de ingreso para la sede y fecha/rango seleccionados.',
      margin,
      afterBranchTableY + 15
    );
  } else {
    autoTable(doc, {
      startY: afterBranchTableY + 12,
      margin: { left: margin, right: margin },
      head: [['Fecha', 'Sucursal', 'Categoría', 'Concepto', 'Alumno', 'Monto (USD)']],
      body: filteredMovements.map((m) => [
        m.date,
        m.branchName,
        CATEGORY_LABELS[m.category] || m.category,
        m.concept,
        m.studentName || '—',
        formatCurrencyUSD(Number(m.amount || 0)),
      ]),
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [28, 25, 23],
        lineColor: [229, 224, 216],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [159, 18, 57],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      columnStyles: {
        5: { halign: 'right', fontStyle: 'bold' },
      },
    });
  }

  // Page Footer
  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 113, 108);
    doc.text('Escuela Primaria Musical · Fondo General EPM', margin, pageHeight - 8);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const branchSlug =
    branchId === 'all'
      ? 'todas_las_sedes'
      : (targetBranches[0]?.codePrefix || targetBranches[0]?.name || 'sede')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_');
  const dateSlug =
    dateMode === 'single'
      ? singleDate
      : `${normalizedStart || 'inicio'}_a_${normalizedEnd || 'fin'}`;
  const fileName = `fondo_epm_${branchSlug}_${dateSlug}.pdf`;

  doc.save(fileName);
  return fileName;
}
