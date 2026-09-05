<!-- ABOUTME: Investigation of the 146 published books and improvement strategies for bylines, Welcome organization, category-canonical page styles, and images. -->
<!-- ABOUTME: Every finding is measured against the bytes production serves at pointer c180fada2788; decisions needing the owner are stated in SCQA form. -->

# Corpus editorial standards: investigation and improvement strategy

**Date**: 2026-09-05
**Author**: Claude + Remy
**Status**: Investigation complete; strategies proposed; six owner decisions open
**Scope**: The four concerns raised on 2026-09-05 — author bylines, Welcome page organization and cross-references, category-canonical writing styles, and images in pages.
**References**: `.ai/analyses/07_image-assets-architecture.md`, `.ai/analyses/03_math-expressions-architecture.md`, `.ai/analyses/cl0359_note_validator_heading_reconciliation_target_architecture.md`, `.ai/knowledges/07_book_authoring_guide.md`, `.ai/knowledges/08_epub_image_review.md`, `.ai/knowledges/09_bookops_control_plane.md`, `.ai/knowledges/10_contributing_books_end_to_end.md`, `scripts/book-rewrite/gen-book.mjs`, `scripts/book-rewrite/validate-notes.mjs`, `scripts/book-rewrite/section-schema.json`, `scripts/booklib/make-welcome.mjs`, `scripts/booklib/derive-milestone.mjs`, `packages/frontend/src/data/curation/`

---

## Executive summary

I captured the bytes production actually serves for all 146 books — 10,616 markdown
pages, 51 MB — and measured the four concerns against that corpus rather than against
local workspaces. The concerns are all real, but they are not equally hard, and two of
them are much cheaper to fix than they look.

**The byline gap is already fixed and simply never shipped.** 112 of 146 live Welcome
pages carry no author byline. But every one of the 146 books has complete `authors` in
its `meta.json`, the generator gained the byline on 2026-08-30 (`d6d9159`), and a
migration the same day already regenerated the local workspaces against it. Comparing every local workspace
against live for the 86 regenerable books: **5,374 of 5,434 pages are byte-identical, and
only 60 pages differ** — 56 books differ in `Welcome.md` alone. That unreleased delta
carries both the byline and, for 52 books, the cover image on the Welcome page. At the
measured rail throughput of 55 seconds per book, shipping it is a single ~1-hour batch.

**The Welcome organization has already converged; what is missing is the linking.** 130
of 146 Welcome pages already have the target shape — overview prose, then
`## Reading Paths`. The real defect is the one Remy named: **134 of 146 overviews (92%)
contain zero links into the book**, and the median overview is only 106 words. Fixing
this is unusually cheap, because `welcome.summary` is a free-form markdown array, the
`[[Target|alias]]` link form is already used 16,088 times across 85 books, and — critically
— the Welcome page is **not** decoder-reviewed and the approval fingerprint covers
`reading_paths` only, not the summary. Rewriting an overview needs no fresh human
review. Re-cutting reading paths does.

**Category-canonical styles have no data model to hang on.** There is no category,
genre, or discipline field anywhere in `meta.json`, `BookMeta`, or the section schema. The
required-heading contract is keyed by `(language, type)` — English and Korean only. One
hard-coded renderer produces every concept page and every thread page in the corpus.
The 10 frontend "clusters" are a reader-facing taxonomy organized by question, not by
discipline, and should not be overloaded. This is the one concern that is a genuine
architecture project. The corpus is also already fragmented by *history* rather than by
design: 65 distinct concept-page heading signatures and 113 thread-page signatures, with
the current renderer accounting for only about half of live pages.

**The image gap is a rights gap, not a tooling gap.** The platform supports images
end-to-end — storage, worker route, renderer, placements, provenance, localized captions.
Yet the corpus has 26 published figures in 3 books, and **every one of them is a
`source-figure` extracted from an EPUB. Zero editorial diagrams have ever been published,
because `derived_diagram_publication` is approved for 0 of the 86 books that carry a
grants file.** That single unapproved grant scope blocks the entire class of illustration
Remy is asking for.
A second, smaller blocker: 15 live books have no `meta.language`, and the generator
refuses any image on a book without one.

---

## Method and evidence base

All corpus measurements come from the live release pointer
`infinity-notes/active-release.json` at `sha256 c180fada2788…`, read through the
read-only R2 client (`scripts/walgit-publish/r2-read.mjs`, which has no write verb by
construction). I captured every source object — `meta.json` and `notes/**/*.md` — for all
146 books into a private scratch tree, then measured against those bytes. Asset counts
come from an object listing rather than a download.

Artifacts, all under the Git-ignored `.infinity-notes/bookops/corpus-audit/`:

