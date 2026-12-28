import type { Page, Route } from '@playwright/test';
import type {
  CourseCoverageResponse,
  CourseReference,
  CourseSearchItem,
  CourseSearchResponse,
} from '../../types/course';

export const MEDICINE_COURSE: CourseSearchItem = {
  id: 1001,
  code: 12345,
  name: 'Medicina',
  university: 'UFGD',
  campus: 'Unidade II',
  city: 'Dourados',
  state: 'MS',
  degree: 'Bacharelado',
  schedule: 'Integral',
  weights: {
    peso_red: 1,
    peso_ling: 1.5,
    peso_ch: 1.5,
    peso_cn: 3,
    peso_mat: 1,
  },
};

export const L1_MODALITY_ID = '686';
export const L1_MODALITY_NAME = 'Candidatos com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.';
export const BROAD_MODALITY_ID = '41';
export const BROAD_CUTOFF = 801.46;
export const L1_CUTOFF = 769.86;

const sourceUrl = 'https://sisu.mec.gov.br/vagas';
const intermediaryUrl = 'https://xtri.online/';
const capturedAt = '2026-01-22T08:30:00.000Z';
const checkedAt = '2026-01-22T09:00:00.000Z';

function reference(
  modalityId: string,
  modalityOfficialName: string,
  cutoff: number,
  edition = 2026,
  semester?: number,
): CourseReference {
  return {
    courseCode: MEDICINE_COURSE.code,
    edition,
    ...(semester ? { semester } : {}),
    modalityId,
    modalityOfficialName,
    cutoff,
    referenceType: 'final',
    partialScores: [],
    capturedAt,
    weightsEdition: 2026,
    minimums: {
      redacao: null,
      linguagens: null,
      matematica: null,
      humanas: null,
      natureza: null,
      enem: null,
    },
    sourceUrl,
    intermediary: 'XTRI',
    intermediaryUrl,
    verification: {
      status: 'verified',
      checkedAt,
    },
  };
}

export const L1_REFERENCE = reference(L1_MODALITY_ID, L1_MODALITY_NAME, L1_CUTOFF);
export const BROAD_REFERENCE = reference(
  BROAD_MODALITY_ID,
  'Ampla concorrência',
  BROAD_CUTOFF,
);

const weights = {
  year: 2026,
  pesos: {
    redacao: 1,
    linguagens: 1.5,
    matematica: 1,
    humanas: 1.5,
    natureza: 3,
  },
  minimos: {
    redacao: null,
    linguagens: null,
    matematica: null,
    humanas: null,
    natureza: null,
    enem: null,
  },
};

function modalityEntry(
  code: number,
  name: string,
  cutoff: number,
  edition: number,
  semester?: number,
) {
  const ref = reference(String(code), name, cutoff, edition, semester);
  return {
    code,
    name,
    cut_score: cutoff,
    applicants: 100,
    vacancies: 12,
    partial_scores: [],
    verification: ref.verification,
    reference: ref,
  };
}

const QUILOMBOLA_REFERENCE = reference(
  '689',
  'Candidatos autodeclarados quilombolas, com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.',
  740.12,
  2026,
);
const L1_2024_REFERENCE = reference(L1_MODALITY_ID, L1_MODALITY_NAME, 754.2, 2024);
const L1_2023_2_REFERENCE = reference(L1_MODALITY_ID, L1_MODALITY_NAME, 741.3, 2023, 2);
const L1_2023_1_REFERENCE = reference(L1_MODALITY_ID, L1_MODALITY_NAME, 735.6, 2023, 1);

