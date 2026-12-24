---
title: The logger that heard itself
date: 2026-12-23
summary: Saving to an SD card shakes the readings, about once a second. It is easy to mistake for an animal.
project: termite-vibration
---
The termite logger saves a block of readings to its SD card every 1.024 seconds. For a fraction of a second afterwards, the sensor readings jump. In a long recording this looks like something tapping steadily inside the mound.

## The bench test

The simplest check was to record with no mound. With the sensors on a bench, the jumps were still there and in the same part of each block. In one mound recording, 85% of the largest readings from the first sensor fell in the first quarter of a block.

Averaging the pattern and subtracting it is not enough, because the jumps vary from block to block.

## The fix

Leave out the start of every block and count only the rest. It costs some recording time and removes most of the problem. Rates are then given per minute of time kept.

## Worth copying

If you build a logger, first record with nothing attached to anything. Then fold the signal over whatever your device does regularly: saving, blinking, sending. A pattern that lines up belongs to the device.
