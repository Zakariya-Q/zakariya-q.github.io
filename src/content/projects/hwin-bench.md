---
title: One fair test for water-quality models
name: HWIN-Bench
summary: The Harmonized Water Intelligence Network Benchmark. It brings five water-quality datasets into one format and tests models on stations they have not seen.
question: If every model gets the same data, the same splits and the same scoring, how well can water quality be predicted at a new station?
status: In development
statusNote: Version 1.0.4 is archived. Version 2 is being designed and has no results yet.
period: June 2026 to now
role: Design, harmonisation, benchmark code and documentation
data: Five public datasets. The version 1 benchmark uses 11 variables from GRQA 1.4
tools: [Python, pandas, scikit-learn, GitHub Actions]
areas: [machine-learning, reproducibility]
links:
  - label: Version 1.0.4 on GitHub, archived
    url: https://github.com/Zakariya-Q/HWIN-Bench
  - label: Global River Quality Archive 1.4
    url: https://zenodo.org/records/15335450
figure: pipeline
order: 3
---

## Motivation

Water-quality studies use different data, different units, different splits and different scores, so their results are hard to compare. HWIN-Bench fixes all four and then asks the same question of every model.

## Architecture

- **Canonical Variable Ontology:** 49 agreed variables, with 89 mappings from the names each source uses.
- **Canonical Benchmark Schema:** one table layout for observations, stations and variables.
- **Validation Engine:** checks for missing values, impossible ranges, broken links and duplicates.
- **Official Split Engine:** fixed splits that keep every station on one side only.
- **Benchmark Execution Layer:** runs the models, repeats them and records the scores.

## Data

The five sources are the Global River Quality Archive, San Francisco Bay records from the Water Quality Portal, and STORET records from California, Texas and Rhode Island. All allow reuse. The main benchmark in version 1 uses only the first.

## Method

Seven standard models are tested: four linear models, random forest, extra trees and gradient boosting. They are given only a location and a date. Stations used for testing are never used for training.

## Findings

Predicting water quality from location and date alone mostly does not work, and version 1 says so.

- Water temperature is the easiest, with a best average R² of 0.60.
- Nitrate reaches 0.33, nitrite 0.17 and dissolved oxygen 0.16.
- The other seven variables stay below 0.03, which is close to always guessing the average.

The first confidence intervals were too narrow, because repeated runs had been counted as new evidence. They were corrected and are now about three times wider.

## Limits

- Models see no rainfall, land use, flow or upstream information.
- Most variables were capped at 200,000 rows to keep the runs affordable.
- Stations in the archive are concentrated in a few regions.

## Next

Version 2 is being built around a clearer pass mark: is a model as good as going back and taking a second sample? The design work covers replicate measurements, few and uneven groups of stations, and duplicate records shared between sources.