| Artifact | Contents |
| --- | --- |
| `live/<id>/…` | The captured live corpus: 146 books, 10,616 pages, 51 MB |
| `live-listing.json` | Per-book object inventory including every asset path and size |
| `welcome-shape.json` | Per-book Welcome heading structure, byline detection, link counts |
| `category-firstpass.json` | Proposed category per book — **a proposal, not a decision** |

Where a claim concerns tooling rather than content, it is cited to the file and behaviour
in the repository. Where a number describes local workspaces rather than production, it
says so explicitly.

---

## Part I — The corpus as it stands

| Measure | Value |
| --- | --- |
| Published books | 146 |
| Published markdown pages | 10,616 |
| — concept pages | 4,732 |
| — thread (argument) pages | 5,587 |
| — Welcome / About | 146 / 146 |
| — other | 5 (volume indexes in `great-mental-models`) |
| Wikilinks | 91,219 (75,131 plain, 16,088 aliased across 85 books) |
| Asset objects | 134 (55.0 MB): 108 covers, 26 figures |
| Books with no asset at all | 38 |
| In-page image references | 27, across 4 books |
| Inline math spans | 910, across 48 books |
| Display-math blocks | 2 |
| Markdown tables | 1 page in the whole corpus (`the-information`) |

### The two tiers govern everything that follows

Every improvement strategy is constrained by a partition established during the I369
migration and recorded in `.infinity-notes/bookops/walgit-migration/inventory.json`:

- **Packet tier — 86 books** (`already-staged`). A complete workspace exists with
  `book-build/` sections, ledgers, and a decoder review. These books can be regenerated,
  re-validated, and re-released through the normal pipeline.
- **Preservation tier — 60 books** (`workspace-incomplete`). These are live-frozen
  captures of served bytes. There is no regenerable workspace and no section records.
  `PRESERVATION.json` carries a `non_claim` asserting no source, rights, or coverage
  position. **Nothing in this tier can be improved by regeneration.** Improving one means
  rebuilding its workspace from source, which is legacy-recovery work (I351), not
  editorial work.

Read every count below with that split in mind: roughly 59% of the corpus is improvable
today, and 41% is not.

### Release throughput is not the bottleneck

The I369 batch released 142 books live-verified on 2026-09-05 between 08:53Z and 11:30Z:
**a median of 55 seconds per book** (p10 43s, p90 78s). A corpus-wide re-release of the
packet tier is a ~1.5-hour operation. Authoring and review, not the rail, set the pace.

---

## Part II — Concern 1: author bylines

### What the corpus shows

| Measure | Count |
| --- | --- |
| Live Welcome pages **with** an author byline | 34 |
| Live Welcome pages **without** one | **112** (77%) |
| — in the packet tier (regenerable) | 58 |
| — in the preservation tier (frozen) | 54 |
| Books whose `meta.json` lacks `authors` | **0** |
| Live `# H1` equal to `meta.title` | 129 (packet 85/86, preserved 44/60) |

### Why the gap exists

`renderWelcome` in `scripts/book-rewrite/gen-book.mjs:425` already emits the byline
directly beneath the title, exactly as Remy describes:

```
# ${config.meta.title}

*${byline}*
```

The comment above it notes that `meta.authors` is validated as a non-empty array before
generation, so no fallback is needed — and the corpus confirms it: all 146 books have
authors. **This is purely a rendering-vintage gap.** The 112 books without a byline were
rendered by an older generator and have not been re-rendered and re-released since.

The renderer gained the byline in `d6d9159` on 2026-08-30, and a migration recorded the
same day under `.infinity-notes/bookops/byline-migration/` (its `generator_commit` is that
commit) already did the regeneration for the local workspaces: 109 Welcome surfaces examined, 88 finished with a
byline, 21 exceptions where section validation failed and the book could not be
regenerated at all.

### The unreleased delta is small, safe, and already authored

Comparing every packet-tier workspace against the live bytes, page by page:

| Measure | Value |
| --- | --- |
| Pages compared | 5,434 |
| Byte-identical | **5,374** |
| Differing | **60** |
| Added or removed | 0 |
| Books fully identical | 28 |
| Books differing in `Welcome.md` only | 56 |
| Books differing in `Welcome.md` + `About.md` | 2 |

**All 58 packet-tier books missing a byline already have one in their local workspace.**
The change is authored and sitting unreleased.

The delta carries a second improvement for free: **52 local `book-config.json` files embed
the book's cover image into `welcome.summary`**, so releasing this batch also puts a
cover image on 52 Welcome pages. Exactly one live book does that today (`why-we-sleep`).

### Strategy

**S1. Ship the existing delta as one release batch.** No authoring, no review, no code
change. It closes 58 of the 112 byline gaps and adds 52 Welcome covers. Verify with a
parity audit; the batch is a ~1-hour rail operation.

**S2. Make the byline a gate, not a convention.** `validate-notes.mjs` currently requires
only the `Reading Paths` heading on a Welcome page. Add a check that the Welcome page
carries a byline line matching `meta.authors`, so vintage drift cannot silently recur.
This is a small TDD change against the existing validator.

