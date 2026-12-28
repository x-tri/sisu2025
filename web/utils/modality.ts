export type ModalityFamily =
    | 'broad-competition'
    | 'public-school'
    | 'public-school-low-income'
    | 'public-school-ppi'
    | 'public-school-low-income-ppi'
    | 'public-school-pcd'
    | 'public-school-low-income-pcd'
    | 'public-school-ppi-pcd'
    | 'public-school-low-income-ppi-pcd'
    | 'public-school-quilombola'
    | 'public-school-low-income-quilombola'
    | 'public-school-pp'
    | 'public-school-low-income-pp'
    | 'public-school-indigenous'
    | 'public-school-low-income-indigenous'
    | 'institutional-pcd'
    | 'broad-pcd'
    | 'unknown';

interface ModalityDefinition {
    codes: readonly number[];
    family: Exclude<ModalityFamily, 'unknown'>;
    alias: string;
    shortName: string;
    rank: number;
}

const DEFINITIONS: readonly ModalityDefinition[] = [
    { codes: [41], family: 'broad-competition', alias: 'ampla', shortName: 'Ampla concorrência', rank: 0 },
    { codes: [686, 612, 249], family: 'public-school-low-income', alias: 'L1', shortName: 'L1 · EP + renda', rank: 1 },
    { codes: [682, 608, 221], family: 'public-school-low-income-ppi', alias: 'L2', shortName: 'L2 · EP + renda + PPI', rank: 2 },
    { codes: [687, 613, 289], family: 'public-school', alias: 'L5', shortName: 'L5 · EP', rank: 3 },
    { codes: [683, 609, 220], family: 'public-school-ppi', alias: 'L6', shortName: 'L6 · EP + PPI', rank: 4 },
    { codes: [685, 611, 242], family: 'public-school-low-income-pcd', alias: 'L9', shortName: 'L9 · EP + renda + PcD', rank: 5 },
    { codes: [234], family: 'public-school-low-income-ppi-pcd', alias: 'L10', shortName: 'L10 · EP + renda + PPI + PcD', rank: 6 },
    { codes: [684, 610, 243], family: 'public-school-pcd', alias: 'L13', shortName: 'L13 · EP + PcD', rank: 7 },
    { codes: [233], family: 'public-school-ppi-pcd', alias: 'L14', shortName: 'L14 · EP + PPI + PcD', rank: 8 },
    { codes: [689, 615], family: 'public-school-low-income-quilombola', alias: 'quilombola', shortName: 'Quilombola · EP + renda', rank: 9 },
    { codes: [699, 622], family: 'public-school-quilombola', alias: 'quilombola', shortName: 'Quilombola · EP', rank: 10 },
    { codes: [690, 616, 219], family: 'public-school-low-income-pp', alias: 'pp', shortName: 'PP · EP + renda', rank: 11 },
    { codes: [691, 617, 213], family: 'public-school-low-income-indigenous', alias: 'indigenas', shortName: 'Indígena · EP + renda', rank: 11 },
    { codes: [692, 618, 218], family: 'public-school-pp', alias: 'pp', shortName: 'PP · EP', rank: 11 },
    { codes: [693, 619, 212], family: 'public-school-indigenous', alias: 'indigenas', shortName: 'Indígena · EP', rank: 11 },
    { codes: [816], family: 'broad-pcd', alias: 'deficiencia', shortName: 'PcD · ampla', rank: 11 },
];

const BY_CODE = new Map<string, ModalityDefinition>();
const BY_FAMILY = new Map<ModalityFamily, ModalityDefinition>();
for (const definition of DEFINITIONS) {
    BY_FAMILY.set(definition.family, definition);
    for (const code of definition.codes) {
        BY_CODE.set(String(code), definition);
    }
}

