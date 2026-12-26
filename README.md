# QuoteCheck · 三厂报价复核

**CNY 102 can change which supplier wins.** A buyer ordering 120 machines receives a revised unit price, a per-unit crating charge and a promise to quote one last fee. QuoteCheck keeps that fee blank and shows the buyer exactly what to ask. Once the supplier confirms the full charge, the buyer can inspect every number against its original Chinese message.

[Illustrated walkthrough / 图文演示](DEMO.md) · [Source emails](round4/inputs/original.json) · [Local Spark responses](evidence/portable/D1-0-raw.txt) · [Checks](evidence/checks.json)

![The missing fee changes the decision at CNY 102](demo/03-hold.png)

## Try it in a minute

Download and extract the project. Open **[index.html](index.html)** in a browser. It contains a bilingual walkthrough of a recorded run. Local files need no sign-in, network, Python, Node, or model to view. If a repository viewer shows HTML source, open the extracted file locally.

1. In step 3, try CNY 101.99, 102.00 and 102.01. The sensitivity calculation changes. The actual unquoted total stays unknown.
2. In step 4, inspect the second message. The CNY 136 fee applies once to all 120 units. Supplier B (乙) wins at 10,326.00, followed by A (甲) at 10,344.00 and C (丙) at 10,360.00.
3. Open the actual [buyer worksheet](evidence/portable/review.html). Click a source ID in the table to highlight the related mail. Switch between the initial and amended versions, or print the current view.
4. In [orders.html](orders.html), select MN-12. The CNY 9.99 and 10.01 follow-ups change the lowest supplier by one cent either side of a tie. Follow-up 4 uses CNY 9.99 **per unit**. Follow-ups are alternatives, never cumulative. This file covers seven inquiries and 44 snapshots.

解压后打开 [index.html](index.html)。在“暂缓排名”页试算差一分钱的结果，再到“补函到达”核对整单费用。点击[交付底稿](evidence/portable/review.html)里的邮件编号可以回查中文原信。模型原始结果与复核说明都保留在本地。

## Verify the recorded work without inference

Use Node.js 24.11+ from the project root. Tested on 24.22.3. No npm install.

```powershell
node verify.mjs
```

The verifier works in a fresh `runs/verify-*` directory. It checks input and output SHA-256s, reconstructs the prompts, replays the labels, verifies sources, and compares the amount, hold decision, order and winner with the separate answer files. It checks four negative controls and rebuilds both sheets byte for byte. A first-run B1-3 failure is **expected and preserved**. An overall PASS means that both the original miss and the corrected replay matched the record. [Machine-readable checks](evidence/checks.json).

[Independent Decimal scorer](round4/score.py), optional with Python 3.14. Run it on a copy of the evidence folder or a new run as it writes a score in that folder. It never imports the decision engine. Set the path to the run you want to score. The fresh first pass intentionally exits 1.

```powershell
py -3.14 -I -B -X utf8 round4/score.py evidence/20261226030148838-audit
```

## Run actual Spark inference

Tested on Windows 11 x64, Intel i5-12490F, 32 GiB RAM, NVIDIA RTX 2070 8 GiB, driver 621.47, Vulkan0, Node.js v24.22.3, PowerShell 7. No cloud model, user credential, or global install is used by the workflow. **Only use synthetic material.** Input text, prompts and generated responses are saved in plaintext.

Use a short local path with a few GiB free. The [setup script](setup.ps1) shows the download size by default. The original run fetched the official model from Hugging Face. Model bytes 1,768,720,512 (1.647 GiB). Harness source and runtime archives add 27,650,799 bytes. Total payload 1,796,371,311 bytes (1.673 GiB), excluding protocol overhead. Only run the download line after approving that size.

```powershell
./setup.ps1
./setup.ps1 -Download
node run.mjs original
```

The runner rechecks the artifacts. The final HTML, exact visible model replies, requests, source positions, sanitized server log excerpts and run record land under a new `runs/<time>-original/`. The HTML is generated from that run even if it differs from the reference. Inspect the result before using it. A valid run may still hold a quote. A different runtime or device may change predictions.

- Already have all three exact files? Instead of the download line, use `./setup.ps1 -LocalAssets 'D:\path\to\archives'` with `harness.zip`, `win.zip` and the original GGUF filename. An existing runtime folder is never overwritten. To reuse an already prepared runtime directory, set the process-local `QUOTECHECK_ASSETS` to that directory. Never use an untrusted executable or source tree. A changed archive digest stops setup.
- Run `node run.mjs reserve` for the two later inquiries. `node run.mjs fresh` uses the corrected rules on the original four-case set. The first-pass ledger is retained [here](evidence/20261226025959512-audit/ledger.mjs). Optional CPU configuration `node run.mjs original --cpu` was not benchmarked.
- For another synthetic case, duplicate [original.json](round4/inputs/original.json) under `round4/inputs/` as `trial.json`, then run `node run.mjs trial`. Keep the array format, uppercase single-letter plus digits case IDs, three distinct suppliers such as 甲、乙、丙, sequential message numbers and at least one follow-up. Each update is evaluated independently against the first batch. Use plain decimal CNY prices followed by 元, quantities in 台, explicit tax and wooden-crate terms. Do not use real mail.
- To regenerate the fixed illustrated demo from the included evidence, run `node walkthrough.mjs`. The walkthrough reflects the supplied MX-7 trace. Fresh runs create their own worksheet.

