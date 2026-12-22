import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { MonthlyRoster } from '../types';
import { toast } from '../lib/feedback';

interface P1ExportData {
    roster: MonthlyRoster;
    activeType: 'OPERACIONAL' | 'EXPEDIENTE' | 'OFICIAIS';
    headerInfo: any;
    monthLabel: string;
}

export const exportP1ScaleToExcel = async ({ roster, activeType, headerInfo, monthLabel }: P1ExportData) => {
    try {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet(`Escala ${activeType}`);

        // 1. Configuração de Colunas
        worksheet.columns = [
            { key: 'rank', width: 15 },
            { key: 'matricula', width: 15 },
            { key: 'war_name', width: 35 },
            { key: 'days', width: 25 },
        ];

        let currentRow = 1;

        // 2. Logo (se existir)
        if (headerInfo.logo) {
            try {
                const imageId = workbook.addImage({
                    base64: headerInfo.logo,
                    extension: 'png',
                });
                worksheet.addImage(imageId, {
                    tl: { col: 1.5, row: 0 },
                    ext: { width: 80, height: 80 }
                });
                currentRow += 5; // Espaço para o logo
            } catch (e) {
                console.warn("Could not add logo to Excel", e);
            }
        }

        // 3. Cabeçalho Oficial
        const headerLines = [
            headerInfo.gov,
            headerInfo.secretaria,
            headerInfo.corporacao,
            headerInfo.diretoria,
            headerInfo.unidade,
            `(${headerInfo.comando})`,
            "",
            headerInfo.title,
            `REFERENTE AO MÊS DE ${monthLabel}`
        ];

        headerLines.forEach((text, i) => {
            const row = worksheet.getRow(currentRow + i);
            worksheet.mergeCells(currentRow + i, 1, currentRow + i, 4);
            const cell = row.getCell(1);
            cell.value = text;
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
            cell.font = {
                bold: i === 0 || i === 7 || i === 8,
                size: i === 7 ? 14 : 10,
                underline: i === 7
            };
        });
        currentRow += headerLines.length + 1;

        // 4. Filtrar Serviços
        const services = roster.services
            .filter(s => s.type === activeType)
            .sort((a, b) => a.sort_order - b.sort_order);

        // Estilos de Borda
        const thinBorder: Partial<ExcelJS.Borders> = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
        };

        services.forEach(block => {
            // Título do Bloco (Verde)
            worksheet.mergeCells(currentRow, 1, currentRow, 4);
            const titleCell = worksheet.getCell(currentRow, 1);
            titleCell.value = `${block.title} - ${monthLabel}`;
            titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
            titleCell.font = { bold: true, size: 11 };
            titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
            titleCell.border = thinBorder;
            currentRow++;

            // Info do Turno (Amarelo)
            worksheet.mergeCells(currentRow, 1, currentRow, 4);
            const infoCell = worksheet.getCell(currentRow, 1);
            infoCell.value = `HORÁRIO: ${block.shift_time}    |    REGIME: ${block.shift_pattern}`;
            infoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
            infoCell.font = { bold: true, size: 9 };
            infoCell.alignment = { horizontal: 'center', vertical: 'middle' };
            infoCell.border = thinBorder;
            currentRow++;

            // Cabeçalho da Tabela
            const tableHeaders = ['POSTO/GRAD', 'MATRÍCULA', 'NOME DE GUERRA', 'DIAS'];
            const headerRow = worksheet.getRow(currentRow);
            headerRow.values = tableHeaders;
            headerRow.eachCell(cell => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
                cell.font = { bold: true, size: 9 };
                cell.border = thinBorder;
                cell.alignment = { horizontal: 'center' };
            });
            currentRow++;

            // Linhas de Efetivo
            block.roster_lines.forEach(line => {
                line.assignments.forEach((assign, idx) => {
                    const row = worksheet.getRow(currentRow);
                    row.getCell(1).value = assign.rank || '---';
                    row.getCell(2).value = assign.matricula || '---';
                    row.getCell(3).value = assign.war_name;

                    // Merge para os Dias se houver múltiplos assinalados na mesma linha
                    if (idx === 0) {
                        const daysCell = row.getCell(4);
                        daysCell.value = line.days;
                        daysCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                        if (line.assignments.length > 1) {
                            worksheet.mergeCells(currentRow, 4, currentRow + line.assignments.length - 1, 4);
                        }
                    }

                    row.eachCell(cell => {
                        cell.border = thinBorder;
                        cell.font = { size: 10 };
                        if (cell.address.startsWith('C')) cell.font.bold = true;
                    });
                    currentRow++;
                });
            });
            currentRow++; // Espaço entre blocos
        });

        // 5. Assinaturas
        currentRow += 2;
        worksheet.mergeCells(currentRow, 1, currentRow, 2);
        worksheet.mergeCells(currentRow, 3, currentRow, 4);

        const sign1 = worksheet.getCell(currentRow, 1);
        sign1.value = headerInfo.chefe_p1 || "Chefe da P1";
        sign1.font = { bold: true, size: 10 };
        sign1.alignment = { horizontal: 'center' };
        sign1.border = { top: { style: 'thin' } };

        const sign2 = worksheet.getCell(currentRow, 3);
        sign2.value = headerInfo.comandante_unidade || "Comandante da Unidade";
        sign2.font = { bold: true, size: 10 };
        sign2.alignment = { horizontal: 'center' };
        sign2.border = { top: { style: 'thin' } };

        // 6. Gerar e Salvar
        const buffer = await workbook.xlsx.writeBuffer();
        const fileName = `Escala_P1_${activeType}_${monthLabel}.xlsx`.replace(/\s+/g, '_');
        const blob = new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        saveAs(blob, fileName);

    } catch (e) {
        console.error("Error exporting P1 Excel", e);
        toast.error("Erro ao gerar arquivo Excel.");
    }
};
