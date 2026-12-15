import { createHash } from 'crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { parseRosterForMonth } from '../domain/conflicts.js';
import { McpDataStore } from '../domain/firestoreData.js';
import { onlyDigits } from '../domain/search.js';
import { errResult, okJson } from './helpers.js';

function getRecifeDateStrings(): { todayIso: string; tomorrowIso: string; plus6Iso: string; currentMonthIso: string } {
    const recifeNowMs = Date.now() - 3 * 60 * 60 * 1000;
    const dayMs = 24 * 60 * 60 * 1000;
    const todayIso = new Date(recifeNowMs).toISOString().slice(0, 10);
    const tomorrowIso = new Date(recifeNowMs + dayMs).toISOString().slice(0, 10);
    const plus6Iso = new Date(recifeNowMs + 6 * dayMs).toISOString().slice(0, 10);
    return {
        todayIso,
        tomorrowIso,
        plus6Iso,
        currentMonthIso: todayIso.slice(0, 7),
    };
}

export function registerTropaReadTool(server: McpServer, store: McpDataStore): void {
    server.registerTool(
        'consultar_minha_escala',
        {
            title: 'Consultar Minha Escala (Modo Tropa)',
            description:
                'Consulta sanitizada da escala individual do policial pela matrícula funcional (Ordinária, PJES, Diárias, Permutas/Bloqueios, Férias e Cotas) com hash_escala determinístico para detecção de alterações em alertas automáticos. Não expõe dados pessoais sensíveis, CNH, telefone nem observações internas.',
            inputSchema: {
                matricula: z
                    .string()
                    .min(4)
                    .describe('Matrícula funcional do policial (ex: 107643-4 ou 1076434).'),
                month_iso: z
                    .string()
                    .regex(/^\d{4}-\d{2}$/)
                    .optional()
                    .describe('Mês de referência YYYY-MM. Se omitido, usa o mês atual (UTC-3 Recife).'),
            },
        },
        async ({ matricula, month_iso }) => {
            const { todayIso, tomorrowIso, plus6Iso, currentMonthIso } = getRecifeDateStrings();
            const monthIso = month_iso || currentMonthIso;
            const digitsInput = onlyDigits(matricula);

            if (digitsInput.length < 5) {
                return errResult(
                    'Informe a matrícula funcional completa com pelo menos 5 dígitos (ex: 107643-4).'
                );
            }

            const bundle = await store.getCachedReferenceBundle(monthIso);
            const rawTrimmed = matricula.trim().toUpperCase();
            const person = bundle.people.find((p) => {
                const pDigits = onlyDigits(p.id_number);
                return (
                    (pDigits.length > 0 && pDigits === digitsInput) ||
                    p.id_number.trim().toUpperCase() === rawTrimmed
                );
            });

            if (!person) {
                return errResult(
                    `Matrícula "${matricula}" não encontrada no efetivo ativo. Confira todos os dígitos (ex: 107643-4).`
                );
            }

            const slice = await store.getPersonMonthScheduleSlice(person.id, monthIso);
            const rosterParsed = parseRosterForMonth(bundle.roster);

            const shiftByAbbr = new Map(
                bundle.shiftTypes.map((st) => [st.abbreviation.trim().toUpperCase(), st])
            );
            const diariaById = new Map(bundle.diariaTypes.map((dt) => [dt.id, dt]));
            const diariaByAbbr = new Map(
                bundle.diariaTypes.map((dt) => [dt.abbreviation.trim().toUpperCase(), dt])
            );

            const keyPrefix = `${person.id}-`;
            const escala_ordinaria: Array<{
                date_iso: string;
                type: string;
                title: string;
                shift_time: string;
            }> = [];

            for (const [key, entries] of Object.entries(rosterParsed.ordinaryEntriesByPersonDay)) {
                if (!key.startsWith(keyPrefix)) continue;
                const dayNum = Number(key.slice(keyPrefix.length));
                if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) continue;
                const dateIso = `${monthIso}-${String(dayNum).padStart(2, '0')}`;
                for (const entry of entries) {
                    escala_ordinaria.push({
                        date_iso: dateIso,
                        type: entry.type,
                        title: entry.title,
                        shift_time: entry.shift_time,
                    });
                }
            }
            escala_ordinaria.sort((a, b) =>
                a.date_iso === b.date_iso
                    ? a.title.localeCompare(b.title)
                    : a.date_iso.localeCompare(b.date_iso)
            );

            const escalas_pjes = [...slice.pjesSchedules]
                .sort((a, b) => a.date_iso.localeCompare(b.date_iso))
                .map((s) => {
                    const code = s.shift_code.trim().toUpperCase();
                    const st = shiftByAbbr.get(code);
                    return {
                        date_iso: s.date_iso,
                        modality_code: s.shift_code,
                        modality_name: st?.name || s.shift_code,
                        start_time: st?.start_time || null,
                        end_time: st?.end_time || null,
                    };
                });

            const escalas_diarias = [...slice.diariaSchedules]
                .sort((a, b) => a.date_iso.localeCompare(b.date_iso))
                .map((d) => {
                    const dt =
                        diariaById.get(d.diaria_type) ||
                        diariaByAbbr.get(d.diaria_type.trim().toUpperCase());
                    return {
                        date_iso: d.date_iso,
                        diaria_id: d.diaria_type,
                        modality_code: dt?.abbreviation || d.diaria_type,
                        modality_name: dt?.name || d.diaria_type,
                        start_time: dt?.start_time || null,
                        end_time: dt?.end_time || null,
                    };
                });

            const permutas_e_bloqueios = [...slice.scheduleBlocks]
                .sort((a, b) => a.date_iso.localeCompare(b.date_iso))
                .map((b) => ({
                    date_iso: b.date_iso,
                    reason: b.reason,
                    source: b.source,
                }));

            const volSrc = slice.volunteerDoc ?? person;
            const cotas = {
                pjes_voluntario: Boolean(volSrc.is_volunteer),
                pjes_cota_limite: volSrc.is_volunteer ? volSrc.quota_limit : 0,
                pjes_escaladas_mes: escalas_pjes.length,
                diaria_voluntario: Boolean(volSrc.is_diaria_volunteer),
                diaria_cota_limite: volSrc.is_diaria_volunteer ? volSrc.diaria_quota_limit : 0,
                diarias_escaladas_mes: escalas_diarias.length,
            };

            const classifyWhen = (dateIso: string): 'HOJE' | 'AMANHÃ' | 'PRÓXIMOS DIAS' => {
                if (dateIso === todayIso) return 'HOJE';
                if (dateIso === tomorrowIso) return 'AMANHÃ';
                return 'PRÓXIMOS DIAS';
            };

            const inNext7Days = (dateIso: string) => dateIso >= todayIso && dateIso <= plus6Iso;

            const proximos_servicos = [
                ...escala_ordinaria
                    .filter((o) => inNext7Days(o.date_iso))
                    .map((o) => ({
                        date_iso: o.date_iso,
                        quando: classifyWhen(o.date_iso),
                        categoria: 'ORDINARIA' as const,
                        descricao: o.title,
                        horario: o.shift_time || null,
                    })),
                ...escalas_pjes
                    .filter((p) => inNext7Days(p.date_iso))
                    .map((p) => ({
                        date_iso: p.date_iso,
                        quando: classifyWhen(p.date_iso),
                        categoria: 'PJES' as const,
                        descricao: `${p.modality_code} — ${p.modality_name}`,
                        horario:
                            p.start_time && p.end_time ? `${p.start_time} às ${p.end_time}` : null,
                    })),
                ...escalas_diarias
                    .filter((d) => inNext7Days(d.date_iso))
                    .map((d) => ({
                        date_iso: d.date_iso,
                        quando: classifyWhen(d.date_iso),
                        categoria: 'DIARIA' as const,
                        descricao: `${d.modality_code} — ${d.modality_name}`,
                        horario:
                            d.start_time && d.end_time ? `${d.start_time} às ${d.end_time}` : null,
                    })),
                ...permutas_e_bloqueios
                    .filter((b) => inNext7Days(b.date_iso))
                    .map((b) => ({
                        date_iso: b.date_iso,
                        quando: classifyWhen(b.date_iso),
                        categoria: 'BLOQUEIO' as const,
                        descricao: b.reason,
                        horario: null,
                    })),
            ].sort((a, b) => a.date_iso.localeCompare(b.date_iso));

            const hashPayload = {
                month_iso: monthIso,
                em_ferias_no_mes: slice.onVacation,
                cotas,
                escala_ordinaria,
                escalas_pjes,
                escalas_diarias,
                permutas_e_bloqueios,
            };
            const hash_escala = createHash('sha256')
                .update(JSON.stringify(hashPayload))
                .digest('hex')
                .slice(0, 16);

            return okJson({
                month_iso: monthIso,
                referencia_hoje: todayIso,
                hash_escala,
                policial: {
                    rank: person.rank,
                    war_name: person.war_name,
                    matricula: person.id_number,
                    is_external: person.is_external,
                    origin_ome: person.origin_ome,
                },
                em_ferias_no_mes: slice.onVacation,
                cotas,
                proximos_servicos,
                escala_ordinaria,
                escalas_pjes,
                escalas_diarias,
                permutas_e_bloqueios,
            });
        }
    );
}