export const COURSE_DETAIL_FIXTURE = {
  course: MEDICINE_COURSE,
  weights,
  weights_history: [weights],
  cut_scores: [
    {
      year: 2026,
      modalities: [
        {
          code: Number(BROAD_MODALITY_ID),
          name: BROAD_REFERENCE.modalityOfficialName,
          cut_score: BROAD_CUTOFF,
          applicants: 500,
          vacancies: 30,
          partial_scores: [],
          verification: BROAD_REFERENCE.verification,
          reference: BROAD_REFERENCE,
        },
        modalityEntry(
          Number(L1_MODALITY_ID),
          L1_MODALITY_NAME,
          L1_CUTOFF,
          2026,
        ),
        modalityEntry(
          Number(QUILOMBOLA_REFERENCE.modalityId),
          QUILOMBOLA_REFERENCE.modalityOfficialName,
          QUILOMBOLA_REFERENCE.cutoff ?? 0,
          2026,
        ),
      ],
    },
    {
      year: 2024,
      modalities: [
        modalityEntry(
          Number(L1_2024_REFERENCE.modalityId),
          L1_MODALITY_NAME,
          754.2,
          2024,
        ),
      ],
    },
    {
      year: 2023,
      semester: 2,
      modalities: [
        modalityEntry(
          Number(L1_2023_2_REFERENCE.modalityId),
          L1_MODALITY_NAME,
          741.3,
          2023,
          2,
        ),
      ],
    },
    {
      year: 2023,
      semester: 1,
      modalities: [
        modalityEntry(
          Number(L1_2023_1_REFERENCE.modalityId),
          L1_MODALITY_NAME,
          735.6,
          2023,
          1,
        ),
      ],
    },
  ],
  // Ampla is deliberately first: the UI must still resolve L1 by its exact ID.
  references: [
    BROAD_REFERENCE,
    L1_REFERENCE,
    QUILOMBOLA_REFERENCE,
    L1_2024_REFERENCE,
    L1_2023_2_REFERENCE,
    L1_2023_1_REFERENCE,
  ],
  provenance: {
    generatedAt: checkedAt,
    capturedAt,
    sourceUrl,
    intermediary: {
      name: 'XTRI',
      url: intermediaryUrl,
    },
    verification: 'verified',
  },
};

export const COURSE_STATISTICS_FIXTURE = {
  courseCode: MEDICINE_COURSE.code,
  modality: {
    id: L1_MODALITY_ID,
    name: L1_MODALITY_NAME,
    family: 'public-school-low-income',
  },
  partialSeries: [
    {
      edition: 2025,
      semester: null,
      points: [
        { day: 1, score: 758.2 },
        { day: 2, score: 762.4 },
        { day: 3, score: 765.1 },
      ],
    },
    {
      edition: 2026,
      semester: null,
      points: [
        { day: 1, score: 760.45 },
        { day: 2, score: 765.8 },
        { day: 3, score: 769.86 },
      ],
    },
  ],
  cutoffHistory: [
    {
      edition: 2024,
      semester: null,
      cutoff: 754.2,
      effectiveCutoff: 754.2,
      referenceType: 'final',
      partialDay: null,
      applicants: 95,
      vacancies: 12,
      capturedAt,
      modalityName: L1_MODALITY_NAME,
    },
    {
      edition: 2025,
      semester: null,
      cutoff: 765.1,
      effectiveCutoff: 765.1,
      referenceType: 'final',
      partialDay: null,
      applicants: 108,
      vacancies: 12,
      capturedAt,
      modalityName: L1_MODALITY_NAME,
    },
    {
      edition: 2026,
      semester: null,
      cutoff: L1_CUTOFF,
      effectiveCutoff: L1_CUTOFF,
      referenceType: 'final',
      partialDay: null,
      applicants: 120,
      vacancies: 12,
      capturedAt,
      modalityName: L1_MODALITY_NAME,
    },
  ],
  approvedScoreSummary: [
    {
      edition: 2024,
      semester: 1,
      admissionCall: 1,
      count: 12,
      mean: 771.32,
      median: 770.45,
      min: 754.2,
      max: 792.14,
    },
    {
      edition: 2025,
      semester: 1,
      admissionCall: 1,
      count: 12,
      mean: 776.88,
      median: 775.9,
      min: 765.1,
      max: 798.05,
    },
  ],
  approvedAreaAverages: [],
  generatedAt: checkedAt,
};

const UNVERIFIED_L1_REFERENCE: CourseReference = {
  ...L1_REFERENCE,
  verification: { status: 'unverified', checkedAt },
};

const UNVERIFIED_BROAD_REFERENCE: CourseReference = {
  ...BROAD_REFERENCE,
  verification: { status: 'unverified', checkedAt },
};

const UNVERIFIED_COURSE_DETAIL_FIXTURE = {
  ...COURSE_DETAIL_FIXTURE,
  cut_scores: COURSE_DETAIL_FIXTURE.cut_scores.map(edition => ({
    ...edition,
    modalities: edition.modalities.map(modality => {
      const referenceForModality = modality.code === Number(L1_MODALITY_ID)
        ? UNVERIFIED_L1_REFERENCE
        : UNVERIFIED_BROAD_REFERENCE;
      return {
        ...modality,
        verification: referenceForModality.verification,
        reference: referenceForModality,
      };
    }),
  })),
  references: [UNVERIFIED_BROAD_REFERENCE, UNVERIFIED_L1_REFERENCE],
  provenance: {
    ...COURSE_DETAIL_FIXTURE.provenance,
    verification: 'unverified' as const,
  },
};