**S3. The 54 preservation-tier books need a decision, not a fix** — see D5 below.

---

## Part III — Concern 2: Welcome organization and cross-references

### The organization has largely converged already

| Shape | Books | Packet | Preserved |
| --- | --- | --- | --- |
| A. Overview prose → `## Reading Paths` | **130** | 79 | 51 |
| B. Sectioned essay (several `##`) → `## Reading Paths` | 6 | 6 | 0 |
| C. `## Reading Paths` first, then extra sections | 6 | 0 | 6 |
| D. Other | 4 | 1 | 3 |

Only 7 packet-tier books deviate from the target shape, and 6 of those (shape B:
`efficiently-inefficient`, `range`, `secrets-of-sand-hill-road`,
`the-art-of-thinking-clearly`, `the-soros-lectures`, `total-freedom`) deviate by having
**more** overview content, not less — a full sectioned essay ending in a "Qualified
Synthesis". Their pre-heading overview measures 2–6 words only because the substance
lives inside the `##` sections.

This matters for the target: shape B is arguably closer to "detailed and comprehensive"
than the dominant shape A. Converging B down to a single unsectioned paragraph block
would lose material. The target should be defined as *depth and linking*, with sectioning
inside the overview permitted.

### The real defect is that overviews do not link into the book

| Measure | Value |
| --- | --- |
| Overviews containing **zero** wikilinks | **134 of 146 (92%)** |
| Overviews containing at least one | 12 |
| Total links in all overviews combined | 113 |
| Overview length, median | 106 words |
| Overviews under 50 words | 31 |
| Overviews of 800+ words | 21 |

The corpus is densely linked *everywhere else* — 91,219 wikilinks — but the page a reader
lands on first is a dead end. A reader finishing the `a-theory-of-justice` overview has
read eight paragraphs naming the original position, the veil of ignorance, maximin, the
difference principle, and reflective equilibrium, and can click on none of them.

### Why this is cheap to fix

Four properties of the pipeline make dense overview linking a low-cost change:

1. **`welcome.summary` is free-form markdown.** It is a string array in
   `book-build/book-config.json` that the renderer joins with blank lines. It already
   holds `##` headings (shape B) and `![...](assets/cover.jpg)` image references (52
   books). Nothing in the schema restricts it to plain prose.
2. **The alias link form is proven at scale.** `[[Target|readable label]]` is parsed by
   both the validator (`validate-notes.mjs:184`) and the note processor, and is used
   **16,088 times across 85 books**. Prose can link without contorting its sentences.
3. **The Welcome page is not decoder-reviewed.** The rubric in `decoder-review.mjs`
   defines dimensions for `concept` and `thread` only; sampled rubric files score 116
   notes and include neither `Welcome.md` nor `About.md`. Rewriting an overview does not
   invalidate a decoder acceptance.
4. **The approval fingerprint does not cover the summary.** `make-welcome.mjs` computes
   `paths_fingerprint` over `config.welcome.reading_paths` alone, and the independent
   human semantic-distinctness review is bound to that fingerprint. **Editing
   `welcome.summary` requires no fresh review; editing `reading_paths` requires a new
   independent human review for every book touched.**

Every link must resolve — `unresolved-wikilink` is a hard error — so overview links are
self-checking against the book's own graph.

### One hard constraint on how the edit is made

The `rendered` milestone requires that the canonical notes tree exactly equal a
deterministic re-render of the current section records
(`derive-milestone.mjs:48-67`). **Welcome pages must never be hand-edited.** Every
improvement is authored into `book-config.json` and rendered through
`make-welcome.mjs` → `gen-book.mjs`.

### Strategy

**S4. Render reading paths as a numbered list.** Remy asked for numbered reading paths
with sections. This is a pure renderer change in `renderWelcome` — the path label becomes
a numbered section heading and its items a numbered or nested list. It touches no
config, changes no fingerprint, and needs no per-book review. It does, however, rewrite
`Welcome.md` for every book, so it must ship as a deliberate corpus-wide re-render.

**S5. Define the canonical Welcome contract and enforce it.** Extend the
`requiredHeadings` contract for `Welcome` so the target shape is a gate rather than a
convention: a byline beneath the title, an overview before the first path, and
`Reading Paths` as the final section. Shape-C and shape-D books then fail visibly rather
than drifting silently.

**S6. Author linked overviews, book by book, into `welcome.summary`.** This is the
genuine editorial work — roughly 86 books of it, since the preservation tier cannot be
touched. Set a concrete standard rather than "more links": every core concept or argument
named in the overview must link to its page on first mention, using alias form so the
prose reads naturally. A useful floor, given the corpus, is one link per 40–60 words of
overview and a minimum overview length well above the current 106-word median. Books at
shape B keep their sections; the sections gain links.

