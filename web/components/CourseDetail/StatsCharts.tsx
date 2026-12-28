'use client';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import styles from './CourseDetail.module.css';
import { useModality } from '../../context/ModalityContext';
import { CHART_COLORS } from '../../lib/chartPalette';
import { resolveModalityRows, selectModalityEditionRows } from '../../lib/course-statistics';

interface Score {
    year: number;
    semester?: number | null;
    modality_code: number | null;
    modality_name: string;
    cut_score: number | null;
}

interface StatsProps {
    scores: Score[];
}

export default function StatsCharts({ scores }: StatsProps) {
    const { selectedModality, getModalityLabel } = useModality();

    if (!scores || scores.length === 0) {
        return <p>Não há histórico de notas para esta oferta.</p>;
    }

    const filteredScores = resolveModalityRows(
        [...scores].sort((a, b) => (
            b.year - a.year || (b.semester ?? 1) - (a.semester ?? 1)
        )),
        selectedModality,
        score => ({
            code: score.modality_code,
            name: score.modality_name,
        }),
    );

    const editionRows = selectModalityEditionRows(
        filteredScores,
        selectedModality,
        score => ({
            code: score.modality_code,
            name: score.modality_name,
            year: score.year,
            semester: score.semester,
        }),
    );

    const finalScores = editionRows
        .map(score => ({
            ...score,
            editionLabel: score.semester
                ? `${score.year}/${score.semester}`
                : String(score.year),
        }))
        .sort((a, b) => (
            a.year - b.year || (a.semester ?? 1) - (b.semester ?? 1)
        ));

    if (finalScores.length === 0) {
        return <p>Não há histórico para a modalidade oficial selecionada.</p>;
    }

    return (
        <div>
            <h3 className={styles.sectionTitle}>Evolução da Nota de Corte ({getModalityLabel()})</h3>
            <div className={styles.chartContainer} role="img" aria-label={`Evolução da nota de referência em ${finalScores.length} edições`}>
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                        data={finalScores}
                        margin={{
                            top: 5,
                            right: 30,
                            left: 20,
                            bottom: 5,
                        }}
                    >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="editionLabel" />
                        <YAxis domain={['dataMin - 10', 'dataMax + 10']} />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="cut_score" name="Nota de referência" stroke={CHART_COLORS.reference} strokeWidth={2} isAnimationActive={false} />
                    </LineChart>
                </ResponsiveContainer>
            </div>
            <ul>
                {finalScores.map(score => (
                    <li key={score.editionLabel}>
                        {score.editionLabel} · Código {score.modality_code ?? 'não informado'} · {score.modality_name}: {score.cut_score === null ? 'não informada' : score.cut_score.toFixed(2).replace('.', ',')}
                    </li>
                ))}
            </ul>
        </div>
    );
}
