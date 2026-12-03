import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, requireDb } from '../lib/firebase';
import { ScheduleBlock, ScheduleBlockReason, ScheduleBlockSource } from '../types';
import { commitInChunks } from './firestoreAudit';
import { STORAGE_KEYS, readStore, writeStore } from './storage';

const mapScheduleBlock = (r: any): ScheduleBlock => ({
    id: String(r.id),
    personnel_id: String(r.personnel_id || ''),
    date_iso: String(r.date_iso || ''),
    reason: (r.reason as ScheduleBlockReason) || 'BLOQUEIO_MANUAL',
    source: (r.source as ScheduleBlockSource) || 'ADMIN',
    note: r.note ?? null,
});

/**
 * Serviços de bloqueios manuais (`X` na grade) e futuras marcações de permuta.
 */
export const scheduleBlockService = {
    async getByMonth(monthIso: string): Promise<ScheduleBlock[]> {
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;

        if (isFirebaseConfigured && db) {
            const q = query(
                collection(db, 'schedule_blocks'),
                where('date_iso', '>=', start),
                where('date_iso', '<=', end)
            );
            const snap = await getDocs(q);
            return snap.docs
                .map((d) => mapScheduleBlock({ id: d.id, ...d.data() }))
                .sort((a, b) => a.date_iso.localeCompare(b.date_iso));
        }

        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULE_BLOCKS, []);
        return records
            .filter((r) => r.date_iso >= start && r.date_iso <= end)
            .map(mapScheduleBlock)
            .sort((a, b) => a.date_iso.localeCompare(b.date_iso));
    },

    async setBlock(
        personnelId: string,
        dateIso: string,
        reason: ScheduleBlockReason = 'BLOQUEIO_MANUAL',
        source: ScheduleBlockSource = 'ADMIN',
        note: string | null = null
    ): Promise<ScheduleBlock> {
        const docId = `${personnelId}_${dateIso}`;
        const cleanNote = note ? String(note).trim().slice(0, 300) : null;

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const payload = {
                personnel_id: personnelId,
                date_iso: dateIso,
                reason,
                source,
                note: cleanNote,
                updated_at: serverTimestamp(),
                created_at: serverTimestamp(),
            };
            await setDoc(doc(firestore, 'schedule_blocks', docId), payload, { merge: true });
            return {
                id: docId,
                personnel_id: personnelId,
                date_iso: dateIso,
                reason,
                source,
                note: cleanNote,
            };
        }

        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULE_BLOCKS, []);
        const idx = records.findIndex((r) => String(r.id) === docId);
        const item: ScheduleBlock = {
            id: docId,
            personnel_id: personnelId,
            date_iso: dateIso,
            reason,
            source,
            note: cleanNote,
        };
        if (idx !== -1) records[idx] = item;
        else records.push(item);
        writeStore(STORAGE_KEYS.SCHEDULE_BLOCKS, records);
        return item;
    },

    async removeBlock(personnelId: string, dateIso: string): Promise<void> {
        const docId = `${personnelId}_${dateIso}`;
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await deleteDoc(doc(firestore, 'schedule_blocks', docId));
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULE_BLOCKS, []);
        writeStore(
            STORAGE_KEYS.SCHEDULE_BLOCKS,
            records.filter((r) => String(r.id) !== docId)
        );
    },

    async clearMonth(monthIso: string): Promise<void> {
        const start = `${monthIso}-01`;
        const end = `${monthIso}-31`;

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const q = query(
                collection(firestore, 'schedule_blocks'),
                where('date_iso', '>=', start),
                where('date_iso', '<=', end)
            );
            const snap = await getDocs(q);
            await commitInChunks(
                snap.docs.map((d) => (batch) => {
                    batch.delete(d.ref);
                })
            );
            return;
        }

        const records = readStore<any[]>(STORAGE_KEYS.SCHEDULE_BLOCKS, []);
        writeStore(
            STORAGE_KEYS.SCHEDULE_BLOCKS,
            records.filter((r) => r.date_iso < start || r.date_iso > end)
        );
    },
};