export const COVERAGE_FIXTURE: CourseCoverageResponse = {
  generatedAt: checkedAt,
  capturedAt,
  verification: 'verified',
  sourceUrl,
  intermediary: {
    name: 'XTRI',
    url: intermediaryUrl,
  },
  coverage: {
    courses: {
      rows: 1,
      states: 1,
      cities: 1,
      institutions: 1,
      presentStates: ['MS'],
      missingStates: [],
    },
    weights: { rows: 1 },
    cutScores: {
      rows: 2,
      latestEdition: 2026,
      latestCapturedAt: capturedAt,
    },
  },
};

const STALE_SEARCH_RESULT: CourseSearchItem = {
  id: 2002,
  code: 54321,
  name: 'Medicina Veterinária',
  university: 'Universidade Antiga',
  campus: 'Campus Antigo',
  city: 'Campo Grande',
  state: 'MS',
  degree: 'Bacharelado',
  schedule: 'Integral',
};

function searchResponse(query: string, courses: CourseSearchItem[]): CourseSearchResponse {
  return {
    courses: courses.map((course) => ({
      ...course,
      reference: course.reference ?? BROAD_REFERENCE,
    })),
    query,
    count: courses.length,
    total: courses.length,
    limit: 8,
    offset: 0,
    pagination: {
      page: 1,
      limit: 8,
      offset: 0,
      returned: courses.length,
      total: courses.length,
      totalPages: courses.length > 0 ? 1 : 0,
      hasNextPage: false,
    },
  };
}

async function fulfillJson(route: Route, body: unknown, status = 200): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(body),
  });
}

export interface ApiMockOptions {
  coverageFailures?: number;
  holdCoverageFailure?: boolean;
  coverageTimeoutFailures?: number;
  emptySearch?: boolean;
  racingSearch?: boolean;
  unverifiedReferences?: boolean;
}

export interface ApiMockState {
  coverageAttempts: () => number;
  releaseCoverage: () => void;
  searchQueries: () => string[];
  leadBodies: () => Array<Record<string, unknown>>;
}

