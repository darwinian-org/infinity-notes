import assert from "node:assert/strict";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

function writeJson(root, relative, value) {
  const path = join(root, relative);
  mkdirSync(join(path, ".."), {recursive: true});
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function minimumContributorPacket() {
  const root = mkdtempSync(join(tmpdir(), "walgit-packet-"));
  const slug = "book-x";
  writeJson(root, "meta.json", {
    id: slug,
    title: "Book X",
    authors: ["Author X"],
    description: "A synthetic contributor packet.",
  });
  mkdirSync(join(root, "notes", "concepts"), {recursive: true});
  writeFileSync(join(root, "notes", "Welcome.md"), "---\ntitle: Welcome\n---\n\n# Welcome\n\nRead [[Concept X]].\n");
  writeFileSync(join(root, "notes", "About.md"), "---\ntitle: About\n---\n\n# About\n\nSynthetic source.\n");
  writeFileSync(join(root, "notes", "concepts", "Concept X.md"), "---\ntitle: Concept X\ntype: concept\nconcept_id: concept-x\ndecoder_role: supporting\n---\n\n# Concept X\n\nSee [[Welcome]].\n");
  const sourceManifest = {
    schema_version: 2,
    stage: "finalized",
    presentation_id: slug,
    corpus_sha256: "a".repeat(64),
    file_count: 1,
    candidates: [{
      id: "source-v1",
      authorization_scopes: {
        private_processing: {status: "pending"},
        quotation_publication: {status: "pending"},
        source_visual_publication: {status: "pending"},
        derived_diagram_publication: {status: "pending"},
      },
    }],
    files: [{
      source_unit_id: "unit-1",
      order: 1,
      path: "unit-1.md",
      chapter_index: 1,
      classification: "substantive",
      candidate_id: "source-v1",
    }],
  };
  writeJson(root, "book-build/source-manifest.json", sourceManifest);
  writeJson(root, "book-build/source-unit-map.json", {schema_version: 1, units: [{source_unit_id: "unit-1"}]});
  writeJson(root, "book-build/coverage-ledger.json", {schema_version: 1, units: [{source_unit_id: "unit-1"}]});
  writeJson(root, "rights/grants.json", {
    schema_version: 1,
    kind: "rights/grants",
    book_id: slug,
    grants: [{
      grant_id: "grant-private-source-v1",
      source_candidate_id: "source-v1",
      scope: "private_processing",
      status: "pending",
      basis: null,
      granted_at: null,
    }],
  });
  return {root, slug};
}

test("validatePacketTree accepts the minimum contributor packet", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    assert.doesNotThrow(() => validatePacketTree({
      root: packet.root,
      slug: packet.slug,
      mode: "contributor",
    }));
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects unknown top-level files", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeFileSync(join(packet.root, "rogue.txt"), "unclassified\n");
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /unknown top-level.*rogue\.txt/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects private manuscript bytes", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    mkdirSync(join(packet.root, "book-build", "source-private"), {recursive: true});
    writeFileSync(join(packet.root, "book-build", "source-private", "unit-1.md"), "private source\n");
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /forbidden.*source-private/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects unknown packet identity fields", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "meta.json", {
      id: packet.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic contributor packet.",
      shelf: "politics",
    });
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /unknown meta field.*shelf/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("assertNoContributorAuthority rejects an operator handoff", async () => {
  const {assertNoContributorAuthority} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "book-build/handoff.json", {schema_version: 2, kind: "handoff"});
    assert.throws(
      () => assertNoContributorAuthority({root: packet.root}),
      /contributor.*handoff/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("assertNoContributorAuthority rejects approved human review fields", async () => {
  const {assertNoContributorAuthority} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "book-build/book-config.json", {
      meta: {id: packet.slug, title: "Book X", authors: ["Author X"], description: "Synthetic."},
      welcome: {
        semantic_distinctness_review: {
          status: "approved",
          reviewer: "Contributor",
          reviewed_at: "2026-08-31T00:00:00.000Z",
        },
      },
    });
    assert.throws(
      () => assertNoContributorAuthority({root: packet.root}),
      /contributor.*approved.*human review/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree enforces the closed grant mirror fields", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "rights/grants.json", {
      schema_version: 1,
      kind: "rights/grants",
      book_id: packet.slug,
      grants: [{
        grant_id: "grant-private-source-v1",
        source_candidate_id: "source-v1",
        scope: "private_processing",
        status: "pending",
        basis: null,
        granted_at: null,
        reviewer_email: "forbidden@example.com",
      }],
    });
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /unknown grant field.*reviewer_email/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree binds grant candidates to the source manifest", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "rights/grants.json", {
      schema_version: 1,
      kind: "rights/grants",
      book_id: packet.slug,
      grants: [{
        grant_id: "grant-private-unknown",
        source_candidate_id: "unknown-source",
        scope: "private_processing",
        status: "pending",
        basis: null,
        granted_at: null,
      }],
    });
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /grant.*unknown source candidate.*unknown-source/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree requires a private-processing grant for every source candidate", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "rights/grants.json", {
      schema_version: 1,
      kind: "rights/grants",
      book_id: packet.slug,
      grants: [{
        grant_id: "grant-quote-source-v1",
        source_candidate_id: "source-v1",
        scope: "quotation_publication",
        status: "pending",
        basis: null,
        granted_at: null,
      }],
    });
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /source-v1.*private_processing grant/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects contributor assets", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    mkdirSync(join(packet.root, "assets"), {recursive: true});
    writeFileSync(join(packet.root, "assets", "image.png"), Buffer.from("not-a-real-png"));
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /contributor packets are assetless/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree requires both image manifests for operator packets", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "operator"}),
      /operator packet.*image-manifest\.json/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects operator assets outside the image allowlist", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    const imageManifest = {schema_version: 1, files: []};
    writeJson(packet.root, "image-manifest.json", imageManifest);
    writeJson(packet.root, "book-build/image-manifest.json", imageManifest);
    mkdirSync(join(packet.root, "assets"), {recursive: true});
    writeFileSync(join(packet.root, "assets", "payload.exe"), "binary\n");
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "operator"}),
      /unsupported operator asset.*payload\.exe/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects source archives anywhere in the packet", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeFileSync(join(packet.root, "book-build", "source.epub"), "private archive\n");
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /forbidden packet file.*source\.epub/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects portable source path collisions", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "book-build/source-manifest.json", {
      schema_version: 2,
      stage: "finalized",
      presentation_id: packet.slug,
      corpus_sha256: "a".repeat(64),
      file_count: 2,
      candidates: [{
        id: "source-v1",
        authorization_scopes: {
          private_processing: {status: "pending"},
          quotation_publication: {status: "pending"},
          source_visual_publication: {status: "pending"},
          derived_diagram_publication: {status: "pending"},
        },
      }],
      files: [
        {source_unit_id: "unit-1", order: 1, path: "Unit.md", classification: "substantive", candidate_id: "source-v1"},
        {source_unit_id: "unit-2", order: 2, path: "unit.md", classification: "substantive", candidate_id: "source-v1"},
      ],
    });
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /portable source path collision.*Unit\.md.*unit\.md/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects local source paths in packet JSON", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    const path = join(packet.root, "book-build", "source-manifest.json");
    const manifest = JSON.parse(readFileSync(path, "utf8"));
    manifest.source_root = "/Users/owner/Downloads/private-source";
    writeJson(packet.root, "book-build/source-manifest.json", manifest);
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /source-manifest.*source_root.*forbidden/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree rejects unknown book-build artifacts", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    writeJson(packet.root, "book-build/rogue.json", {status: "invented"});
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /unknown book-build artifact.*rogue\.json/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree requires all four candidate authorization scopes", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    const path = join(packet.root, "book-build", "source-manifest.json");
    const manifest = JSON.parse(readFileSync(path, "utf8"));
    delete manifest.candidates[0].authorization_scopes.derived_diagram_publication;
    writeJson(packet.root, "book-build/source-manifest.json", manifest);
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /source-v1.*authorization scopes.*derived_diagram_publication/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("validatePacketTree binds the source manifest presentation to the slug", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");
  const packet = minimumContributorPacket();
  try {
    const path = join(packet.root, "book-build", "source-manifest.json");
    const manifest = JSON.parse(readFileSync(path, "utf8"));
    manifest.presentation_id = "other-book";
    writeJson(packet.root, "book-build/source-manifest.json", manifest);
    assert.throws(
      () => validatePacketTree({root: packet.root, slug: packet.slug, mode: "contributor"}),
      /source-manifest presentation_id.*book-x/i,
    );
  } finally {
    rmSync(packet.root, {recursive: true, force: true});
  }
});