**S7. Do not re-cut reading paths in the same pass.** Changing `reading_paths` invalidates
`paths_fingerprint` and demands a fresh independent human review per book. Keep that
separate from the overview work so the cheap change is not gated behind the expensive one.

---

## Part IV — Concern 3: category-canonical writing styles

This is the concern with the largest gap between what is asked and what exists.

### There is no category anywhere

The union of fields across all 151 local `meta.json` files is exactly: `id`, `title`,
`authors`, `description`, `language`, `coverImage`, `noteCount`, `defaultNote`,
`source_corpus_sha256`. `BookMeta` in `packages/note-processor/src/types.ts:19` carries
`id`, `title`, `authors`, `description`, `noteCount`, `coverImage`. The section schema has
no category. **Nothing in the authoring pipeline knows what kind of book it is
processing.**

### The frontend "clusters" are a different axis and should not be overloaded

`packages/frontend/src/data/curation/` holds 146 per-book records, each with a `cluster`
drawn from a 10-value taxonomy in `shelves.json`:

| Cluster | Books | Cluster | Books |
| --- | --- | --- | --- |
| structures-power | 42 | history | 10 |
| value | 21 | human-potential | 9 |
| decisions | 16 | coordination | 8 |
| reality | 13 | civilization-machinery | 7 |
| understand-communicate | 13 | future-building | 7 |

These are reader-facing shelves phrased as questions — "What Is Real?", "How Do We
Coordinate?" — chosen for browsing, not for authoring. A book about market microstructure
and a book about political legitimacy can share a shelf while needing entirely different
page structures. Category is an **orthogonal, authoring-facing axis**, and conflating the
two would damage both. Note also that the cluster lives in a frontend overlay whose own
comment calls it temporary — it never reaches the workspace where generation happens.

### One renderer produces the whole corpus, and history has already fragmented it

`gen-book.mjs` hard-codes exactly one concept template and one thread template. The
required headings live in a single table in `validate-notes.mjs:19-97`, keyed by
`(language, type)` for `en` and `ko` only:

- **concept** — Examples in the Book · Boundaries and Common Confusions · Why the Book
  Needs It · Source References (optional: Failure Modes)
- **thread** — How the Argument Works · Evidence and Cases · Limits and Counterpressure ·
  What Follows · Connections · Source References

The live corpus has drifted far from that single shape:

| Page type | Distinct heading signatures | Dominant signature | Second |
| --- | --- | --- | --- |
| concept (4,732) | **65** | 1,730 (37%) | 1,418 (30%) |
| thread (5,587) | **113** | 2,829 (51%) | 1,211 (22%) |

The current renderer accounts for about 2,376 concept pages (50%) and 2,886 thread pages
(52%). **Roughly half the corpus already fails to match the one canonical shape**, from
generator vintage rather than editorial intent. Any category work must reckon with this
existing drift, not just add a new axis on top of it.

The drift also contains genuine, unrecognised category signal — earlier authors reached
for discipline-shaped sections and had nowhere to put them:

- `Definition and Mechanism · Appropriate Use · Counterexample or Misuse · Boundary With
  Neighboring Models · Provisional Cross-Volume Links` — 78 pages in `great-mental-models`
- `Visual Reasoning in Words` — 66 threads (`shape` 55, `getting-more` 10, `uncountable`
  1), a prose substitute for the diagrams the pipeline could not supply
- `Source Perspectives`, `Argument Map`, `Place in the Whole` — variants across ~300 pages

### What the schema already supports, and what it does not

The section schema does support **within-book** comparison: every concept may carry
`boundaries[]` of `{neighbor, positive_distinction, negative_distinction}`, and every
thread carries `link_roles[]` with roles `prerequisite | evidence | elaboration |
qualification | counterpoint | application`. Remy's political-science example — "how each
concept compares and contrasts with other concepts" — is therefore *already expressible*;
it is a matter of requiring and rendering it, not of inventing it.

What is **not** supported is comparison across books — "or other thinkers". Wikilinks are
book-scoped and `unresolved-wikilink` is a hard error, so a cross-book reference cannot be
a link today. The only cross-book relation that exists is `kindred` in the frontend
curation overlay. `great-mental-models` attempted this with a "Provisional Cross-Volume
Links" section on 78 pages; being preservation-tier and frozen, it stands as an
unrepeatable experiment rather than a pattern.

### A first-pass category distribution, for sizing only

Assigning all 146 live books to a proposed six-value vocabulary
(`.infinity-notes/bookops/corpus-audit/category-firstpass.json`) gives:

| Category | Books | Packet | Preserved |
| --- | --- | --- | --- |
| political-theory | 40 | 31 | 9 |
| economics-finance | 39 | 26 | 13 |
| practice-craft | 27 | 9 | 18 |
| science-math | 21 | 11 | 10 |
| history | 18 | 8 | 10 |
| **narrative** | **1** | 1 | 0 |

