-- Acelera a varredura por edição da ampla concorrência. Idempotente e opcional.
CREATE INDEX IF NOT EXISTS cut_scores_ampla_year_cutoff_idx
  ON cut_scores (year, cut_score) WHERE modality_code = 41;