test("assertNoContributorAuthority separates a reviewer's authority from an author's editorial classification", async () => {
  const {assertNoContributorAuthority} = await import("./packet-contract.mjs");

  // The claim ledger's schema requires editorial_form_review.disposition to be one of
  // accepted|merged|rejected|deferred, and stageGapAccepted requires it to match the
  // claim's disposition. It is the author classifying their own claim's shape — it names
  // no reviewer — so a contributor must be able to carry it.
  const classification = minimumContributorPacket();
  try {
    writeJson(classification.root, "book-build/claim-ledger.json", {
      schema_version: 1,
      claims: [{
        claim_id: "claim-1",
        editorial_form_review: {
          candidate_shape: "claim",
          disposition: "accepted",
          rationale: "A single normative proposition, not a topic label.",
        },
      }],
    });
    assert.doesNotThrow(
      () => assertNoContributorAuthority({root: classification.root}),
      "an accepted editorial_form_review disposition names no reviewer and must be allowed",
    );
  } finally {
    rmSync(classification.root, {recursive: true, force: true});
  }

  // A reviewer's approval of that same claim is authority and stays refused.
  const authority = minimumContributorPacket();
  try {
    writeJson(authority.root, "book-build/claim-ledger.json", {
      schema_version: 1,
      claims: [{
        claim_id: "claim-1",
        independent_review_outcome: {
          status: "approved",
          method: "human_editorial_review",
          reviewer: {identity: "Contributor", role: "independent human editorial reviewer"},
          reviewed_at: "2026-08-31T00:00:00.000Z",
          rationale: "Self-approved.",
        },
      }],
    });
    assert.throws(
      () => assertNoContributorAuthority({root: authority.root}),
      /contributor.*approved.*human review/i,
      "an independent review outcome is a reviewer's decision and must be refused",
    );
  } finally {
    rmSync(authority.root, {recursive: true, force: true});
  }

  // A bare approval flag carries no reviewer object but is still a reviewer's decision.
  const bare = minimumContributorPacket();
  try {
    writeJson(bare.root, "book-build/thread-skeleton.json", {
      schema_version: 1,
      threads: [{thread_id: "T00", approval_status: "approved"}],
    });
    assert.throws(
      () => assertNoContributorAuthority({root: bare.root}),
      /contributor.*approved.*human review/i,
      "a bare approval_status must be refused",
    );
  } finally {
    rmSync(bare.root, {recursive: true, force: true});
  }
});