**This is a proposal for sizing, not a decision.** Category assignment is an editorial
judgment that belongs to Remy, exactly as cluster assignment did.

Two observations follow directly:

1. **Political theory and economics/finance are 54% of the corpus.** Building two
   category templates well covers most of the value; building six covers the long tail.
2. **The narrative category has exactly one book.** `the-little-prince` is currently
   forced into the general model as 33 "concepts" (*Adult Literalism*, *Baobab Problem*,
   *Ephemerality*) and 26 argumentative "threads" (*Care Creates Obligation and
   Uniqueness*). The mismatch Remy predicted is visible and real — character, scene,
   chronology, and voice are all absent from the model. But designing a full narrative
   graph for one book is speculative. The honest position: design it when a narrative
   intake is actually queued, and treat `the-little-prince` as the pilot rather than the
   justification.

### Math deserves its own note

KaTeX, `remark-math`, and `rehype-katex` are already wired into the frontend and markdown
packages, and `math-validation.mjs` guards against math accidentally trapped in code
spans. Yet the corpus contains **910 inline math spans and exactly 2 display-math
blocks**, and only 48 of 146 books use math at all. For a `science-math` category the
gap is not capability but convention — there is no template slot that says "state the
result formally here", so authors inline everything or write it out in prose. Similarly,
the entire corpus contains **one** markdown table.

### Strategy

**S8. Introduce `category` as an explicit, authoring-facing field.** It must be available
at generation time, so it belongs in `book-config.json` (and, if the reader-facing surface
needs it, mirrored into `meta.json` and `BookMeta`). Placement is decision D2.

**S9. Key the heading contract on category.** Change `requiredHeadings(language, type)` to
`requiredHeadings(language, type, category)` with the current contract as the default, and
per-category additions layered on top. This is the single highest-leverage change: the
validator, the bilingual parity checker, and (via a matching change in `gen-book.mjs`)
the renderer all derive from that one table. `cl0359` already established that this table
is the one canonical contract and guarded it against divergence — extend it rather than
forking it.

**S10. Express each category as additive sections over the common core**, so that the
source-grounding, boundary, and evidence guarantees stay universal:

| Category | Concept page adds | Thread page adds |
| --- | --- | --- |
| political-theory | *Where Thinkers Differ* — required `boundaries[]` naming rival positions | *Objections and Replies* |
| economics-finance | *Mechanism and Conditions* | *Evidence and Identification* |
| science-math | *Formal Statement* (display math), *Worked Example* | *Derivation*, *Assumptions and Scope* |
| history | *Period and Setting* | *Historiographical Dispute* |
| practice-craft | *How to Apply It*, *Failure Modes* (promote from optional) | *When It Does Not Work* |
| narrative | replaces the model — node kinds behind the shared invariant (D6 here is superseded by D-12 in `cl0349_community_platform_gaps_remediation_strategy.md` §3.4) | same |

**S11. Extend the decoder rubric per category.** `DIMENSIONS` in `decoder-review.mjs` is
fixed at 5 concept and 6 thread dimensions. A category section that no rubric dimension
scores is a section nothing checks the quality of.

**S12. Do not retrofit the existing 65 + 113 signatures.** Fixing historical drift and
introducing category styles are separate programmes. Conflating them turns a bounded
design change into a corpus-wide rewrite of 10,300 pages. Apply category templates to new
intake and to deliberate re-authoring waves; treat the drift as its own tracked debt.

---

## Part V — Concern 4: images

### What the corpus actually has

| Measure | Value |
| --- | --- |
| Asset objects | 134 (55.0 MB) |
| — covers | 108 |
| — in-page figures | **26** |
| Books with any in-page figure | **3** (`thinking-in-bets` 9, `trades-quotes-and-prices` 16, `theory-and-reality` 1) |
| Books with a cover embedded in the Welcome page | 1 (`why-we-sleep`) |
| Books with no asset at all | 38 |
| Books with no `coverImage` in `meta.json` | 34 |
| **Editorial diagrams ever published** | **0** |

Decoding the `infinity-image-meta` comment on all 26 published figures confirms every one
is `kind: source-figure`, extracted from the frozen source EPUB and carrying explicit
project authorization dated 2026-08-11. Not one is a `kind: editorial-diagram`.

### The platform is complete; the rights are not

Everything needed to render an image already exists and is exercised in production:
`assets/` as a source-owned sibling of `notes/`, a read-only worker route, a frontend
`NoteImage` renderer, and `renderFigures` in `gen-book.mjs` emitting placement-aware
figures with provenance, rights, and localized alt and caption text. Placements are
defined for both page types (`after-synthesis`, `after-key-examples`,
`after-why-it-matters` for concepts; `after-claim`, `after-argument`,
`after-sub-threads` for threads). `.ai/knowledges/08_epub_image_review.md` documents the
full review-and-promotion procedure.

