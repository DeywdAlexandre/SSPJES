import {
    collection,
    doc,
    getDoc,
    getDocs,
    limit,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, requireDb } from '../lib/firebase';
import {
    PermutaCampaign,
    PermutaCampaignStatus,
    PermutaCampaignVolunteer,
    PermutaSubmission,
} from '../types';
import { STORAGE_KEYS, readStore, writeStore } from './storage';

const randomTokenSuffix = (): string => {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < 6; i++) {
        out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
};

const normalizeDaysList = (raw: unknown): number[] => {
    if (!Array.isArray(raw)) return [];
    return Array.from(
        new Set(
            raw
                .map((n) => Number(n))
                .filter((n) => Number.isInteger(n) && n >= 1 && n <= 31)
        )
    ).sort((a, b) => a - b);
};

const toIsoString = (val: any): string | undefined => {
    if (!val) return undefined;
    if (typeof val === 'string') return val;
    if (typeof val?.toDate === 'function') return val.toDate().toISOString();
    return undefined;
};

const mapCampaign = (r: any): PermutaCampaign => ({
    id: String(r.id),
    month_iso: String(r.month_iso || ''),
    status: r.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
    volunteer_ids: Array.isArray(r.volunteer_ids) ? r.volunteer_ids.map(String) : [],
    volunteers: Array.isArray(r.volunteers)
        ? r.volunteers.map((v: any) => ({
            personnel_id: String(v.personnel_id || ''),
            rank: String(v.rank || ''),
            war_name: String(v.war_name || ''),
            id_hash_full: String(v.id_hash_full || ''),
            id_hash_last4: String(v.id_hash_last4 || ''),
            ordinary_days: normalizeDaysList(v.ordinary_days),
            office_days: normalizeDaysList(v.office_days),
        }))
        : [],
    created_at: toIsoString(r.created_at),
    updated_at: toIsoString(r.updated_at),
});

const mapSubmission = (r: any): PermutaSubmission => ({
    id: String(r.id || r.personnel_id),
    campaign_token: String(r.campaign_token || ''),
    personnel_id: String(r.personnel_id || ''),
    rank: String(r.rank || ''),
    war_name: String(r.war_name || ''),
    permuta_days: normalizeDaysList(r.permuta_days),
    no_permutas: Boolean(r.no_permutas),
    submitted_at: toIsoString(r.submitted_at) || new Date().toISOString(),
    applied_at: r.applied_at === null ? null : toIsoString(r.applied_at) ?? null,
    applied_days: Array.isArray(r.applied_days) ? normalizeDaysList(r.applied_days) : null,
    updated_by_admin: Boolean(r.updated_by_admin),
    updated_at: toIsoString(r.updated_at),
});

