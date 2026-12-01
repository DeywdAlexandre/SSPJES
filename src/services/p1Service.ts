import { P1Absence, P1Vacation } from '../types';
import { personnelService } from './personnelService';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviços de P1 (Férias, Afastamentos, Escalas Ordinárias e Boletim Interno).
 * Ponto de integração futuro: coleções P1 no Firebase Firestore.
 */
export const p1Service = {
    async getVacations(): Promise<P1Vacation[]> {
        const records = readStore<any[]>(STORAGE_KEYS.P1_VACATIONS, []);
        return records
            .map(r => ({
                id: String(r.id),
                personnel_id: String(r.personnel_id),
                month: Number(r.month),
                year: Number(r.year),
            }))
            .sort((a, b) => a.year - b.year || a.month - b.month);
    },

    async addVacation(personnelId: string, month: number, year: number) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_VACATIONS, []);
        const existing = records.find(
            r => String(r.personnel_id) === String(personnelId) && Number(r.month) === month && Number(r.year) === year
        );
        if (existing) return existing;

        const created = {
            id: generateId('vac'),
            personnel_id: personnelId,
            month,
            year,
            published_in_bi_id: '',
        };
        records.push(created);
        writeStore(STORAGE_KEYS.P1_VACATIONS, records);
        return created;
    },

    async removeVacation(personnelId: string, month: number, year: number) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_VACATIONS, []);
        writeStore(
            STORAGE_KEYS.P1_VACATIONS,
            records.filter(
                r =>
                    !(
                        String(r.personnel_id) === String(personnelId) &&
                        Number(r.month) === month &&
                        Number(r.year) === year
                    )
            )
        );
    },

    async getAbsences(): Promise<P1Absence[]> {
        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        return records
            .map(r => ({
                id: String(r.id),
                personnel_id: String(r.personnel_id),
                type: r.type,
                start_date: r.start_date,
                end_date: r.end_date || null,
                observations: r.observations || null,
            }))
            .sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
    },

    async addAbsence(
        personnelId: string,
        type: string,
        start: string,
        end: string | null,
        obs: string | null
    ) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        const created = {
            id: generateId('abs'),
            personnel_id: personnelId,
            type,
            start_date: start,
            end_date: end || '',
            observations: obs || '',
            published_in_bi_id: '',
        };
        records.push(created);
        writeStore(STORAGE_KEYS.P1_ABSENCES, records);
        return created;
    },

    async updateAbsence(
        id: string,
        personnelId: string,
        type: string,
        start: string,
        end: string | null,
        obs: string | null
    ) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = {
            ...records[idx],
            personnel_id: personnelId,
            type,
            start_date: start,
            end_date: end || '',
            observations: obs || '',
        };
        writeStore(STORAGE_KEYS.P1_ABSENCES, records);
        return records[idx];
    },

    async deleteAbsence(id: string) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        writeStore(
            STORAGE_KEYS.P1_ABSENCES,
            records.filter(r => String(r.id) !== String(id))
        );
    },

    async getUnpublishedVacations(year: number, month: number) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_VACATIONS, []);
        const allPersonnel = await personnelService.getAll(true);
        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return records
            .filter(
                r =>
                    Number(r.year) === year &&
                    Number(r.month) === month &&
                    (!r.published_in_bi_id || r.published_in_bi_id === '')
            )
            .map(r => {
                const person = pMap.get(String(r.personnel_id));
                return {
                    id: String(r.id),
                    personnel: r.personnel_id,
                    year: Number(r.year),
                    month: Number(r.month),
                    expand: {
                        personnel: person,
                    },
                };
            });
    },

    async markVacationPublished(id: string, biId: string) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_VACATIONS, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx !== -1) {
            records[idx] = { ...records[idx], published_in_bi_id: biId };
            writeStore(STORAGE_KEYS.P1_VACATIONS, records);
        }
    },
};

export const p1AbsenceService = {
    async getUnpublished() {
        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        const allPersonnel = await personnelService.getAll(true);
        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return records
            .filter(r => !r.published_in_bi_id || r.published_in_bi_id === '')
            .map(r => {
                const person = pMap.get(String(r.personnel_id));
                return {
                    id: String(r.id),
                    personnel_id: String(r.personnel_id),
                    personnel: String(r.personnel_id),
                    type: r.type,
                    start_date: r.start_date,
                    end_date: r.end_date || null,
                    observations: r.observations || null,
                    expand: {
                        personnel: person,
                    },
                };
            });
    },

    async markPublished(id: string, biId: string) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx !== -1) {
            records[idx] = { ...records[idx], published_in_bi_id: biId };
            writeStore(STORAGE_KEYS.P1_ABSENCES, records);
        }
    },
};