export const MODALITY_OPTIONS = [
    { code: 'ampla', name: 'Ampla Concorrência', shortName: 'Ampla concorrência' },
    { code: 'L1', name: 'Escola Pública + Renda ≤ 1 salário mínimo per capita', shortName: 'L1 · EP + renda' },
    { code: 'L2', name: 'Escola Pública + Renda + PPI', shortName: 'L2 · EP + renda + PPI' },
    { code: 'L5', name: 'Escola Pública (Independente de Renda)', shortName: 'L5 · EP' },
    { code: 'L6', name: 'Escola Pública + PPI (Independente de Renda)', shortName: 'L6 · EP + PPI' },
    { code: 'L9', name: 'Escola Pública + Renda + PcD', shortName: 'L9 · EP + renda + PcD' },
    { code: 'L10', name: 'Escola Pública + Renda + PPI + PcD', shortName: 'L10 · EP + renda + PPI + PcD' },
    { code: 'L13', name: 'Escola Pública + PcD (Independente de Renda)', shortName: 'L13 · EP + PcD' },
    { code: 'L14', name: 'Escola Pública + PPI + PcD (Independente de Renda)', shortName: 'L14 · EP + PPI + PcD' },
    { code: 'quilombola', name: 'Quilombolas', shortName: 'Quilombola' },
    { code: 'indigenas', name: 'Indígenas', shortName: 'Indígena' },
    { code: 'pp', name: 'Pretos e Pardos', shortName: 'PP' },
    { code: 'ciganos', name: 'Ciganos', shortName: 'Cigano' },
    { code: 'trans', name: 'Pessoas Trans', shortName: 'Trans' },
    { code: 'deficiencia', name: 'Pessoas com Deficiência (Geral)', shortName: 'PcD' },
    { code: 'rural', name: 'Educação do Campo', shortName: 'Rural' },
];

/**
 * Numeric identifiers currently emitted by the SISU source. They are kept as
 * the canonical identity; the aliases exist only to support legacy UI labels.
 * Unknown identifiers must never be interpreted as ampla concorrência.
 */
export const OFFICIAL_MODALITY_ALIASES: Record<string, string> = Object.fromEntries(
    DEFINITIONS.flatMap(definition => (
        definition.codes.map(code => [String(code), definition.alias])
    )),
);

export interface ModalityOption {
    id: string;
    name: string;
}

export function canonicalModalityId(
    modalityCode: string | number | null | undefined,
    modalityName?: string,
): string {
    if (modalityCode !== null && modalityCode !== undefined && String(modalityCode).trim() !== '') {
        return String(modalityCode);
    }

    const derived = getModalityCode(modalityName || '');
    return derived === 'other' ? '' : derived;
}

export function getModalityAlias(modalityId: string): string {
    return OFFICIAL_MODALITY_ALIASES[modalityId] || modalityId;
}

export function normalizeModalityText(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLocaleLowerCase('pt-BR')
        .replace(/\s+/g, ' ')
        .trim();
}

const EXPLICIT_TOKEN = /\bl(10|13|14|1|2|5|6|9)\b/i;
const EXPLICIT_SHORT_TOKEN = /\(L\d+\)/;

function parseDimensions(modalityName: string) {
    const name = normalizeModalityText(modalityName);
    const pcd = /\bpcd\b|deficiencia/.test(name);
    const quilombola = name.includes('quilomb');
    const pp = name.includes('pretos') && name.includes('pardos');
    const indigenous = name.includes('indigen');
    const ppi = pp && indigenous;
    const independent = /independentemente|independente de renda/.test(name);
    const lowIncome = !independent && (
        name.includes('baixa renda')
        || name.includes('renda familiar bruta per capita igual ou inferior')
        || /\b1(?:[,.]5)?\s*salario/.test(name)
    );
    const publicSchool = name.includes('ensino medio em escolas publicas')
        || name.includes('ensino medio em escola publica')
        || name.includes('tenham cursado integralmente o ensino medio na rede publica');
    const ampla = name.includes('ampla concorrencia');
    const institutionalPcd = pcd
        && !publicSchool
        && (
            name.includes('rede de ensino privada ou publica')
            || name.includes('rede privada ou publica')
        );
    return {
        name, pcd, quilombola, pp, indigenous, ppi, independent,
        lowIncome, publicSchool, ampla, institutionalPcd,
    };
}

