export type VehicleType = 'VIATURA' | 'MOTOCICLETA' | 'APOIO';

export type VehicleStatus = 'DISPONIVEL' | 'EM_USO' | 'MANUTENCAO' | 'BAIXADA';

export type VehicleOwnership = 'PROPRIA' | 'LOCADA';

export type MaintenanceCategory =
    | 'TROCA_OLEO'
    | 'PREVENTIVA'
    | 'CORRETIVA'
    | 'PNEUS_FREIOS'
    | 'ELETRICA'
    | 'FUNILARIA'
    | 'OUTROS';

export type MaintenanceStatus = 'ABERTA' | 'CONCLUIDA';

export interface RentalCompany {
    id: string;
    name: string;
    phone: string;
    contract_info: string;
    is_active: boolean;
}

export interface Vehicle {
    id: string;
    prefix: string;
    plate: string;
    model: string;
    vehicle_type?: VehicleType;
    year?: string;
    sector?: string;
    ownership?: VehicleOwnership;
    rental_company_id?: string;
    rental_company_name?: string;
    status: VehicleStatus;
    km: number;
    fuel_level: string;
    oil_change_interval_km?: number;
    oil_change_interval_months?: number;
    last_oil_change_km?: number;
    last_oil_change_date?: string;
    maintenance_since?: string;
    maintenance_reason?: string;
    notes?: string;
    assigned_driver_ids?: string[];
    is_active: boolean;
}

export interface MaintenanceRecord {
    id: string;
    vehicle_id: string;
    date_iso: string;
    end_date_iso?: string;
    category?: MaintenanceCategory;
    status?: MaintenanceStatus;
    description: string;
    cost: number;
    workshop: string;
    os_number?: string;
    km_at_service?: number;
    locks_vehicle?: boolean;
}

export interface VehicleLog {
    id: string;
    vehicle_id: string;
    personnel_id: string;
    date_iso: string;
    departure_km: number;
    arrival_km: number;
    destination: string;
    observations?: string;
    expand?: {
        personnel?: {
            id: string;
            rank: string;
            war_name: string;
            id_number: string;
        };
    };
}

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
    VIATURA: 'Viatura 4 Rodas',
    MOTOCICLETA: 'Motocicleta',
    APOIO: 'Apoio / Adm.',
};

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
    DISPONIVEL: 'Ativa (Disponível)',
    EM_USO: 'Em Uso',
    MANUTENCAO: 'Parada (Manutenção)',
    BAIXADA: 'Baixada',
};

export const MAINTENANCE_CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
    TROCA_OLEO: 'Troca de Óleo',
    PREVENTIVA: 'Revisão Preventiva',
    CORRETIVA: 'Manutenção Corretiva',
    PNEUS_FREIOS: 'Pneus / Freios',
    ELETRICA: 'Parte Elétrica / Sirene',
    FUNILARIA: 'Funilaria / Pintura',
    OUTROS: 'Outros Serviços',
};
