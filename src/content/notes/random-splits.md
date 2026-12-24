---
title: Random splits flatter models
date: 2026-12-22
summary: The same model, the same data and three ways of testing it. The error nearly doubles.
project: stream-oxygen
---
The usual way to test a model is to hide a random fifth of the rows. For measurements taken at places, that can be the wrong test.

If a stream was sampled ten times, a random split puts about eight of those rows in training and two in the test. The model has already met that stream. It only has to remember it.

## Same model, three tests

The [stream oxygen benchmark](/projects/stream-oxygen/) does this with 11,517 readings from New England. Gradient boosting was off by 0.84 mg/L on random rows, 1.06 mg/L at new sites and 1.46 mg/L in new states.

None of those numbers is wrong. They answer different questions. If the plan is to fill gaps at sites that are already measured, the first is fair. If the plan is to predict somewhere new, only the last two are.

## The question to ask first

Finish this sentence before choosing a split: *this model will be used on ___, which it will not have seen before*. Whatever fills the gap is what has to be held out.
