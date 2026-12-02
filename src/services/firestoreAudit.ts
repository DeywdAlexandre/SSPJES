import { WriteBatch, collection, doc, writeBatch } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, stripUndefined } from '../lib/firebase';

export type BatchOperation = (batch: WriteBatch) => void;

/**
 * Executa operações de escrita no Firestore em lotes de até 400 operações
 * (abaixo do limite rígido de 500 operações por WriteBatch).
 */
export async function commitInChunks(operations: BatchOperation[], chunkSize = 400): Promise<void> {
    if (!db || operations.length === 0) return;

    for (let i = 0; i < operations.length; i += chunkSize) {
        const batch = writeBatch(db);
        const slice = operations.slice(i, i + chunkSize);
        for (const op of slice) {
            op(batch);
        }
        await batch.commit();
    }
}

/**
 * Grava registro imutável de auditoria em `audit_logs`.
 * A falha silenciosa evita bloquear a operação principal de negócio.
 */
export async function recordFirestoreAuditLog(
    collectionName: string,
    recordId: string,
    action: 'create' | 'update' | 'delete',
    oldData: unknown,
    newData: unknown
): Promise<void> {
    if (!isFirebaseConfigured || !db || !auth?.currentUser) return;

    try {
        const currentUser = auth.currentUser;
        const adminName = currentUser.displayName || currentUser.email || 'Operador';
        const ref = doc(collection(db, 'audit_logs'));

        const payload = stripUndefined({
            collection_name: collectionName,
            record_id: String(recordId),
            action,
            old_data: oldData ?? null,
            new_data: newData ?? null,
            admin_id: currentUser.uid,
            admin_name: adminName,
            expand: { admin_id: { name: adminName } },
            created: new Date().toISOString(),
        });

        const batch = writeBatch(db);
        batch.set(ref, payload);
        await batch.commit();
    } catch (error) {
        console.warn('Falha ao gravar audit_log no Firestore:', error);
    }
}
