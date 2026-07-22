# Project Analysis Report Plan

## Summary

Produce the requested Markdown report from the current workspace, using the actual artifacts rather than assumptions. The analysis will compare:

- current outputs in `data/json/*.json` and `data/outputs/extraction_results.xlsx`
- OCR text in `data/texts/*.txt`
- expected labels from `training/attijari_merged_v8_corrected_training.json`
- base vs fine-tuned metrics recorded in `training/new-version.ipynb`

Important discovered facts to include:
- The four tested documents have expected labels in the training dataset.
- Current local extraction accuracy is weak: `23/52` exact fields, `10/33` exact non-null expected fields.
- Critical fields currently fail: `Ref IDC 0/4`, `N° Compte 0/4`, `Adresse Complète 0/4`.
- The notebook reports strong fine-tuned metrics, but the actual local JSON outputs do not match that quality, so deployment/evaluation mismatch must be highlighted.

## Report Content

Write the report with the exact requested sections:

- Current pipeline: PDF discovery, page image conversion, Tesseract OCR, Qwen/Ollama extraction, JSON normalization, Excel append.
- What works: modular structure, debug JSON traces, OCR often captures critical numbers, prompt is already strict, training notebook has schema validation and grouped split.
- Test results table: compare expected vs current extracted values for ABIDI, ASMA, ATTIA, and BORAPLAST.
- Field analysis:
  - `Source` works after Python normalization.
  - `Montant Prêt`, `Usage`, and some null fields are partially reliable.
  - `Ref IDC`, `N° Compte`, `Adresse Complète`, `Nature du Bien`, corporate fields, and hallucination-prone optional fields are unreliable.
- Root causes:
  - OCR noise affects Arabic/long scanned pages, but many failures happen despite correct OCR evidence.
  - LLM ignores nearby labels, chooses wrong IDs, hallucinates defaults, translates or invents addresses.
  - Excel appends stale runs, making workbook review misleading.
  - Dataset/evaluation may be too optimistic compared with local deployment.

## Key Technical Findings To Include

Use these concrete examples:

- ABIDI: expected `Ref IDC = 00998870` and account `0120059761072` are present in OCR, but model outputs registration-like `19606046` and hallucinated `123456789`.
- ASMA: expected Ref IDC, account, amount, and usage are present in OCR, but the model returns all nulls.
- ATTIA: expected account and address are present in OCR, but the model hallucinates `123456789`, `Piscine`, `Parking`, `S+1`, and date `1991`.
- BORAPLAST: corporate document expected `08391933`, `0062430681`, `600000`, industrial usage, and industrial equipment; model chooses unrelated `5358548309`, misses account/amount, and misclassifies as commercial.
- Current config reads PDFs from `data/pdfs`, while three source PDFs are in `data/input/pdfs`, so input-folder consistency should be flagged.

## Recommendations To Put In The Report

Prioritize:

- Quick fixes: regex candidates for Ref IDC, N° Compte, amount, surface, dates; clear Excel per run or add run timestamp; validate extracted values against OCR evidence; reject values not found in OCR.
- Medium improvements: OCR preprocessing, deskew/rotation detection, page filtering, better prompt requiring exact copied spans and page evidence, field-level evaluation script.
- Advanced improvements: test PaddleOCR/docTR/Azure/Google Document AI, hybrid OCR + regex + LLM normalization, confidence scores, human review workflow, evaluation dashboard.
- Schema additions for moral persons: borrower type, company name, company identifier, matricule fiscal, legal representative, legal representative ID, and company/property address separation.

## Test Plan And Assumptions

- Treat `training/attijari_merged_v8_corrected_training.json` as the expected-label source for the four tested documents.
- Treat `data/json/*.json` as the latest current pipeline output.
- Treat notebook base/fine-tuned metrics as reported metrics only, because the exported CSVs and adapter zip are not present locally.
- Do not rerun OCR or LLM during report writing unless explicitly requested.
- Deliver the report as Markdown in chat unless a file output is requested later.
