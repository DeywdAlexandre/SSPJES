export interface Boletim {
    id: string;
    number: number;
    year: number;
    date_iso: string;
    status: 'RASCUNHO' | 'PUBLICADO';
    created_at: string;
}

export interface BoletimSection {
    id?: string;
    part_number: number;
    section_title: string;
    content: string;
}

export interface BiConfig {
    hierarquia_l1: string;
    hierarquia_l2: string;
    hierarquia_l3: string;
    hierarquia_l4: string;
    unidade_titulo: string;
    comandante_unidade: string;
    mensagem_biblica: string;
    cidade_uf: string;
    city?: string;
    prefixo_bi: string;
    numero_sei: string;
    next_bi_number: number;
    logo_superior: string;
    logo_inferior: string;
}
