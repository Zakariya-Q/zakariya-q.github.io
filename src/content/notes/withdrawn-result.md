---
title: Why my first termite result was withdrawn
date: 2026-12-24
summary: A neural network looked almost perfect. It had learned to recognise the recording.
project: termite-vibration
---
My first termite project trained a neural network to tell active recordings from quiet ones. Its score was close to perfect, and the score was wrong.

## What went wrong

Each recording had been cut into short windows, and the windows were dealt out at random between training and testing. Two windows from the same recording share the same mound, the same weather, the same sensor position and the same electronics. The network could score well by recognising the recording.

The labels had a second problem. Active and quiet recordings were made in different conditions, so anything that separated the conditions also separated the labels.

## How it showed

- With whole recordings held out, the network was right at most 14% of the time on termite recordings.
- Temperature and humidity alone, with no vibration at all, scored 87 to 93% on the random split.

The second check is the one to copy. If a model does well on inputs that should tell it nothing, the test is broken.

## What changed

- Data are split by colony or recording, never by window.
- The logger is also run in soil with no termites and in an inactive mound.
- The plan for the held-out mound was set before anything was recorded there.

The method no longer uses a classifier. It uses a count and a fixed line, which anyone can check by hand.
