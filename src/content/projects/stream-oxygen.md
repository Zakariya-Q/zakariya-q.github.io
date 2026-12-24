---
title: Guessing the oxygen in a stream no one has measured
name: Stream oxygen benchmark
summary: 11,517 real measurements from New England streams, used to show how much a careless test flatters a model.
question: How well can a model estimate dissolved oxygen at a site, or in a state, that it has never seen?
status: Complete
statusNote: The benchmark is finished, with 16 automated tests that pass. The code is waiting to be made public.
period: December 2026
role: Took assistance of AI tools
data: 11,517 station-days from 1,525 stations in six states, 2019 to 2023
tools: [Python, pandas, scikit-learn, pytest, GitHub Actions]
areas: [machine-learning, reproducibility]
links:
  - label: Code and data on GitHub
    url: https://github.com/Zakariya-Q/stream-oxygen-benchmark
    public: false
  - label: Water Quality Portal, the data source
    url: https://www.waterqualitydata.us/
figure: stations
sectionFigures:
  Findings: splits
order: 2
---

## Motivation

Fish and insects in a stream depend on dissolved oxygen, yet most streams are rarely measured. A model could help fill the gap, but only if it works at places with no measurements. Many tests never check that.

## Data

The measurements come from the Water Quality Portal, which joins records from US federal, state, tribal and volunteer programmes. Cleaning removes rejected results, unknown units and values that are physically implausible, and a report counts every row dropped at each step.

## Method

Five methods are compared: always guessing the average, a one-number physics model based on how much oxygen cold water can hold, ridge regression, a random forest and gradient boosting. Each is tested in three ways.

- **Random rows:** the same stream can appear in both training and test data.
- **New sites:** every test site is unseen.
- **New states:** a whole state is left out.

## Findings

- Gradient boosting looks best on random rows, with an average error of 0.84 mg/L. At new sites its error is 1.06, and in new states 1.46.
- The order changes too. The random forest is slightly ahead at new sites and in new states.
- The one-number physics model beats ridge regression in new states.

## Limits

- Over half the rows are from Massachusetts, and most readings were taken on warm-season mornings. They say little about the worst conditions, which usually come just before dawn.
- Monitoring sites are not chosen at random.
- The physics model assumes fresh water at sea level.
- No model was tuned.
