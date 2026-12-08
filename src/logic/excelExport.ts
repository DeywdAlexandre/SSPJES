import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { ShiftType, DiariaType } from '../types';

interface ExportData {
    local: string;
    ome: string;
    monthLabel: string;
    activeShiftType: ShiftType | DiariaType;
    rows: any[];
    totalCotas: number;
}

export const exportScaleToExcel = async ({ local, ome, monthLabel, activeShiftType, rows, totalCotas }: ExportData) => {
    console.log('Starting Excel generation...', { rowsCount: rows.length });
    try {
        // 1. Criar Workbook e Worksheet
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Escala');
        console.log('Workbook created');

        // 2. Definir Colunas e Larguras
        // A: Grad (12%), B: Matr (12%), C: Nome (25%), D: OME (10%), E: Função (8%), F: Dias (5%), G: Cotas (5%), H: Jornada (23%)
        // Largura em caracteres (aproximado)
        worksheet.columns = [
            { key: 'rank', width: 10 },
            { key: 'matricula', width: 12 },
            { key: 'warName', width: 30 },
            { key: 'ome', width: 10 },
            { key: 'funcao', width: 10 },
            { key: 'dia', width: 6 },
            { key: 'cotas', width: 6 },
            { key: 'jornada', width: 25 },
        ];

        // 3. Estilos Base
        const borderStyle: Partial<ExcelJS.Borders> = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
        };
        const centerAlign: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center' };
        const leftAlign: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left' };

        // 4. Cabeçalho Principal (Verde)
        // ESCALA {local} - {ome} – {monthLabel}
        worksheet.mergeCells('A1:H1');
        const titleCell = worksheet.getCell('A1');
        titleCell.value = `ESCALA ${local} - ${ome} – ${monthLabel}`;
        titleCell.font = { bold: true, name: 'Arial', size: 11 };
        titleCell.alignment = centerAlign;
        titleCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFC6EFCE' } // #c6efce
        };
        titleCell.border = borderStyle;

        // 5. Cabeçalho Secundário (Amarelo)
        // LOCAL: {cityName} - {start} AS {end}
        // Obs: cityName não vem no props, mas está dentro de 'local' geralmente ou fixo. Vamos usar o que temos.
        worksheet.mergeCells('A2:H2');
        const subTitleCell = worksheet.getCell('A2');
        subTitleCell.value = `LOCAL: ${local} - ${activeShiftType.start_time} AS ${activeShiftType.end_time}`;
        subTitleCell.font = { bold: true, name: 'Arial', size: 9 };
        subTitleCell.alignment = centerAlign;
        subTitleCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFFFF00' } // #ffff00
        };
        subTitleCell.border = borderStyle;

        // 6. Cabeçalho da Tabela (Verde Claro)
        const headers = ['GRADUAÇÃO', 'MATRÍCULA', 'NOME DE GUERRA', 'OME', 'FUNÇÃO', 'DIAS', 'COTAS', 'JORNADA'];
        const headerRow = worksheet.getRow(3);
        headerRow.values = headers;
        headerRow.eachCell((cell) => {
            cell.font = { bold: true, name: 'Arial', size: 10 };
            cell.alignment = centerAlign;
            cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FFE2EFDA' } // #e2efda
            };
            cell.border = borderStyle;
        });

        // 7. Dados (Zebra Striping)
        rows.forEach((item, index) => {
            const rowIndex = 4 + index;
            const row = worksheet.getRow(rowIndex);

            row.values = [
                item.rank,
                item.matricula,
                item.warName,
                item.ome,
                item.funcao,
                item.dia,
                item.cotas,
                item.jornada
            ];

            const isEvenDay = Number(item.dia) % 2 === 0;
            // Se isEvenDay é true => Cinza (#f2f2f2 -> FFF2F2F2)
            // Se isEvenDay é false => Branco

            const bgColor = isEvenDay ? 'FFF2F2F2' : 'FFFFFFFF';

            row.eachCell((cell, colNumber) => {
                cell.font = { name: 'Arial', size: 9 };
                cell.border = borderStyle;
                cell.fill = {
                    type: 'pattern',
                    pattern: 'solid',
                    fgColor: { argb: bgColor }
                };

                // Alinhamentos específicos
                if (colNumber === 3) { // Nome de Guerra
                    cell.alignment = { ...leftAlign, indent: 1 };
                    cell.font = { bold: true, name: 'Arial', size: 9 };
                } else if (colNumber === 8) { // Jornada
                    cell.alignment = centerAlign;
                    cell.font = { italic: true, name: 'Arial', size: 9 };
                } else {
                    cell.alignment = centerAlign;
                }
            });
        });

        // 8. Total
        const totalRowIndex = 4 + rows.length;
        const totalRow = worksheet.getRow(totalRowIndex);

        // Merge de A até F para label "TOTAL"
        worksheet.mergeCells(`A${totalRowIndex}:F${totalRowIndex}`);
        const totalLabelCell = worksheet.getCell(`A${totalRowIndex}`);
        totalLabelCell.value = 'TOTAL';
        totalLabelCell.font = { bold: true, name: 'Arial', size: 10 };
        totalLabelCell.alignment = centerAlign;
        totalLabelCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFD9D9D9' } // #d9d9d9
        };
        totalLabelCell.border = borderStyle;

        // Célula do Valor Total (G)
        const totalValueCell = worksheet.getCell(`G${totalRowIndex}`);
        totalValueCell.value = totalCotas;
        totalValueCell.font = { bold: true, name: 'Arial', size: 10 };
        totalValueCell.alignment = centerAlign;
        totalValueCell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFD9D9D9' }
        };
        totalValueCell.border = borderStyle;

        // Célula vazia final (H)
        const lastCell = worksheet.getCell(`H${totalRowIndex}`);
        lastCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
        lastCell.border = borderStyle;


        // 9. Gerar Arquivo
        console.log('Writing buffer...');
        const buffer = await workbook.xlsx.writeBuffer();
        console.log('Buffer written, size:', buffer.byteLength);

        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

        const fileName = `Escala_${local}_${ome}_${monthLabel}.xlsx`.replace(/\s+/g, '_');
        saveAs(blob, fileName);

        console.log('Done.');
    } catch (e) {
        console.error('CRITICAL ERROR in exportScaleToExcel:', e);
        throw e;
    }
};

