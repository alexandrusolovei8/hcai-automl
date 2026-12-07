# Benchmark

Generado por `python -m benchmarks.run_benchmark` (skill `benchmark`). No lo edites a mano.

**Ejecución:** M2: experimentos, configuración y progreso (configuración por defecto) · 2026-12-02 04:13 UTC · Linux x86_64, Python 3.12.3

**Configuración:** presets=medium_quality, test_size=0.2, seed=42

| Tarea | Tipo | Filas train / test | Métrica | Valor | Tiempo (s) | Mejor modelo | Modelos |
|---|---|---|---|---|---|---|---|
| breast_cancer | binary | 455 / 114 | roc_auc | 0.9974 | 11.0 | WeightedEnsemble_L2 | 11 |
| wine | multiclass | 142 / 36 | accuracy | 1.0000 | 4.6 | WeightedEnsemble_L2 | 11 |
| diabetes | regression | 353 / 89 | rmse | 53.4143 | 3.5 | WeightedEnsemble_L2 | 9 |
| synthetic_series | time_series | 600 / 72 | rmse | 1.7309 | 84.7 | WeightedEnsemble | 7 |

Métrica principal: AUC ROC (binaria), accuracy (multiclase), RMSE (regresión y series; menor es mejor). Todas se calculan sobre el conjunto de test, que el modelo no ve al entrenar.

## Cambios respecto a la ejecución anterior

Anterior: Línea base antes de M2 (configuración por defecto) · 2026-12-02 03:57 UTC

- **breast_cancer**: roc_auc 0.9974 → 0.9974 (igual, dentro del ruido); tiempo 10.4 s → 11.0 s.
- **wine**: accuracy 1.0000 → 1.0000 (igual, dentro del ruido); tiempo 4.5 s → 4.6 s.
- **diabetes**: rmse 53.4143 → 53.4143 (igual, dentro del ruido); tiempo 3.3 s → 3.5 s.
- **synthetic_series**: rmse 1.7309 → 1.7309 (igual, dentro del ruido); tiempo 89.6 s → 84.7 s.
