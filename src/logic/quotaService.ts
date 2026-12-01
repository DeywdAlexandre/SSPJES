import { ShiftType, DiariaType } from "../types";

/**
 * Converte string HH:mm ou HHh para minutos
 */
export const timeToMin = (str: string) => {
    if (!str) return 0;
    const clean = str.toLowerCase().replace('h', ':');
    const [h, m] = clean.split(':').map(Number);
    return (h * 60) + (m || 0);
};

/**
 * Calcula o peso de uma cota baseado na duração (24h = 2 cotas)
 */
export const getShiftWeight = (st: ShiftType | DiariaType) => {
    const start = timeToMin(st.start_time || '00:00');
    const end = timeToMin(st.end_time || '23:59');
    const duration = end <= start ? (1440 - start) + end : end - start;
    return duration > 1320 ? 2 : 1;
};

/**
 * Calcula a quantidade teórica de cotas que o sistema espera para o mês inteiro
 * baseado nas regras da modalidade (dias da semana, motorista, etc.)
 */
export const calculateSystemQuota = (st: ShiftType | DiariaType, year: number, month: number) => {
    const daysInMonth = new Date(year, month, 0).getDate();
    const weight = getShiftWeight(st);
    const personnelPerDay = st.personnel_count || 1;

    let totalTheoretical = 0;

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month - 1, day);
        const weekday = date.getDay(); // 0-6

        let isActiveDay = false;

        // Regra 1: Dias Específicos
        if (st.specific_days && st.specific_days.length > 0) {
            const specificDates = st.specific_days.split(',').map(Number);
            if (specificDates.includes(day)) isActiveDay = true;
        } else {
            // Regra 2: Máscara de Dias da Semana
            const maskStr = st.days_mask;
            const mask = (maskStr && maskStr.trim().length > 0)
                ? maskStr.split(',').map(Number)
                : [0, 1, 2, 3, 4, 5, 6];

            if (mask.includes(weekday)) isActiveDay = true;
        }

        if (isActiveDay) {
            totalTheoretical += (personnelPerDay * weight);
        }
    }

    return totalTheoretical;
};

/**
 * Retorna a meta de cotas: Prioriza o limite manual, se zero, usa o cálculo sistêmico.
 */
export const getExpectedQuota = (st: ShiftType | DiariaType, year: number, month: number) => {
    if (st.custom_quota_limit && st.custom_quota_limit > 0) {
        return st.custom_quota_limit;
    }
    return calculateSystemQuota(st, year, month);
};