// --- Helper para adicionar Sheet ---
const addScaleSheet = (workbook: ExcelJS.Workbook, data: ExportData) => {
    // Sanitizar nome da sheet (Excel limita a 31 chars e remove chars invalidos)
    let sheetName = data.activeShiftType.name.replace(/[*?:\/\[\]]/g, '').substring(0, 30);
    // Evitar duplicatas em sheetname (simples append de id se precisar, mas vamos assumir nomes unicos por enquanto)
    const worksheet = workbook.addWorksheet(sheetName);

    // 2. Definir Colunas e Larguras
    worksheet.columns = [
        { key: 'rank', width: 10 },
        { key: 'matricula', width: 12 },
        { key: 'warName', width: 30 },
        { key: 'ome', width: 10 },
        { key: 'funcao', width: 10 },
        { key: 'dia', width: 6 },
        { key: 'cotas', width: 6 },
        { key: 'jornada', width: 25 },
    ];

    const borderStyle: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
    };
    const centerAlign: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center' };
    const leftAlign: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left' };

    // Cabeçalhos
    worksheet.mergeCells('A1:H1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = `ESCALA ${data.local} - ${data.ome} – ${data.monthLabel}`;
    titleCell.font = { bold: true, name: 'Arial', size: 11 };
    titleCell.alignment = centerAlign;
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
    titleCell.border = borderStyle;

    worksheet.mergeCells('A2:H2');
    const subTitleCell = worksheet.getCell('A2');
    subTitleCell.value = `LOCAL: ${data.local} - ${data.activeShiftType.start_time} AS ${data.activeShiftType.end_time}`;
    subTitleCell.font = { bold: true, name: 'Arial', size: 9 };
    subTitleCell.alignment = centerAlign;
    subTitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
    subTitleCell.border = borderStyle;

    const headers = ['GRADUAÇÃO', 'MATRÍCULA', 'NOME DE GUERRA', 'OME', 'FUNÇÃO', 'DIAS', 'COTAS', 'JORNADA'];
    const headerRow = worksheet.getRow(3);
    headerRow.values = headers;
    headerRow.eachCell((cell) => {
        cell.font = { bold: true, name: 'Arial', size: 10 };
        cell.alignment = centerAlign;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EFDA' } };
        cell.border = borderStyle;
    });

    // Dados
    data.rows.forEach((item, index) => {
        const rowIndex = 4 + index;
        const row = worksheet.getRow(rowIndex);

        row.values = [
            item.rank,
            item.matricula,
            item.warName,
            item.ome,
            item.funcao,
            item.dia,
            item.cotas,
            item.jornada
        ];

        const isEvenDay = Number(item.dia) % 2 === 0;
        const bgColor = isEvenDay ? 'FFF2F2F2' : 'FFFFFFFF';

        row.eachCell((cell, colNumber) => {
            cell.font = { name: 'Arial', size: 9 };
            cell.border = borderStyle;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };

            if (colNumber === 3) { // Nome de Guerra
                cell.alignment = { ...leftAlign, indent: 1 };
                cell.font = { bold: true, name: 'Arial', size: 9 };
            } else if (colNumber === 8) { // Jornada
                cell.alignment = centerAlign;
                cell.font = { italic: true, name: 'Arial', size: 9 };
            } else {
                cell.alignment = centerAlign;
            }
        });
    });

    // Total
    const totalRowIndex = 4 + data.rows.length;
    const totalRow = worksheet.getRow(totalRowIndex);
    worksheet.mergeCells(`A${totalRowIndex}:F${totalRowIndex}`);
    const totalLabelCell = worksheet.getCell(`A${totalRowIndex}`);
    totalLabelCell.value = 'TOTAL';
    totalLabelCell.font = { bold: true, name: 'Arial', size: 10 };
    totalLabelCell.alignment = centerAlign;
    totalLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
    totalLabelCell.border = borderStyle;

    const totalValueCell = worksheet.getCell(`G${totalRowIndex}`);
    totalValueCell.value = data.totalCotas;
    totalValueCell.font = { bold: true, name: 'Arial', size: 10 };
    totalValueCell.alignment = centerAlign;
    totalValueCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
    totalValueCell.border = borderStyle;

    const lastCell = worksheet.getCell(`H${totalRowIndex}`);
    lastCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
    lastCell.border = borderStyle;
}