export function getModalityCode(modalityName: string): string {
    if (!modalityName) return 'other';
    const dimensions = parseDimensions(modalityName);
    const {
        name, pcd, quilombola, pp, indigenous, ppi, lowIncome,
        publicSchool, ampla, institutionalPcd,
    } = dimensions;

    const explicit = name.match(EXPLICIT_TOKEN);
    if (explicit) return `L${explicit[1]}`;

    if (quilombola) return 'quilombola';
    if (pcd && ampla) return 'deficiencia';

    if (name.includes('trans') || name.includes('travesti')) return 'trans';
    if (name.includes('cigano')) return 'ciganos';
    if (name.includes('refugiado')) return 'other';
    if (name.includes('rural') || name.includes('campo')) return 'rural';

    if (institutionalPcd) return 'deficiencia';

    if (ampla && !pcd && !quilombola && !pp && !indigenous) return 'ampla';

    if (pp && !indigenous) return 'pp';
    if (indigenous && !pp) return 'indigenas';

    if (publicSchool) {
        if (ppi && pcd) return lowIncome ? 'L10' : 'L14';
        if (ppi) return lowIncome ? 'L2' : 'L6';
        if (pcd) return lowIncome ? 'L9' : 'L13';
        if (lowIncome) return 'L1';
        return 'L5';
    }

    if (pcd) return 'deficiencia';

    return 'other';
}

function inferStrictModalityFamily(modalityName: string): ModalityFamily {
    if (!modalityName) return 'unknown';
    const dimensions = parseDimensions(modalityName);
    const {
        name, pcd, quilombola, pp, indigenous, ppi, lowIncome,
        publicSchool, ampla, institutionalPcd,
    } = dimensions;
    if (!name) return 'unknown';

    if (pcd && ampla && !publicSchool) return 'broad-pcd';
    if (ampla && !pcd && !quilombola && !pp && !indigenous) return 'broad-competition';
    if (institutionalPcd) return 'institutional-pcd';
    const specificQuota = name.includes('trans')
        || name.includes('travesti')
        || name.includes('cigano')
        || name.includes('refugiado')
        || name.includes('rural')
        || name.includes('educacao do campo');
    if (specificQuota) return 'unknown';
    if (!publicSchool) return 'unknown';

    if (quilombola) {
        return lowIncome
            ? 'public-school-low-income-quilombola'
            : 'public-school-quilombola';
    }
    if (ppi && pcd) {
        return lowIncome
            ? 'public-school-low-income-ppi-pcd'
            : 'public-school-ppi-pcd';
    }
    if (ppi) {
        return lowIncome
            ? 'public-school-low-income-ppi'
            : 'public-school-ppi';
    }
    if (pp) {
        return lowIncome
            ? 'public-school-low-income-pp'
            : 'public-school-pp';
    }
    if (indigenous) {
        return lowIncome
            ? 'public-school-low-income-indigenous'
            : 'public-school-indigenous';
    }
    if (pcd) {
        return lowIncome
            ? 'public-school-low-income-pcd'
            : 'public-school-pcd';
    }
    return lowIncome ? 'public-school-low-income' : 'public-school';
}

export function getModalityFamily(
    modalityName: string,
    modalityCode?: string | number | null,
): ModalityFamily {
    const definition = BY_CODE.get(String(modalityCode ?? ''));
    if (definition) return definition.family;

    return inferStrictModalityFamily(modalityName);
}

export function getModalityShortName(
    code: string | number | null | undefined,
    name: string,
): string {
    const definition = code === null || code === undefined
        ? undefined
        : BY_CODE.get(String(code));
    if (definition) return definition.shortName;

    const official = (name ?? '').trim();
    if (!official) {
        return code !== null && code !== undefined && String(code).trim() !== ''
            ? `Modalidade ${code}`
            : 'Modalidade não informada';
    }

    const family = inferStrictModalityFamily(official);
    const familyShort = BY_FAMILY.get(family)?.shortName
        ?? (family === 'institutional-pcd' ? 'PcD' : undefined);
    if (familyShort) return familyShort;

    const alias = getModalityCode(official);
    const aliasShort: Partial<Record<string, string>> = {
        quilombola: 'Quilombola',
        indigenas: 'Indígena',
        pp: 'PP',
        trans: 'Trans',
        ciganos: 'Cigano',
        rural: 'Rural',
        deficiencia: 'PcD',
    };
    if (aliasShort[alias]) return aliasShort[alias];

    const explicit = official.match(EXPLICIT_SHORT_TOKEN);
    if (explicit) return explicit[0].slice(1, -1);

    return official;
}