The blocker is upstream of all of it. Owner grant status, counted by book across the 86
books that have a grants file (88 grant records per scope, since two books carry two
source candidates):

| Scope | Books approved | Books with only pending grants |
| --- | --- | --- |
| `private_processing` | 86 | 0 |
| `quotation_publication` | 28 | 58 |
| `source_visual_publication` | **4** | 82 |
| `derived_diagram_publication` | **0** | **86** |

The four `source_visual_publication` approvals are precisely the three books with figures
plus `why-we-sleep`. And `derived_diagram_publication` — the scope covering exactly the
"illustrate the core concept or analogy" images Remy is asking for — **has never been
approved for any book.**

### The source-figure supply is thinner than it looks

`visual-inventory.json` exists for 91 workspaces and records a deliberate judgment per
source unit. Across **5,060 assessed source units, only 25 are flagged
`visually_essential`**, against 288 recorded image candidates. The rationales are
substantive — for `a-theory-of-justice`, every unit is marked not visually essential
because "the OCR layer carries prose only; running headers, folios, and footnote citation
blocks are excluded as apparatus".

plibrary reinforces this. It extracts images from EPUB (`ebooklib`) and PDF (PyMuPDF) and
has pulled 2,000+ images across 38 books — but the volume is dominated by scanned page
images (861 for `capital-volume-i`, 414 for `market-design`, 312 for `republicanism`), not
figures. **For a corpus this heavily weighted toward political theory and philosophy,
source figures barely exist.** The `shape` book writing 55 "Visual Reasoning in Words"
sections — a book literally about geometry, describing its diagrams in prose — is the
clearest evidence that the demand is for *editorial diagrams*, not extraction.

### A second, smaller blocker

`validateImageRecords` (`gen-book.mjs:487`) throws at line 508 if a book carries an image without
`meta.language`, because alt and caption text are localized maps keyed by language.
**15 live books have no `meta.language` and therefore cannot carry any image at all**:
`a-world-appears`, `age-of-thinking`, `age-of-thinking-en`, `age-of-thinking-ko`,
`americana`, `capital`, `capital-and-ideology`, `great-mental-models`, `market-design`,
`mastra-guidebook`, `measure-what-matters`, `nexus`, `square-and-tower`,
`the-book-of-elon`, `the-little-prince`.

### Strategy

**S13. Resolve `derived_diagram_publication` first.** Nothing else in this concern can
proceed without it. It is one owner decision covering the whole corpus — decision D1.

**S14. Ship the 52 Welcome covers already sitting in the delta.** The cheapest real
increase in imagery in the corpus, and it comes free with S1.

**S15. Backfill `meta.language` for the 15 books that lack it.** A prerequisite, trivially
cheap for the packet-tier books among them; the rest are preservation-tier and blocked by
D5.

**S16. Build the missing capability: an editorial-diagram authoring path.** The schema
accepts `kind: "editorial-diagram"` and the renderer will render it, but no tool produces
one. There is no diagram source format, no build step, no provenance convention for a
diagram the project drew itself, and no review procedure — `08_epub_image_review.md`
covers extraction only. This is genuinely new work, and it should be designed as a small
vertical slice on one book before any fleet campaign.

**S17. Make the visual inventory ask a second question.** Today it asks whether a source
unit contains a visually essential *source* figure — and honestly answers "no" 5,035 times
out of 5,060. It should also ask whether a concept or argument would be *better explained
by a diagram we draw*. That question has never been asked of the corpus, and it is the
one Remy is actually raising.

**S18. Treat display math and tables as part of the same concern.** With 2 display-math
blocks and 1 table across 10,616 pages, the pipeline's expressive range is far under-used.
The category templates in S10 are where that changes.

---

## Part VI — Constraints every strategy must respect

1. **Welcome and concept pages are generated, never edited.** The `rendered` milestone
   requires the notes tree to equal a deterministic re-render. All content changes go
   through `book-config.json` and the section records.
2. **The preservation tier cannot be regenerated.** 60 books, 41% of the corpus, are
   outside the reach of every authoring change.
3. **Reading-path changes are expensive; overview changes are not.** `paths_fingerprint`
   covers `reading_paths` only, and a change requires a fresh independent human
   semantic-distinctness review bound to the new fingerprint.
4. **Concept and thread changes re-trigger decoder review; Welcome changes do not.**
   Rubric scores bind to exact note hashes, and the rubric covers concept and thread pages
   only.
5. **Images require an approved grant scope per book**, and the generator refuses images
   on any book without `meta.language`.
6. **The rail is fast.** 55 seconds per book. Design for authoring throughput, not
   release throughput.

---

## Part VII — Proposed sequencing

**Wave 0 — ship what is already done.** Release the existing 60-page delta: 58 bylines
and 52 Welcome covers, no authoring, no code change. Then add the byline gate (S2) so it
cannot regress.