interface AllScalesData {
    schedules: any;
    personnelMap: Record<number, any>;
    shiftTypes: ShiftType[];
    ome: string;
    monthLabel: string;
}

import { generateDailyAssignments } from './pjesReportLogic';

export const exportAllScalesToExcel = async ({ schedules, personnelMap, shiftTypes, ome, monthLabel }: AllScalesData) => {
    console.log('Starting ALL Scales Excel generation...');
    try {
        const workbook = new ExcelJS.Workbook();

        let hasContent = false;

        // Filtrar apenas shiftTypes que têm escalas lançadas para evitar abas vazias inúteis?
        // O usuário pediu "todas as escalas", então vamos iterar nos shiftTypes que foram usados na grade.

        const usedShiftTypes = shiftTypes.filter(st => {
            // check if specific type is in schedules values
            return Object.values(schedules).some((val: any) => val === st.abbreviation);
        });

        if (usedShiftTypes.length === 0) {
            alert('Nenhuma escala encontrada com dados.');
            return;
        }

        usedShiftTypes.forEach(st => {
            const rows = generateDailyAssignments(schedules, personnelMap, st, ome);
            const totalCotas = rows.reduce((acc, curr) => acc + (Number(curr.cotas) || 0), 0);

            // Reutiliza a logica de adicionar sheet
            addScaleSheet(workbook, {
                local: st.name.toUpperCase(), // Usar o nome do shift como Local
                ome,
                monthLabel,
                activeShiftType: st,
                rows,
                totalCotas
            });
            hasContent = true;
        });

        if (!hasContent) return;

        console.log('Writing buffer for ALL scales...');
        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fileName = `CONSOLIDADO_ESCALAS_${ome}_${monthLabel}.xlsx`.replace(/\s+/g, '_');
        saveAs(blob, fileName);

    } catch (e) {
        console.error('Error generating consolidated excel', e);
        alert('Erro ao gerar consolidado.');
    }
};