export const permutaService = {
    async getCampaignByMonth(monthIso: string): Promise<PermutaCampaign | null> {
        if (isFirebaseConfigured && db) {
            const q = query(
                collection(db, 'permuta_campaigns'),
                where('month_iso', '==', monthIso),
                limit(1)
            );
            const snap = await getDocs(q);
            if (snap.empty) return null;
            const d = snap.docs[0];
            return mapCampaign({ id: d.id, ...d.data() });
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_CAMPAIGNS, []);
        const found = list.find((c) => c.month_iso === monthIso);
        return found ? mapCampaign(found) : null;
    },

    async getCampaignByToken(token: string): Promise<PermutaCampaign | null> {
        if (!token) return null;
        if (isFirebaseConfigured && db) {
            const snap = await getDoc(doc(db, 'permuta_campaigns', token));
            if (!snap.exists()) return null;
            return mapCampaign({ id: snap.id, ...snap.data() });
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_CAMPAIGNS, []);
        const found = list.find((c) => String(c.id) === String(token));
        return found ? mapCampaign(found) : null;
    },

    async openOrRefreshCampaign(
        monthIso: string,
        volunteers: PermutaCampaignVolunteer[],
        existingToken?: string
    ): Promise<PermutaCampaign> {
        const token = existingToken || `${monthIso}-${randomTokenSuffix()}`;
        const volunteerIds = volunteers.map((v) => v.personnel_id);

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'permuta_campaigns', token);
            const payload = {
                id: token,
                month_iso: monthIso,
                status: 'OPEN' as PermutaCampaignStatus,
                volunteer_ids: volunteerIds,
                volunteers,
                updated_at: serverTimestamp(),
                ...(existingToken ? {} : { created_at: serverTimestamp() }),
            };
            await setDoc(ref, payload, { merge: true });
            const refreshed = await getDoc(ref);
            return mapCampaign({ id: refreshed.id, ...refreshed.data() });
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_CAMPAIGNS, []);
        const nowIso = new Date().toISOString();
        const idx = list.findIndex((c) => String(c.id) === token);
        const item: PermutaCampaign = {
            id: token,
            month_iso: monthIso,
            status: 'OPEN',
            volunteer_ids: volunteerIds,
            volunteers,
            created_at: idx !== -1 ? list[idx].created_at || nowIso : nowIso,
            updated_at: nowIso,
        };
        if (idx !== -1) list[idx] = item;
        else list.push(item);
        writeStore(STORAGE_KEYS.PERMUTA_CAMPAIGNS, list);
        return item;
    },

    async setCampaignStatus(token: string, status: PermutaCampaignStatus): Promise<void> {
        if (isFirebaseConfigured) {
            const firestore = requireDb();
            await updateDoc(doc(firestore, 'permuta_campaigns', token), {
                status,
                updated_at: serverTimestamp(),
            });
            return;
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_CAMPAIGNS, []);
        const idx = list.findIndex((c) => String(c.id) === token);
        if (idx !== -1) {
            list[idx] = { ...list[idx], status, updated_at: new Date().toISOString() };
            writeStore(STORAGE_KEYS.PERMUTA_CAMPAIGNS, list);
        }
    },

    async getSubmissionsByCampaign(token: string): Promise<PermutaSubmission[]> {
        if (!token) return [];
        if (isFirebaseConfigured && db) {
            const snap = await getDocs(collection(db, 'permuta_campaigns', token, 'submissions'));
            return snap.docs.map((d) => mapSubmission({ id: d.id, ...d.data() }));
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_SUBMISSIONS, []);
        return list
            .filter((s) => s.campaign_token === token)
            .map(mapSubmission);
    },

    async getSubmission(token: string, personnelId: string): Promise<PermutaSubmission | null> {
        if (!token || !personnelId) return null;
        if (isFirebaseConfigured && db) {
            const snap = await getDoc(doc(db, 'permuta_campaigns', token, 'submissions', personnelId));
            if (!snap.exists()) return null;
            return mapSubmission({ id: snap.id, ...snap.data() });
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_SUBMISSIONS, []);
        const found = list.find(
            (s) => s.campaign_token === token && String(s.personnel_id) === String(personnelId)
        );
        return found ? mapSubmission(found) : null;
    },

    async submitByPersonnel(
        token: string,
        payload: {
            personnel_id: string;
            rank: string;
            war_name: string;
            permuta_days: number[];
            no_permutas: boolean;
        }
    ): Promise<PermutaSubmission> {
        const cleanDays = normalizeDaysList(payload.permuta_days);
        const noPermutas = payload.no_permutas || cleanDays.length === 0;
        const nowIso = new Date().toISOString();

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'permuta_campaigns', token, 'submissions', payload.personnel_id);
            const docPayload = {
                id: payload.personnel_id,
                campaign_token: token,
                personnel_id: payload.personnel_id,
                rank: payload.rank.slice(0, 30) || 'PM',
                war_name: payload.war_name.slice(0, 80) || 'VOLUNTÁRIO',
                permuta_days: cleanDays,
                no_permutas: noPermutas,
                submitted_at: serverTimestamp(),
                applied_at: null,
                applied_days: [],
                updated_by_admin: false,
                updated_at: serverTimestamp(),
            };
            await setDoc(ref, docPayload);
            return {
                id: payload.personnel_id,
                campaign_token: token,
                personnel_id: payload.personnel_id,
                rank: docPayload.rank,
                war_name: docPayload.war_name,
                permuta_days: cleanDays,
                no_permutas: noPermutas,
                submitted_at: nowIso,
                applied_at: null,
                applied_days: [],
                updated_by_admin: false,
                updated_at: nowIso,
            };
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_SUBMISSIONS, []);
        const idx = list.findIndex(
            (s) => s.campaign_token === token && String(s.personnel_id) === String(payload.personnel_id)
        );
        const item: PermutaSubmission = {
            id: payload.personnel_id,
            campaign_token: token,
            personnel_id: payload.personnel_id,
            rank: payload.rank,
            war_name: payload.war_name,
            permuta_days: cleanDays,
            no_permutas: noPermutas,
            submitted_at: nowIso,
            applied_at: null,
            applied_days: [],
            updated_by_admin: false,
            updated_at: nowIso,
        };
        if (idx !== -1) list[idx] = item;
        else list.push(item);
        writeStore(STORAGE_KEYS.PERMUTA_SUBMISSIONS, list);
        return item;
    },

    async saveByAdmin(
        token: string,
        payload: {
            personnel_id: string;
            rank: string;
            war_name: string;
            permuta_days: number[];
            no_permutas: boolean;
        }
    ): Promise<PermutaSubmission> {
        const cleanDays = normalizeDaysList(payload.permuta_days);
        const noPermutas = payload.no_permutas || cleanDays.length === 0;
        const nowIso = new Date().toISOString();

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'permuta_campaigns', token, 'submissions', payload.personnel_id);
            const docPayload = {
                id: payload.personnel_id,
                campaign_token: token,
                personnel_id: payload.personnel_id,
                rank: payload.rank.slice(0, 30) || 'PM',
                war_name: payload.war_name.slice(0, 80) || 'VOLUNTÁRIO',
                permuta_days: cleanDays,
                no_permutas: noPermutas,
                submitted_at: nowIso,
                applied_at: null,
                applied_days: [],
                updated_by_admin: true,
                updated_at: serverTimestamp(),
            };
            await setDoc(ref, docPayload, { merge: true });
            return {
                id: payload.personnel_id,
                campaign_token: token,
                personnel_id: payload.personnel_id,
                rank: docPayload.rank,
                war_name: docPayload.war_name,
                permuta_days: cleanDays,
                no_permutas: noPermutas,
                submitted_at: nowIso,
                applied_at: null,
                applied_days: [],
                updated_by_admin: true,
                updated_at: nowIso,
            };
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_SUBMISSIONS, []);
        const idx = list.findIndex(
            (s) => s.campaign_token === token && String(s.personnel_id) === String(payload.personnel_id)
        );
        const item: PermutaSubmission = {
            id: payload.personnel_id,
            campaign_token: token,
            personnel_id: payload.personnel_id,
            rank: payload.rank,
            war_name: payload.war_name,
            permuta_days: cleanDays,
            no_permutas: noPermutas,
            submitted_at: idx !== -1 ? list[idx].submitted_at || nowIso : nowIso,
            applied_at: null,
            applied_days: [],
            updated_by_admin: true,
            updated_at: nowIso,
        };
        if (idx !== -1) list[idx] = item;
        else list.push(item);
        writeStore(STORAGE_KEYS.PERMUTA_SUBMISSIONS, list);
        return item;
    },

    async markSubmissionApplied(
        token: string,
        submission: PermutaSubmission
    ): Promise<PermutaSubmission> {
        const cleanDays = normalizeDaysList(submission.permuta_days);
        const nowIso = new Date().toISOString();

        if (isFirebaseConfigured) {
            const firestore = requireDb();
            const ref = doc(firestore, 'permuta_campaigns', token, 'submissions', submission.personnel_id);
            await updateDoc(ref, {
                applied_at: nowIso,
                applied_days: cleanDays,
                updated_at: serverTimestamp(),
            });
            return {
                ...submission,
                applied_at: nowIso,
                applied_days: cleanDays,
                updated_at: nowIso,
            };
        }

        const list = readStore<any[]>(STORAGE_KEYS.PERMUTA_SUBMISSIONS, []);
        const idx = list.findIndex(
            (s) => s.campaign_token === token && String(s.personnel_id) === String(submission.personnel_id)
        );
        const updated: PermutaSubmission = {
            ...submission,
            applied_at: nowIso,
            applied_days: cleanDays,
            updated_at: nowIso,
        };
        if (idx !== -1) {
            list[idx] = updated;
            writeStore(STORAGE_KEYS.PERMUTA_SUBMISSIONS, list);
        }
        return updated;
    },
};