test("validatePacketTree admits the served identity fields and refuses the count the builder owns", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");

  // language and coverImage are source fields the builder reads and production serves; every
  // reconciled packet carries them, so the contract must admit them.
  const served = minimumContributorPacket();
  try {
    const imageManifest = {schema_version: 1, files: []};
    writeJson(served.root, "image-manifest.json", imageManifest);
    writeJson(served.root, "book-build/image-manifest.json", imageManifest);
    mkdirSync(join(served.root, "assets"), {recursive: true});
    writeFileSync(join(served.root, "assets", "cover.jpg"), "jpeg\n");
    writeJson(served.root, "meta.json", {
      id: served.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic operator packet.",
      language: "en",
      coverImage: "assets/cover.jpg",
    });
    assert.doesNotThrow(
      () => validatePacketTree({root: served.root, slug: served.slug, mode: "operator"}),
      "language and coverImage are served identity fields and must be admitted",
    );
  } finally {
    rmSync(served.root, {recursive: true, force: true});
  }

  // noteCount is recomputed by the indexer from the notes it finds. A packet that carries
  // one is asserting a count it does not own.
  const counted = minimumContributorPacket();
  try {
    writeJson(counted.root, "meta.json", {
      id: counted.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic contributor packet.",
      noteCount: 12,
    });
    assert.throws(
      () => validatePacketTree({root: counted.root, slug: counted.slug, mode: "contributor"}),
      /noteCount.*builder/i,
      "a packet must not carry the note count the builder recomputes",
    );
  } finally {
    rmSync(counted.root, {recursive: true, force: true});
  }

  // A declared cover must exist in the packet: a dangling reference renders as a broken image.
  const dangling = minimumContributorPacket();
  try {
    const imageManifest = {schema_version: 1, files: []};
    writeJson(dangling.root, "image-manifest.json", imageManifest);
    writeJson(dangling.root, "book-build/image-manifest.json", imageManifest);
    writeJson(dangling.root, "meta.json", {
      id: dangling.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic operator packet.",
      coverImage: "assets/cover.jpg",
    });
    assert.throws(
      () => validatePacketTree({root: dangling.root, slug: dangling.slug, mode: "operator"}),
      /coverImage.*assets\/cover\.jpg/i,
      "a declared cover whose asset is absent must be refused",
    );
  } finally {
    rmSync(dangling.root, {recursive: true, force: true});
  }

  // An unsafe cover path must never reach a client-side asset resolver.
  const unsafe = minimumContributorPacket();
  try {
    writeJson(unsafe.root, "meta.json", {
      id: unsafe.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic contributor packet.",
      coverImage: "../secrets/cover.jpg",
    });
    assert.throws(
      () => validatePacketTree({root: unsafe.root, slug: unsafe.slug, mode: "contributor"}),
      /coverImage/i,
      "a cover path outside assets/ must be refused",
    );
  } finally {
    rmSync(unsafe.root, {recursive: true, force: true});
  }
});