export const exportFinancialReportToExcel = async (data: any[], diariaTypes: any[], pjesValue: string, currentMonth: string) => {
    console.log('Starting Financial Excel generation...');
    try {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('Financeiro');

        // Styles
        const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } } as ExcelJS.Fill; // Dark Blue
        const subHeaderFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBDD7EE' } } as ExcelJS.Fill; // Light Blue
        const borderStyle = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as Partial<ExcelJS.Borders>;
        const fontHeader = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Arial', size: 11 };
        const centerAlign = { vertical: 'middle', horizontal: 'center' } as Partial<ExcelJS.Alignment>;

        // 1. Main Header
        worksheet.mergeCells('A1:F1');
        const titleCell = worksheet.getCell('A1');
        titleCell.value = `RELATÓRIO FINANCEIRO - ${currentMonth}`;
        titleCell.fill = headerFill;
        titleCell.font = fontHeader;
        titleCell.alignment = centerAlign;

        // 2. Info Row
        worksheet.mergeCells('A2:F2');
        const infoCell = worksheet.getCell('A2');
        infoCell.value = `Valor Base PJES: R$ ${parseFloat(pjesValue).toFixed(2)}`;
        infoCell.alignment = centerAlign;
        infoCell.font = { italic: true, size: 9 };

        // 3. Table Headers
        const headers = ['POSTO/GRAD', 'MATRÍCULA', 'NOME', 'COTAS PJES', 'TOTAL PJES', 'TOTAL DIÁRIAS', 'TOTAL GERAL'];
        // Note: For simplicity in excel, let's keep it flat. 
        // Or if we want detailed Diarias, we might need dynamic columns. 
        // For now, let's stick to the summary columns as in the View.

        worksheet.getRow(4).values = headers;
        worksheet.getRow(4).eachCell((cell) => {
            cell.fill = subHeaderFill;
            cell.font = { bold: true };
            cell.border = borderStyle;
            cell.alignment = centerAlign;
        });

        // Set dimensions
        worksheet.columns = [
            { width: 15 }, // Rank
            { width: 15 }, // Matr
            { width: 35 }, // Name
            { width: 12 }, // Cotas
            { width: 18 }, // Total PJES
            { width: 18 }, // Total Diarias
            { width: 20 }, // Total Geral
        ];

        // 4. Data Rows
        data.forEach((item, index) => {
            const row = worksheet.getRow(5 + index);
            row.values = [
                item.rank,
                item.id_number,
                item.is_external && item.origin_ome
                    ? `${item.war_name} (${item.origin_ome})`
                    : item.war_name,
                item.pjesCount,
                item.pjesTotal,
                item.diariaTotal,
                item.totalReceivable
            ];

            // Formatting
            row.getCell(5).numFmt = '"R$ "#,##0.00';
            row.getCell(6).numFmt = '"R$ "#,##0.00';
            row.getCell(7).numFmt = '"R$ "#,##0.00';
            row.font = { name: 'Arial', size: 10 };

            row.eachCell(cell => {
                cell.border = borderStyle;
                if (parseInt(cell.col.toString()) !== 3) cell.alignment = centerAlign; // Name left aligned default
            });
        });

        // 5. Grand Total Row
        const totalRowIndex = 5 + data.length;
        const totalPjes = data.reduce((acc: number, curr: any) => acc + curr.pjesTotal, 0);
        const totalDiarias = data.reduce((acc: number, curr: any) => acc + curr.diariaTotal, 0);
        const totalGeneral = totalPjes + totalDiarias;

        const totalRow = worksheet.getRow(totalRowIndex);
        totalRow.values = [
            'TOTAIS', '', '', '',
            totalPjes,
            totalDiarias,
            totalGeneral
        ];

        totalRow.eachCell(cell => {
            cell.font = { bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
            cell.border = borderStyle;
            if (parseInt(cell.col.toString()) >= 5) cell.numFmt = '"R$ "#,##0.00';
            cell.alignment = centerAlign;
        });

        // 6. Save
        const buffer = await workbook.xlsx.writeBuffer();
        const fileName = `FINANCEIRO_${currentMonth}.xlsx`;
        saveAs(
            new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            }),
            fileName
        );

    } catch (e) {
        console.error('Error exporting financial report', e);
        alert('Erro ao exportar relatório financeiro.');
    }
};
