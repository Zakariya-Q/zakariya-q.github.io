---
title: Can a cheap logger hear termites building?
name: Termite vibration logging
summary: A US$45 vibration logger, used to record six wild termite mounds, with field notes on what the termites were doing.
question: Does vibration at a sensor rise when termites are seen building there, and can a rule fixed in advance pick that up in a mound it has never seen?
status: In revision
statusNote: A manuscript is in revision at a journal and has not been accepted. The recordings from six colonies are open.
period: 2025 to now
role: Study design, logger, fieldwork, software, analysis and first draft
data: 28.5 hours of recordings from six colonies, all public
tools: [ESP32, C++, Python, NumPy, SciPy, Piezo sensors]
areas: [biology, sensing, reproducibility]
links:
  - label: Open dataset on Zenodo
    url: https://doi.org/10.5281/zenodo.25492972
  - label: Logger code and firmware on GitHub
    url: https://github.com/Zakariya-Q/termite-vibration-logger
    public: false
figure: trace
sectionFigures:
  The logger: mound
  What the logger adds: card-noise
order: 1
---

## Motivation

Most of what termites do happens out of sight. Opening a mound to look changes what they do. Vibration can be recorded from inside with cheap parts, but most tests of the idea have used pieces of wood in a lab, and few have compared a sensor with a separate, timed record of termites building beside it.

## The logger

Four 35 mm piezo discs and a microphone are each filtered at 160 Hz and read 500 times a second by an ESP32. Readings go to an SD card in blocks of 512, about one a second, and every block carries a checksum so damage or gaps can be found later. The parts cost about ₹3,990.

One logger was moved between mounds, so no two recordings overlap in time.

## What the logger adds

The logger makes noise of its own. Each time it saves a block to the card, the sensor readings jump for a fraction of a second. The same jumps appear on a bench with no mound at all, so they come from the electronics.

Counting them as termites would be a serious mistake. In the study, the start of every block is left out before anything is counted.

## Method

Discs were glued into small openings in the wall of each mound, and the termites were left to repair them. Field notes record when termites arrived, built and stopped.

A *transient* is a jump more than six times the normal background. The analysis counts them per minute. For comparison, the logger also ran for 8.4 hours in soil with no termites and for 10 hours in an inactive mound.

Five mounds were used to develop the method. The sixth was held out: it was recorded under a plan set before any data were collected there.

## Findings

The recordings are open, so anyone can study them now. The results are in the manuscript and are not given here yet.

## Limits

- People moving near a mound can shake the sensors too.
- These are six mounds of one species in one city. The recordings do not show that termites communicate through vibration, or that a whole colony acts together.

An early version of this project used a neural network that appeared almost perfect. That result was wrong and has been withdrawn. [The note on why](/notes/withdrawn-result/) explains the mistake.

## Next

The next version needs an alarm level that follows the background, more colonies, and video at every sensor. That would also make it possible to ask whether building stops at one place or across the mound.
