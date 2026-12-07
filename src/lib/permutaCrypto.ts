export const normalizeDigits = (raw: string | null | undefined): string =>
    String(raw || '').replace(/\D+/g, '');

const fallbackHashHex = (input: string): string => {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
        const ch = input.charCodeAt(i);
        h1 ^= ch;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= ch + i;
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `fb_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
};

export async function sha256Hex(value: string): Promise<string> {
    if (typeof window !== 'undefined' && window.crypto?.subtle) {
        const encoded = new TextEncoder().encode(value);
        const digest = await window.crypto.subtle.digest('SHA-256', encoded);
        return Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
    }
    return fallbackHashHex(value);
}

/**
 * Gera os hashes usados na campanha pública sem expor a matrícula em texto claro.
 */
export async function hashMatricula(idNumber: string | null | undefined): Promise<{
    fullHash: string;
    last4Hash: string;
}> {
    const digits = normalizeDigits(idNumber);
    const last4 = digits.length >= 4 ? digits.slice(-4) : digits;
    const [fullHash, last4Hash] = await Promise.all([
        sha256Hex(`9cipm_mat_${digits}`),
        sha256Hex(`9cipm_l4_${last4}`),
    ]);
    return { fullHash, last4Hash };
}

/**
 * Valida a matrícula digitada (completa ou últimos 4 dígitos) contra os hashes salvos.
 */
export async function verifyMatriculaInput(
    input: string,
    fullHash: string,
    last4Hash: string
): Promise<boolean> {
    const digits = normalizeDigits(input);
    if (!digits) return false;
    const [candidateFull, candidateLast4] = await Promise.all([
        sha256Hex(`9cipm_mat_${digits}`),
        sha256Hex(`9cipm_l4_${digits}`),
    ]);
    return candidateFull === fullHash || (digits.length >= 4 && candidateLast4 === last4Hash);
}