const COLLATOR = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });

function canonicalRank(code: string | number | null | undefined): number {
    const definition = BY_CODE.get(String(code ?? ''));
    return definition ? definition.rank : 11;
}

function numericCodeOrMax(id: string): number {
    return /^\d+$/.test(id.trim()) ? Number(id) : Number.MAX_SAFE_INTEGER;
}

export function compareModalities(
    left: ModalityOption,
    right: ModalityOption,
): number {
    const rank = canonicalRank(left.id) - canonicalRank(right.id);
    if (rank !== 0) return rank;

    const leftShort = normalizeModalityText(getModalityShortName(left.id, left.name));
    const rightShort = normalizeModalityText(getModalityShortName(right.id, right.name));
    const short = COLLATOR.compare(leftShort, rightShort);
    if (short !== 0) return short;

    const official = COLLATOR.compare(
        normalizeModalityText(left.name),
        normalizeModalityText(right.name),
    );
    if (official !== 0) return official;

    return numericCodeOrMax(left.id) - numericCodeOrMax(right.id);
}

export function sortModalitiesCanonically<T extends ModalityOption>(
    options: readonly T[],
): T[] {
    return [...options].sort(compareModalities);
}

export function formatModalityOptionLabel(option: ModalityOption): string {
    const official = option.name.trim();
    const short = getModalityShortName(option.id, official);

    if (!official) return short;

    if (normalizeModalityText(short) === normalizeModalityText(official)) {
        return short;
    }

    return `${short} · ${official}`;
}

// Function to match user-selected modality to database modality
export function matchModality<T extends { modality_name: string; modality_code?: string | number }>(selectedCode: string, availableModalities: T[]): T | null {
    if (!selectedCode) return null;

    const exactMatch = availableModalities.find((modality) =>
        modality.modality_code !== undefined &&
        modality.modality_code !== null &&
        String(modality.modality_code) === selectedCode
    );
    if (exactMatch) return exactMatch;

    // An official numeric id is an exact identity, never a category alias.
    if (/^\d+$/.test(selectedCode)) return null;

    const selectedAlias = getModalityAlias(selectedCode);

    if (selectedAlias === 'ampla') {
        return availableModalities.find(modality => (
            modality.modality_code !== undefined && modality.modality_code !== null
                ? String(modality.modality_code) === '41'
                : getModalityCode(modality.modality_name) === 'ampla'
        )) ?? null;
    }

    // Generic PCD wildcard: legacy alias only, never used for historical identity.
    if (selectedAlias === 'deficiencia') {
        return availableModalities.find(modality => {
            if (modality.modality_code !== undefined && modality.modality_code !== null) {
                const family = getModalityFamily(modality.modality_name, modality.modality_code);
                return family === 'broad-pcd'
                    || family === 'institutional-pcd'
                    || family === 'public-school-pcd'
                    || family === 'public-school-low-income-pcd'
                    || family === 'public-school-ppi-pcd'
                    || family === 'public-school-low-income-ppi-pcd';
            }
            return ['L9', 'L10', 'L13', 'L14', 'deficiencia'].includes(
                getModalityCode(modality.modality_name),
            );
        }) ?? null;
    }

    for (const modality of availableModalities) {
        if (modality.modality_code !== undefined && modality.modality_code !== null) {
            if (getModalityAlias(String(modality.modality_code)) === selectedAlias) {
                return modality;
            }
            continue;
        }
        if (getModalityCode(modality.modality_name) === selectedAlias) {
            return modality;
        }
    }

    return null;
}