test("validatePacketTree admits a contributor credit and never lets it impersonate the book's author", async () => {
  const {validatePacketTree} = await import("./packet-contract.mjs");

  const credited = minimumContributorPacket();
  try {
    writeJson(credited.root, "meta.json", {
      id: credited.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic contributor packet.",
      contributors: [{name: "Jane Doe", role: "notes"}],
    });
    assert.doesNotThrow(
      () => validatePacketTree({root: credited.root, slug: credited.slug, mode: "contributor"}),
      "a contributor may declare who wrote the notes",
    );
  } finally {
    rmSync(credited.root, {recursive: true, force: true});
  }

  const impersonating = minimumContributorPacket();
  try {
    writeJson(impersonating.root, "meta.json", {
      id: impersonating.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic contributor packet.",
      contributors: [{name: "Author X", role: "notes"}],
    });
    assert.throws(
      () => validatePacketTree({root: impersonating.root, slug: impersonating.slug, mode: "contributor"}),
      /contributor.*author/i,
      "a contributor credit must never carry a book author's name",
    );
  } finally {
    rmSync(impersonating.root, {recursive: true, force: true});
  }

  const malformed = minimumContributorPacket();
  try {
    writeJson(malformed.root, "meta.json", {
      id: malformed.slug,
      title: "Book X",
      authors: ["Author X"],
      description: "A synthetic contributor packet.",
      contributors: ["Jane Doe"],
    });
    assert.throws(
      () => validatePacketTree({root: malformed.root, slug: malformed.slug, mode: "contributor"}),
      /contributors/i,
      "each contributor must be a named object with a role",
    );
  } finally {
    rmSync(malformed.root, {recursive: true, force: true});
  }
});