export async function installApiMocks(
  page: Page,
  options: ApiMockOptions = {},
): Promise<ApiMockState> {
  let coverageAttempts = 0;
  let coverageReleased = false;
  const searchQueries: string[] = [];
  const leadBodies: Array<Record<string, unknown>> = [];

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());

    if (url.pathname === '/api/events') return route.fulfill({ status: 204 });

    if (url.pathname === '/api/leads' && request.method() === 'POST') {
      leadBodies.push(request.postDataJSON() as Record<string, unknown>);
      return fulfillJson(route, { message: 'Pronto! Você vai receber os avisos do seu curso.' });
    }

    if (url.pathname === '/api/leads/cancelar' && request.method() === 'POST') {
      return fulfillJson(route, { message: 'Se o contato estava cadastrado, os avisos foram cancelados.' });
    }

    if (url.pathname === '/api/filters') {
      const type = url.searchParams.get('type');
      if (type === 'states') return fulfillJson(route, ['MS']);
      if (type === 'cities') return fulfillJson(route, ['Dourados']);
      if (type === 'universities') return fulfillJson(route, ['UFGD']);
      if (type === 'courses') return fulfillJson(route, [MEDICINE_COURSE]);
    }

    if (url.pathname === '/api/courses/coverage') {
      coverageAttempts += 1;
      if (options.holdCoverageFailure && !coverageReleased) {
        return fulfillJson(route, { error: 'Falha simulada de cobertura.' }, 500);
      }
      if (coverageAttempts <= (options.coverageTimeoutFailures ?? 0)) {
        await new Promise((resolve) => setTimeout(resolve, 12_500));
        return fulfillJson(route, COVERAGE_FIXTURE);
      }
      if (coverageAttempts <= (options.coverageFailures ?? 0)) {
        return fulfillJson(route, { error: 'Falha simulada de cobertura.' }, 500);
      }
      return fulfillJson(route, COVERAGE_FIXTURE);
    }

    if (url.pathname === `/api/courses/${MEDICINE_COURSE.code}`) {
      return fulfillJson(
        route,
        options.unverifiedReferences ? UNVERIFIED_COURSE_DETAIL_FIXTURE : COURSE_DETAIL_FIXTURE,
      );
    }

    if (url.pathname === `/api/courses/${MEDICINE_COURSE.code}/statistics`) {
      return fulfillJson(route, COURSE_STATISTICS_FIXTURE);
    }

    if (url.pathname === '/api/courses') {
      const query = url.searchParams.get('q')?.trim() ?? '';
      const normalizedQuery = query.toLocaleLowerCase('pt-BR');
      searchQueries.push(normalizedQuery);

      if (options.racingSearch && normalizedQuery === 'med') {
        await new Promise((resolve) => setTimeout(resolve, 1_000));
        return fulfillJson(route, searchResponse(query, [STALE_SEARCH_RESULT]));
      }
      if (options.racingSearch && normalizedQuery === 'medicina') {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      const courses = options.emptySearch ? [] : [MEDICINE_COURSE];
      return fulfillJson(route, searchResponse(query, courses));
    }

    if (url.pathname === '/api/simulate/radar' && request.method() === 'POST') {
      if (options.unverifiedReferences) {
        const requestBody = request.postDataJSON() as { discoveryOnly?: boolean };
        const discoveryOnly = requestBody.discoveryOnly === true;
        return fulfillJson(route, {
          mode: discoveryOnly ? 'discovery' : 'comparison',
          comparison: discoveryOnly
            ? { available: false, reason: 'GRADES_MISSING' }
            : { available: true },
          reference: {
            courseId: MEDICINE_COURSE.id,
            courseName: MEDICINE_COURSE.name,
            year: 2026,
            modalityCode: L1_MODALITY_ID,
            modalityName: L1_MODALITY_NAME,
            cutScoreType: 'final',
            partialDay: null,
            capturedAt,
            verification: 'unverified',
            sourceUrl,
            intermediary: 'XTRI',
          },
          results: [
            {
              courseId: 3003,
              courseCode: 67890,
              name: 'Medicina',
              university: 'UFMS',
              campus: 'Campo Grande',
              city: 'Campo Grande',
              state: 'MS',
              degree: 'Bacharelado',
              schedule: 'Integral',
              edition: 2026,
              modalityId: L1_MODALITY_ID,
              modalityName: L1_MODALITY_NAME,
              comparisonAvailable: !discoveryOnly,
              ...(!discoveryOnly ? {
                userScore: 770,
                margin: 2,
                difference: 1.86,
              } : {}),
              cutScore: 768,
              cutScoreYear: 2026,
              cutScoreType: 'final',
              partialDay: null,
              capturedAt,
              vacancies: 20,
              distance: 225,
              verification: 'unverified',
              sourceUrl,
              intermediary: 'XTRI',
            },
          ],
        });
      }
      return fulfillJson(route, {
        mode: 'comparison',
        comparison: { available: true },
        reference: {
          courseId: MEDICINE_COURSE.id,
          courseName: MEDICINE_COURSE.name,
          year: 2026,
          modalityCode: L1_MODALITY_ID,
          modalityName: L1_MODALITY_NAME,
          cutScoreType: 'final',
          partialDay: null,
          capturedAt,
          verification: 'verified',
          sourceUrl,
          intermediary: 'XTRI',
        },
        results: [
          {
            courseId: 3003,
            courseCode: 67890,
            name: 'Medicina',
            university: 'UFMS',
            campus: 'Campo Grande',
            city: 'Campo Grande',
            state: 'MS',
            degree: 'Bacharelado',
            schedule: 'Integral',
            edition: 2026,
            modalityId: L1_MODALITY_ID,
            comparisonAvailable: true,
            userScore: 770,
            cutScore: 768,
            cutScoreYear: 2026,
            cutScoreType: 'final',
            partialDay: null,
            capturedAt,
            margin: 2,
            difference: 1.86,
            modalityName: L1_MODALITY_NAME,
            vacancies: 20,
            distance: 225,
            verification: 'verified',
            sourceUrl,
            intermediary: 'XTRI',
          },
        ],
      });
    }

    return fulfillJson(route, { error: `Endpoint não mockado: ${url.pathname}` }, 404);
  });

  return {
    coverageAttempts: () => coverageAttempts,
    releaseCoverage: () => {
      coverageReleased = true;
    },
    searchQueries: () => [...searchQueries],
    leadBodies: () => [...leadBodies],
  };
}