**Wave 1 — cheap corpus-wide presentation wins.** Numbered reading paths (S4), the
canonical Welcome contract as a gate (S5), and `meta.language` backfill (S15). All are
renderer or validator changes, released as one re-render of the packet tier.

**Wave 2 — linked overviews.** The main editorial effort of S6, across 86 books. No fresh
human review required, which is what makes it tractable. Run it as a fleet campaign with
a measurable acceptance bar (link density and overview length).

**Wave 3 — category architecture.** D2 and D3 first, then S8–S11 as a design issue with
its own gates, piloted on political-theory and economics-finance since they are 54% of
the corpus.

**Wave 4 — images.** Blocked on D1. If approved: the editorial-diagram vertical slice
(S16), then the second inventory question (S17), then a supply campaign.

Waves 0 and 1 are independent of every open decision and can start immediately. Waves 2
and 3 are independent of each other and can run in parallel.

---

## Part VIII — Decisions needed from the owner

### D1 — Editorial diagram publication

**Situation.** The platform renders images end-to-end, the schema accepts
`kind: "editorial-diagram"`, and `derived_diagram_publication` exists as a defined owner
grant scope. The corpus has 26 published figures, all extracted source figures in 3 books.

**Complication.** `derived_diagram_publication` is approved for **0 of the 86 books**. Every
diagram the project would draw to explain a concept or analogy — the substance of Remy's
fourth concern — is blocked by that scope, and the source-figure supply cannot substitute:
only 25 of 5,060 assessed source units were judged visually essential, and books like
`shape` resorted to describing diagrams in prose across 55 pages.

**Question.** Should `derived_diagram_publication` be approved, and at what granularity —
corpus-wide, per category, or per book?

**Answers.**
- *Approve corpus-wide.* Pro: unblocks everything in one decision; a project-authored
  diagram carries no third-party rights risk since the project owns the drawing. Con:
  grants ahead of any actual diagram existing; a diagram that reproduces a source figure's
  distinctive expression is a rights question the scope name does not settle.
- *Approve per category, starting with science-math and economics-finance.* Pro: aligns
  approval with the books where diagrams add the most and where the drawing is most likely
  genuinely independent of the source. Con: leaves political theory — the largest category
  — unserved, though it is also where diagrams are least obviously needed.
- *Approve per book alongside the existing grant workflow.* Pro: consistent with how
  `source_visual_publication` is already handled; keeps each decision small. Con: 86
  decisions, and the throughput cost lands before any capability exists to use it.
- *Defer until a pilot exists.* Pro: decides with a real artifact in hand rather than in
  the abstract. Con: S16 cannot ship even a pilot to production without the grant.

**Recommendation.** Approve for one pilot book now, so S16 can build and prove the
authoring path end to end, and take the corpus-wide decision with that artifact in hand.

### D2 — Where `category` lives

**Situation.** Category must be readable at generation time to drive templates, and
possibly at read time to drive presentation. Today no field exists; the nearest thing is
`cluster` in a frontend-only curation overlay.

**Complication.** The three candidate homes have materially different costs.
`book-config.json` is private and travels in the packet but never reaches a reader.
`meta.json` is a served source object compared byte-for-byte by the parity audit, so
adding a field is a content change requiring a re-release of every book. The curation
overlay is deployment-time only and never reaches the generator.

**Question.** Where does `category` live, and does it need to reach readers at all?

**Answers.**
- *`book-config.json` only.* Pro: exactly where the generator needs it; no re-release, no
  parity impact, no `BookMeta` change. Con: invisible to readers; a second mechanism is
  needed later if the frontend ever wants it.
- *`meta.json` (plus `BookMeta`).* Pro: one field, travels with the book, available
  everywhere. Con: forces a corpus-wide re-release and touches the parity contract; the 60
  preservation-tier books cannot receive it at all.
- *Both, with `book-config.json` canonical and `meta.json` mirrored.* Pro: generator gets
  it immediately, readers get it whenever a re-release happens anyway. Con: two places to
  keep consistent; needs a drift guard.

**Recommendation.** `book-config.json` canonical now, since only the generator needs it
for S9–S11. Revisit mirroring into `meta.json` if and when a reader-facing need appears.

### D3 — How binding are category templates

**Situation.** The heading contract is a hard publication gate today: a page missing a
required heading fails validation.

**Complication.** Roughly half the live corpus already fails to match the single canonical
shape, from generator vintage. Making category sections equally binding either blocks a
large set of books or forces a rewrite far beyond the intended scope.

**Question.** Are category sections required, recommended, or required only for new intake?

**Answers.**
- *Required for all.* Pro: one standard, no ambiguity, quality is enforced. Con: turns a
  design change into a 10,300-page rewrite and would fail books that are fine today.
- *Required for new intake and re-authoring waves; existing pages grandfathered.* Pro:
  bounded; every new book is right by construction; matches how the drift arose. Con: two
  standards coexist for a long time, and the corpus stays visibly inconsistent.
