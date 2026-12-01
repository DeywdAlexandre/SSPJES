import { personnelService } from '../services';

export interface PersonnelCSV {
    rank: string;
    idNumber: string;
    warName: string;
    fullName: string;
}

export const importPersonnelFromCSV = async (csvContent: string, clearFirst: boolean = false) => {
    if (clearFirst) {
        if (confirm("ATENÇÃO: A limpeza total de pessoal pode afetar relações existentes. Deseja realmente enviar TODO o efetivo atual para a lixeira antes?")) {
            console.log('Limpando tabela personnel antes da importação...');
            const all = await personnelService.getAll();
            for (const p of all) {
                await personnelService.delete(p.id);
            }
        }
    }

    const lines = csvContent.split('\n');
    let countScale = 0;
    let countNames = 0;
    let errors = 0;
    let firstError = "";

    console.log(`Iniciando importação de ${lines.length} linhas...`);

    for (const line of lines) {
        if (!line.trim()) continue;
        const parts = line.split(';').map(p => p.trim());

        // Formato 1: Escala (Identificado por MT na primeira coluna ou cabeçalho)
        if (parts.length >= 5 && (parts[0] === 'MT' || parts[0] === '0')) {
            const rank = parts[2];
            const idNumber = parts[3];
            const warName = parts[4];

            if (rank && idNumber && warName) {
                try {
                    const allCurrent = await personnelService.getAll();
                    const existing = allCurrent.find(p => p.id_number === idNumber);

                    if (!existing) {
                        await personnelService.create({
                            rank, id_number: idNumber, war_name: warName, current_status: 'ATIVO'
                        });
                        countScale++;
                    }
                } catch (err: any) {
                    errors++;
                    if (!firstError) firstError = err.message || String(err);
                    console.error('Erro escala:', err);
                }
            }
        }
        // Formato 2: TABELA_NOME (Ordem real: Guerra; Completo; Posto; Matrícula; Função)
        else if (parts.length >= 5 && !parts[0].includes('NOME DE GUERRA')) {
            const warName = parts[0];
            const fullName = parts[1]; // MUDADO: parts[1] é o nome completo
            const rank = parts[2];
            const idNumber = parts[3]; // MUDADO: parts[3] é a matrícula
            const role = parts[4];

            // Se a matrícula (parts[3]) for válida
            if (idNumber && idNumber.length >= 4) {
                try {
                    const allCurrent = await personnelService.getAll();
                    const existing = allCurrent.find(p => p.id_number === idNumber);

                    if (existing) {
                        await personnelService.update(existing.id, {
                            full_name: fullName,
                            role: role,
                            rank: (existing.rank === "" || !existing.rank) ? rank : existing.rank,
                            war_name: (existing.war_name === "" || !existing.war_name) ? warName : existing.war_name
                        });
                    } else {
                        await personnelService.create({
                            id_number: idNumber,
                            rank: rank || '',
                            war_name: warName || '',
                            full_name: fullName || '',
                            role: role || '',
                            current_status: 'ATIVO'
                        });
                    }
                    countNames++;
                } catch (err: any) {
                    errors++;
                    if (!firstError) firstError = err.message || String(err);
                    console.error('Erro nomes:', err);
                }
            }
        }
    }
    console.log(`Importação finalizada. Escala: ${countScale}, Nomes: ${countNames}, Erros: ${errors}`);

    let msg = `Importação concluída!\n- Policiais na Escala: ${countScale}\n- Nomes/Funções Atualizados: ${countNames}\n- Linhas com Erro/Ignoradas: ${errors}`;
    if (firstError) msg += `\n\nExemplo de erro: ${firstError}`;

    alert(msg);
};
