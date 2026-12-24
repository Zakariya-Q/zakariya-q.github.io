---
title: Who still carries the variant?
name: Allele support checker
summary: A small tool that compares two versions of a genetic variant file and reports exactly which copies of each allele changed. Tested on made-up data only.
question: After a pangenome has been altered to protect privacy, does each variant keep the same carriers and the same number of copies?
status: Experimental
statusNote: The software passes 29 tests on synthetic files. No biological data has been processed, and neither PanMixer nor PanGenie has been run.
period: '2026'
role: Took assistance of AI tools
data: Synthetic test files only
tools: [Python, VCF, unittest]
areas: [computational-biology, reproducibility]
figure: slots
order: 4
---

## Motivation

A pangenome holds the genetic variants of many people together. Privacy tools such as PanMixer alter it so that one person is harder to recognise. A variant can stay in the list after that change while the people who carry it, or the number of copies, are different. Tools that work from the pangenome later, such as PanGenie, may depend on those copies.

## What the tool does

It takes the original and altered files and first checks that they describe the same variants and the same people in the same order. If they do not, it stops.

It then counts from the genotypes themselves and ignores the summary fields, which can be out of date. For each allele it reports copies, carriers, missing calls for each person, and which of the two genotype slots holds the allele.

## Testing

Version 1.2.0 has 29 tests on small synthetic files. They include cases where totals stay the same while missing data moves between people, and where an allele moves from one slot to the other. A separate check confirms that the values for each person add up to the totals.

## Limits

- Nothing here is a biological finding.
- A change of slot is only a change in the file. It does not show which parent an allele came from.
- The tool does not rebuild whole haplotypes.

## Next

The planned study needs a public pangenome file and a computing cluster. I have neither in place, so that stage has not started.