export const rosterService = {
    async getByMonth(monthIso: string): Promise<any[]> {
        const blocks = readStore<any[]>(STORAGE_KEYS.P1_SERVICE_BLOCKS, []).filter(
            b => b.roster_id === monthIso
        );
        if (blocks.length === 0) return [];

        const lines = readStore<any[]>(STORAGE_KEYS.P1_ROSTER_LINES, []);
        const assigns = readStore<any[]>(STORAGE_KEYS.P1_ROSTER_ASSIGNMENTS, []);
        const allPersonnel = await personnelService.getAll(true);
        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return blocks
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
            .map(b => {
                const blockLines = lines
                    .filter(l => String(l.block_id) === String(b.id))
                    .map(l => {
                        const lineAssigns = assigns
                            .filter(a => String(a.line_id) === String(l.id))
                            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
                            .map(a => ({
                                id: String(a.id),
                                line: String(l.id),
                                personnel: a.personnel_id || null,
                                role: a.role || '',
                                sort_order: Number(a.sort_order) || 0,
                                expand: a.personnel_id
                                    ? { personnel: pMap.get(String(a.personnel_id)) }
                                    : undefined,
                            }));

                        return {
                            id: String(l.id),
                            block: String(b.id),
                            days: l.days || '',
                            expand: {
                                p1_roster_assignments_via_line: lineAssigns,
                            },
                        };
                    });

                return {
                    id: String(b.id),
                    roster_id: b.roster_id,
                    type: b.type || 'OPERACIONAL',
                    title: b.title || '',
                    shift_pattern: b.shift_pattern || '',
                    shift_time: b.shift_time || '',
                    sort_order: Number(b.sort_order) || 0,
                    expand: {
                        p1_roster_lines_via_block: blockLines,
                    },
                };
            });
    },

    async saveRoster(monthIso: string, services: any[]) {
        const blocks = readStore<any[]>(STORAGE_KEYS.P1_SERVICE_BLOCKS, []);
        const lines = readStore<any[]>(STORAGE_KEYS.P1_ROSTER_LINES, []);
        const assigns = readStore<any[]>(STORAGE_KEYS.P1_ROSTER_ASSIGNMENTS, []);

        const removedBlockIds = new Set(
            blocks.filter(b => b.roster_id === monthIso).map(b => String(b.id))
        );
        const removedLineIds = new Set(
            lines.filter(l => removedBlockIds.has(String(l.block_id))).map(l => String(l.id))
        );

        const nextBlocks = blocks.filter(b => b.roster_id !== monthIso);
        const nextLines = lines.filter(l => !removedBlockIds.has(String(l.block_id)));
        const nextAssigns = assigns.filter(a => !removedLineIds.has(String(a.line_id)));

        for (const service of services) {
            const blockId = service.id || generateId('blk');
            nextBlocks.push({
                id: blockId,
                roster_id: monthIso,
                type: service.type || 'OPERACIONAL',
                title: service.title || '',
                shift_pattern: service.shift_pattern || '',
                shift_time: service.shift_time || '',
                sort_order: Number(service.sort_order) || 0,
            });

            for (const line of service.roster_lines || []) {
                const lineId = line.id || generateId('ln');
                nextLines.push({
                    id: lineId,
                    block_id: blockId,
                    days: line.days || '',
                });

                for (const assign of line.assignments || []) {
                    nextAssigns.push({
                        id: assign.id || generateId('asg'),
                        line_id: lineId,
                        personnel_id: assign.personnel_id || null,
                        role: assign.role || '',
                        sort_order: Number(assign.sort_order) || 0,
                    });
                }
            }
        }

        writeStore(STORAGE_KEYS.P1_SERVICE_BLOCKS, nextBlocks);
        writeStore(STORAGE_KEYS.P1_ROSTER_LINES, nextLines);
        writeStore(STORAGE_KEYS.P1_ROSTER_ASSIGNMENTS, nextAssigns);
    },
};

export const boletimService = {
    async getAll(): Promise<any[]> {
        const records = readStore<any[]>(STORAGE_KEYS.P1_BOLETINS, []);
        return [...records].sort(
            (a, b) => Number(b.year) - Number(a.year) || Number(b.number) - Number(a.number)
        );
    },

    async create(data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_BOLETINS, []);
        const created = {
            id: data.id || generateId('bi'),
            number: Number(data.number) || 1,
            year: Number(data.year) || new Date().getFullYear(),
            date_iso: data.date_iso || '',
            status: 'RASCUNHO' as const,
        };
        records.push(created);
        writeStore(STORAGE_KEYS.P1_BOLETINS, records);
        return created;
    },

    async update(id: string, data: any) {
        const records = readStore<any[]>(STORAGE_KEYS.P1_BOLETINS, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.P1_BOLETINS, records);
        return records[idx];
    },

    async delete(id: string) {
        const sections = readStore<any[]>(STORAGE_KEYS.P1_BOLETIN_SECTIONS, []);
        writeStore(
            STORAGE_KEYS.P1_BOLETIN_SECTIONS,
            sections.filter(s => String(s.boletim_id) !== String(id))
        );

        const boletins = readStore<any[]>(STORAGE_KEYS.P1_BOLETINS, []);
        writeStore(
            STORAGE_KEYS.P1_BOLETINS,
            boletins.filter(b => String(b.id) !== String(id))
        );
    },

    async getSections(boletimId: string): Promise<any[]> {
        const sections = readStore<any[]>(STORAGE_KEYS.P1_BOLETIN_SECTIONS, []);
        return sections
            .filter(s => String(s.boletim_id) === String(boletimId))
            .sort(
                (a, b) =>
                    Number(a.part_number) - Number(b.part_number) ||
                    (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)
            );
    },

    async upsertSection(boletimId: string, partNumber: number, title: string, content: string) {
        const sections = readStore<any[]>(STORAGE_KEYS.P1_BOLETIN_SECTIONS, []);
        const idx = sections.findIndex(
            s =>
                String(s.boletim_id) === String(boletimId) &&
                Number(s.part_number) === partNumber &&
                s.section_title === title
        );

        if (idx !== -1) {
            sections[idx] = { ...sections[idx], content };
            writeStore(STORAGE_KEYS.P1_BOLETIN_SECTIONS, sections);
            return sections[idx];
        }

        const created = {
            id: generateId('bis'),
            boletim_id: boletimId,
            part_number: partNumber,
            section_title: title,
            content,
            sort_order: 0,
        };
        sections.push(created);
        writeStore(STORAGE_KEYS.P1_BOLETIN_SECTIONS, sections);
        return created;
    },
};
