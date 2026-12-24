# Benchmark

Generado por `python -m benchmarks.run_benchmark` (skill `benchmark`). No lo edites a mano.

**Ejecución:** Partición estratificada y tipo de problema explícito · 2026-12-24 08:43 UTC · Windows AMD64, Python 3.10.11

**Configuración:** presets=medium_quality, test_size=0.2, seed=42

| Tarea | Tipo | Filas train / test | Métrica | Valor | Tiempo (s) | Mejor modelo | Modelos |
|---|---|---|---|---|---|---|---|
| breast_cancer | binary | 455 / 114 | roc_auc | 0.9940 | 16.5 | WeightedEnsemble_L2 | 12 |
| wine | multiclass | 142 / 36 | accuracy | 1.0000 | 12.2 | WeightedEnsemble_L2 | 12 |
| diabetes | regression | 353 / 89 | rmse | 53.4141 | 8.7 | WeightedEnsemble_L2 | 10 |
| synthetic_series | time_series | 600 / 72 | rmse | 1.7309 | 122.7 | WeightedEnsemble | 8 |

Métrica principal: AUC ROC (binaria), accuracy (multiclase), RMSE (regresión y series; menor es mejor). Todas se calculan sobre el conjunto de test, que el modelo no ve al entrenar.

## Cambios respecto a la ejecución anterior

Anterior: M2: experimentos, configuración y progreso (configuración por defecto) · 2026-12-02 04:13 UTC

- **breast_cancer**: roc_auc 0.9974 → 0.9940 (igual, dentro del ruido); tiempo 11.0 s → 16.5 s.
- **wine**: accuracy 1.0000 → 1.0000 (igual, dentro del ruido); tiempo 4.6 s → 12.2 s.
- **diabetes**: rmse 53.4143 → 53.4141 (igual, dentro del ruido); tiempo 3.5 s → 8.7 s.
- **synthetic_series**: rmse 1.7309 → 1.7309 (igual, dentro del ruido); tiempo 84.7 s → 122.7 s.