- *Recommended only, reported but not gated.* Pro: zero blocking risk. Con: a
  recommendation with no gate is how the 65 and 113 signatures happened in the first place.

**Recommendation.** Required for new intake and for any book in a re-authoring wave;
grandfathered elsewhere, with the gap reported by `bookops fleet` so the debt stays
visible rather than forgotten.

### D4 — Reading paths: render-only or re-cut

**Situation.** Remy asked for reading paths as a numbered list with sections. The current
renderer emits a bold label and a bullet list.

**Complication.** Changing the *rendering* is a one-line-class change requiring no review.
Changing the *content* of `reading_paths` invalidates `paths_fingerprint` and requires a
fresh independent human semantic-distinctness review — by a reviewer independent of the
lead editor — for every book touched.

**Question.** Does this pass change only the rendering, or also re-cut the paths?

**Answers.**
- *Render-only.* Pro: ships in Wave 1 across the whole packet tier with no per-book
  review. Con: leaves any genuinely poor path cuts in place.
- *Re-cut as well.* Pro: fixes substance and presentation together. Con: 86 independent
  human reviews; would dominate the schedule and delay the cheap win indefinitely.

**Recommendation.** Render-only now. Treat path re-cutting as a separate, per-book
editorial judgment raised only where a specific book's paths are actually wrong.

### D5 — The preservation tier

**Situation.** 60 books (41%) are live-frozen captures with no regenerable workspace. Of
the 112 missing bylines, 54 are here; so are 16 of the 17 title mismatches, 9 of the 16
format outliers, and most of the books lacking `meta.language`.

**Complication.** No editorial improvement can reach them. Rebuilding a workspace means
re-acquiring the source and re-running the full pipeline — legacy-recovery work already
scoped under I351, not editorial work.

**Question.** What is the standing disposition for the preservation tier during this
programme?

**Answers.**
- *Leave frozen; scope all editorial work to the 86.* Pro: honest and bounded; the
  `non_claim` already states the tier makes no coverage assertion. Con: the corpus stays
  visibly inconsistent, and a reader cannot tell which tier a book is in.
- *Prioritise rebuilding by editorial impact.* Pro: shrinks the frozen set over time,
  starting where the gap is most visible. Con: pulls I351 recovery work into an editorial
  programme and depends on source availability per book.
- *Rebuild all 60 first.* Pro: one consistent corpus afterwards. Con: blocks every
  improvement behind the largest and least predictable piece of work in the programme.

**Recommendation.** Leave frozen for this programme and scope all four concerns to the 86
regenerable books, stating the tier split plainly in whatever issue this becomes. Feed the
measured editorial gap into I351 as prioritisation input, not as a dependency.

### D6 — The narrative category

**Situation.** Remy asked for a distinct organization for novels, on the correct ground
that stories do not decompose into concepts and arguments.

**Complication.** The corpus contains exactly one narrative work. `the-little-prince` is
currently forced into 33 concepts and 26 argumentative threads, which demonstrates the
mismatch — but one book is a thin basis for designing a second graph model, and it is one
of the 15 books with no `meta.language`.

**Question.** Design the narrative model now, or when narrative intake actually begins?

**Answers.**
- *Design now.* Pro: the next narrative book lands on a ready model; the mismatch is
  already demonstrable. Con: designing a graph model against a single 30-unit novella
  risks a model fitted to one book.
- *Design when a narrative intake is queued, using `the-little-prince` as the pilot.* Pro:
  designed against real demand with at least two instances to generalise from. Con: the
  next narrative book waits on the design, or lands in the wrong model.
- *Decide the vocabulary now, defer the model.* Pro: `category: narrative` exists, so
  narrative books are at least identifiable and excluded from the wrong templates. Con:
  the category does nothing until the model exists.

**Recommendation.** Reserve the vocabulary value now and defer the model, on straight
YAGNI grounds. Revisit the moment a second narrative work is queued.

---

## Appendix — Reproducing the measurements

The live corpus capture is read-only and can be re-run at any time. It requires the
read-only R2 key in the environment and takes roughly three minutes for all 146 books.

```bash
set -a && . ./.env && set +a
node --input-type=module -e '
  import {createReadOnlyR2} from "./scripts/walgit-publish/r2-read.mjs";
  import {loadLiveContext} from "./scripts/walgit-publish/parity-audit.mjs";
  /* list or capture per book under ctx.livePrefixes */
'
```

`loadLiveContext` resolves the active release pointer to a served prefix per book, so the
capture always reflects what production serves at that moment rather than what any
workspace or packet contains. All derived measurements in this document were computed from
`.infinity-notes/bookops/corpus-audit/live/`, which is Git-ignored and owner-only.

The pointer digest at the time of this investigation was `c180fada2788…`, resolving 146
books across 193 release layers.
