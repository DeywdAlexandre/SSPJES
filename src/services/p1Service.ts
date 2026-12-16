import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    setDoc,
    updateDoc,
    where,
} from 'firebase/firestore';
import { P1Absence, P1Vacation } from '../types';
import { db, isFirebaseConfigured, requireDb, stripUndefined } from '../lib/firebase';
import { commitInChunks } from './firestoreAudit';
import { DEFAULT_SERVICE_CACHE_TTL_MS, getCached, invalidateCachePrefix } from './memoryCache';
import { personnelService } from './personnelService';
import { STORAGE_KEYS, generateId, readStore, writeStore } from './storage';

/**
 * Serviços de P1 (Férias, Afastamentos, Escalas Ordinárias e Boletim Interno).
 * Usa Cloud Firestore quando configurado ou `localStorage` em fallback.
 */
export const p1Service = {
    async getVacations(minYear?: number): Promise<P1Vacation[]> {
        const cacheKey = minYear !== undefined ? `p1_vacations:${minYear}` : 'p1_vacations:all';
        const records =
            isFirebaseConfigured && db
                ? await getCached(cacheKey, DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                      const q =
                          minYear !== undefined
                              ? query(collection(db!, 'p1_vacations'), where('year', '>=', minYear))
                              : collection(db!, 'p1_vacations');
                      const snap = await getDocs(q);
                      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                  })
                : readStore<any[]>(STORAGE_KEYS.P1_VACATIONS, []);

        return records
            .filter((r: any) => minYear === undefined || Number(r.year) >= minYear)
            .map((r: any) => ({
                id: String(r.id),
                personnel_id: String(r.personnel_id),
                month: Number(r.month),
                year: Number(r.year),
            }))
            .sort((a, b) => a.year - b.year || a.month - b.month);
    },

    async addVacation(personnelId: string, month: number, year: number) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const docId = `${year}_${month}_${personnelId}`;
            const ref = doc(firestore, 'p1_vacations', docId);
            const snap = await getDoc(ref);
            if (snap.exists()) {
                return { id: snap.id, ...snap.data() };
            }
            const payload = {
                personnel_id: personnelId,
                month,
                year,
                published_in_bi_id: '',
            };
            await setDoc(ref, payload);
            invalidateCachePrefix('p1_vacations:');
            return { id: docId, ...payload };
        }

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
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const docId = `${year}_${month}_${personnelId}`;
            await deleteDoc(doc(firestore, 'p1_vacations', docId)).catch(() => {});

            const q = query(
                collection(firestore, 'p1_vacations'),
                where('personnel_id', '==', personnelId),
                where('month', '==', month),
                where('year', '==', year)
            );
            const snap = await getDocs(q);
            await commitInChunks(
                snap.docs.map((d) => (batch) => {
                    batch.delete(d.ref);
                })
            );
            invalidateCachePrefix('p1_vacations:');
            return;
        }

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

    async getAbsences(activeSinceIso?: string): Promise<P1Absence[]> {
        const cacheKey = activeSinceIso ? `p1_absences:${activeSinceIso}` : 'p1_absences:all';
        const records =
            isFirebaseConfigured && db
                ? await getCached(cacheKey, DEFAULT_SERVICE_CACHE_TTL_MS, async () => {
                      if (!activeSinceIso) {
                          const snap = await getDocs(collection(db!, 'p1_absences'));
                          return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                      }
                      const [openEmptySnap, openNullSnap, recentSnap] = await Promise.all([
                          getDocs(query(collection(db!, 'p1_absences'), where('end_date', '==', ''))),
                          getDocs(query(collection(db!, 'p1_absences'), where('end_date', '==', null))),
                          getDocs(
                              query(
                                  collection(db!, 'p1_absences'),
                                  where('end_date', '>=', activeSinceIso)
                              )
                          ),
                      ]);
                      const dedup = new Map<string, any>();
                      for (const snap of [openEmptySnap, openNullSnap, recentSnap]) {
                          for (const d of snap.docs) {
                              dedup.set(d.id, { id: d.id, ...d.data() });
                          }
                      }
                      return Array.from(dedup.values());
                  })
                : readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);

        return records
            .filter(
                (r: any) =>
                    !activeSinceIso || !r.end_date || String(r.end_date) >= activeSinceIso
            )
            .map((r: any) => ({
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
        const id = generateId('abs');
        const payload = {
            personnel_id: personnelId,
            type,
            start_date: start,
            end_date: end || '',
            observations: obs || '',
            published_in_bi_id: '',
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'p1_absences', id), payload);
            invalidateCachePrefix('p1_absences:');
            return { id, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        const created = { id, ...payload };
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
        const patch = {
            personnel_id: personnelId,
            type,
            start_date: start,
            end_date: end || '',
            observations: obs || '',
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'p1_absences', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            await updateDoc(ref, patch);
            invalidateCachePrefix('p1_absences:');
            return { id: snap.id, ...snap.data(), ...patch };
        }

        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...patch };
        writeStore(STORAGE_KEYS.P1_ABSENCES, records);
        return records[idx];
    },

    async deleteAbsence(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'p1_absences', id));
            invalidateCachePrefix('p1_absences:');
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []);
        writeStore(
            STORAGE_KEYS.P1_ABSENCES,
            records.filter(r => String(r.id) !== String(id))
        );
    },

    async getUnpublishedVacations(year: number, month: number) {
        const [records, allPersonnel] = await Promise.all([
            (async () => {
                if (isFirebaseConfigured && db) {
                    const q = query(
                        collection(db, 'p1_vacations'),
                        where('year', '==', year),
                        where('month', '==', month),
                        where('published_in_bi_id', '==', '')
                    );
                    const snap = await getDocs(q);
                    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                }
                return readStore<any[]>(STORAGE_KEYS.P1_VACATIONS, []).filter(
                    r =>
                        Number(r.year) === year &&
                        Number(r.month) === month &&
                        (!r.published_in_bi_id || r.published_in_bi_id === '')
                );
            })(),
            personnelService.getAll(true),
        ]);

        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return records.map((r: any) => {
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
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await updateDoc(doc(firestore, 'p1_vacations', id), { published_in_bi_id: biId });
            invalidateCachePrefix('p1_vacations:');
            return;
        }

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
        const [records, allPersonnel] = await Promise.all([
            (async () => {
                if (isFirebaseConfigured && db) {
                    const q = query(
                        collection(db, 'p1_absences'),
                        where('published_in_bi_id', '==', '')
                    );
                    const snap = await getDocs(q);
                    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                }
                return readStore<any[]>(STORAGE_KEYS.P1_ABSENCES, []).filter(
                    r => !r.published_in_bi_id || r.published_in_bi_id === ''
                );
            })(),
            personnelService.getAll(true),
        ]);

        const pMap = new Map(allPersonnel.map(p => [p.id, p]));

        return records.map((r: any) => {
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
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await updateDoc(doc(firestore, 'p1_absences', id), { published_in_bi_id: biId });
            invalidateCachePrefix('p1_absences:');
            return;
        }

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
        if (isFirebaseConfigured && db) {
            const snap = await getDoc(doc(db, 'p1_rosters', monthIso));
            if (!snap.exists()) return [];

            const rawServices = (snap.data()?.services || []) as any[];
            if (rawServices.length === 0) return [];

            const allPersonnel = await personnelService.getAll(true);
            const pMap = new Map(allPersonnel.map(p => [p.id, p]));

            return [...rawServices]
                .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
                .map((b) => {
                    const blockLines = (b.roster_lines || []).map((l: any) => {
                        const lineAssigns = [...(l.assignments || [])]
                            .sort((a: any, b: any) => (a.sort_order || 0) - (b.sort_order || 0))
                            .map((a: any) => ({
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
                        roster_id: b.roster_id || monthIso,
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
        }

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
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const normalizedServices = services.map((service, sIdx) => {
                const blockId = service.id || generateId('blk');
                return {
                    id: blockId,
                    roster_id: monthIso,
                    type: service.type || 'OPERACIONAL',
                    title: service.title || '',
                    shift_pattern: service.shift_pattern || '',
                    shift_time: service.shift_time || '',
                    sort_order: Number(service.sort_order ?? sIdx) || 0,
                    roster_lines: (service.roster_lines || []).map((line: any) => {
                        const lineId = line.id || generateId('ln');
                        return {
                            id: lineId,
                            block_id: blockId,
                            days: line.days || '',
                            assignments: (line.assignments || []).map((assign: any, aIdx: number) => ({
                                id: assign.id || generateId('asg'),
                                line_id: lineId,
                                personnel_id: assign.personnel_id || null,
                                role: assign.role || '',
                                sort_order: Number(assign.sort_order ?? aIdx) || 0,
                            })),
                        };
                    }),
                };
            });

            await setDoc(
                doc(firestore, 'p1_rosters', monthIso),
                stripUndefined({
                    id: monthIso,
                    updated_at: new Date().toISOString(),
                    services: normalizedServices,
                })
            );
            return;
        }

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
    async getAll(maxItems = 60): Promise<any[]> {
        const records =
            isFirebaseConfigured && db
                ? await getCached(
                      `p1_boletins:${maxItems}`,
                      DEFAULT_SERVICE_CACHE_TTL_MS,
                      async () => {
                          const q = query(
                              collection(db!, 'p1_boletins'),
                              orderBy('year', 'desc'),
                              limit(maxItems)
                          );
                          const snap = await getDocs(q);
                          return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                      }
                  )
                : readStore<any[]>(STORAGE_KEYS.P1_BOLETINS, []);

        return [...records]
            .sort((a: any, b: any) => Number(b.year) - Number(a.year) || Number(b.number) - Number(a.number))
            .slice(0, maxItems);
    },

    async create(data: any) {
        const id = data.id || generateId('bi');
        const payload = {
            number: Number(data.number) || 1,
            year: Number(data.year) || new Date().getFullYear(),
            date_iso: data.date_iso || '',
            status: 'RASCUNHO' as const,
        };

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await setDoc(doc(firestore, 'p1_boletins', id), payload);
            invalidateCachePrefix('p1_boletins:');
            return { id, ...payload };
        }

        const records = readStore<any[]>(STORAGE_KEYS.P1_BOLETINS, []);
        const created = { id, ...payload };
        records.push(created);
        writeStore(STORAGE_KEYS.P1_BOLETINS, records);
        return created;
    },

    async update(id: string, data: any) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'p1_boletins', id);
            const snap = await getDoc(ref);
            if (!snap.exists()) return null;
            const patch = stripUndefined({ ...data });
            delete patch.id;
            await updateDoc(ref, patch);
            invalidateCachePrefix('p1_absences:');
            invalidateCachePrefix('p1_boletins:');
            return { id: snap.id, ...snap.data(), ...patch };
        }

        const records = readStore<any[]>(STORAGE_KEYS.P1_BOLETINS, []);
        const idx = records.findIndex(r => String(r.id) === String(id));
        if (idx === -1) return null;
        records[idx] = { ...records[idx], ...data, id: records[idx].id };
        writeStore(STORAGE_KEYS.P1_BOLETINS, records);
        return records[idx];
    },

    async delete(id: string) {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const sectionsSnap = await getDocs(collection(firestore, 'p1_boletins', id, 'sections'));
            const ops = [
                ...sectionsSnap.docs.map((d) => (batch: any) => {
                    batch.delete(d.ref);
                }),
                (batch: any) => {
                    batch.delete(doc(firestore, 'p1_boletins', id));
                },
            ];
            await commitInChunks(ops);
            invalidateCachePrefix('p1_boletins:');
            return;
        }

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
        if (isFirebaseConfigured && db) {
            const snap = await getDocs(collection(db, 'p1_boletins', boletimId, 'sections'));
            return snap.docs
                .map((d) => ({ id: d.id, boletim_id: boletimId, ...d.data() }))
                .sort(
                    (a: any, b: any) =>
                        Number(a.part_number) - Number(b.part_number) ||
                        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)
                );
        }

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
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const sectionId = `part_${partNumber}`;
            const payload = {
                boletim_id: boletimId,
                part_number: partNumber,
                section_title: title,
                content,
                sort_order: 0,
            };
            await setDoc(doc(firestore, 'p1_boletins', boletimId, 'sections', sectionId), payload, {
                merge: true,
            });
            return { id: sectionId, ...payload };
        }

        const sections = readStore<any[]>(STORAGE_KEYS.P1_BOLETIN_SECTIONS, []);
        const idx = sections.findIndex(
            s =>
                String(s.boletim_id) === String(boletimId) &&
                Number(s.part_number) === partNumber
        );

        if (idx !== -1) {
            sections[idx] = { ...sections[idx], section_title: title, content };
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