## What ran where

| Component | Role and evidence |
| --- | --- |
| [SparkACEHarness](https://github.com/XHToken/spark-ace-harness/tree/241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6) | Official core modules imported in [run.mjs](run.mjs). `verifyModelFile` verifies model size and SHA-256. `LlamaRuntime` checks the runtime manifest, starts a one-slot server on loopback, verifies context and stops it. `createEdgeModelGateway` relays the stream, enforces sampling settings and watches for runaway output. |
| [Spark-X2.6-1.7B-GGUF](https://huggingface.co/XHToken/Spark-X2.6-1.7B-GGUF/tree/547ea7e236a6021ff027eab8e393f1bc38b6de81) | Official XHToken checkpoint, revision `547ea7e236a6021ff027eab8e393f1bc38b6de81`. Q4_K_M. Tags current unit price, superseded price, packaging fee or unknown. [Prompt](evidence/portable/D1-0-request.json), [raw output](evidence/portable/D1-0-raw.txt), [follow-up](evidence/portable/D1-1-raw.txt). |
| [Windows runtime](https://github.com/XHToken/spark-ace-harness/blob/241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6/resources/local-model/runtime.json) | Harness commit `241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6`. runtime-v1, backend commit `f0a99aabf082d42a7eb5cb3a605e8909a60cb547`. Context 4,096, output cap 768, seed 42, temperature 0, three CPU threads, no draft model. [Run record](evidence/portable/run.json) and [server timing excerpts](evidence/portable/runtime.log). |
| QuoteCheck | [Prompt construction and targeted recheck](round4/audit.mjs), [source matching and integer-fen arithmetic](round4/ledger.mjs), [HTML export](build.mjs). A contradictory two-price amendment can trigger one isolated second model question. Inspect [the initial labels](evidence/20261226025959512-audit/B1-0-raw.txt) and [the correction](evidence/20261226025959512-audit/B1-0-甲2-check-raw.txt). A failed check holds the result. |

The input fixture is prepared before inference. Only the relevant supplier texts and extracted candidate spans enter each model request. The follow-up prompt includes two unrelated synthetic examples. The checker reads the key separately. The portable launcher was extracted from the original test host. Its [own inference run](evidence/portable/run.json) uses the same prompts and returned identical visible MX-7 replies as the [development run](evidence/20261226030214297-audit/run.json). Earlier traces preserve the original host file hashes. Private station metadata and incidental response IDs were omitted. No runtime binaries or weights are redistributed.

## Results and limits

| Set | First run | Interpretation |
| --- | --- | --- |
| MX-7 development case | Both stages passed | Four missing or damaged annotation controls stopped ranking. |
| [B set](round4/inputs/fresh.json) | [27/28](evidence/20261226025959512-audit/first-score.json) | One valid quote was held. “除此不收费” was misread as waiving the crate fee. [Corrected replay](evidence/20261226025959512-audit/replay-score.json) passed 28/28 using the same frozen outputs. |
| [C set](round4/inputs/reserve.json) | [14/14](evidence/20261226030148838-audit/first-score.json) | Two new inquiries after the fix. Nine unresolved, four rankable and one tie. |

In the six B and C inquiries, 27 unresolved snapshots and two ties all stayed unranked. Counts are correlated because several alternatives share an initial batch. All emails are original synthetic examples. The developer knew the cases. The model did not receive the keys. These numbers do not estimate real supplier accuracy. Milliseconds in the demo cover a single local request through receipt of its stream, excluding startup and verification. No comparative speed claim is made.

A buyer must still check configuration, invoice and tax basis, delivery start date, validity and other fees. The parser covers a narrow vocabulary. Unexpected language can be misread. Tiered prices, mixed currencies and arbitrary contractual addenda are outside scope. No purchase or supplier contact is automated.

**Attribution and AI assistance.** The individual entrant directed the sourcing use case and authorized local testing. OpenAI Codex assisted with example generation, engineering, tests, diagnosis, the interface and documentation. Spark performed the recorded inference locally. No third-party customer material was used. [Model card](https://huggingface.co/XHToken/Spark-X2.6-1.7B-GGUF) and [Harness license](https://github.com/XHToken/spark-ace-harness/blob/241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6/LICENSE) identify Apache-2.0. Third-party downloads retain their upstream terms. No additional license grant is implied for this application.
