<!-- ABOUTME: Owner-only runbook for provisioning, rotating, and revoking an edge-only Walgit contributor token. -->
<!-- ABOUTME: Separates contributor credentials from the trusted non-admin edge-to-Walgit hop. -->

# Walgit contributor token operations

This is an owner-only procedure. A contributor receives one public edge URL
and one bearer token out of band. They never receive Railway, R2, Wrangler,
Pages, Worker release, owner, or edge-hop credentials.

## Safety model

The contributor bearer is edge-only. The two authorization boundaries use
different credentials and have different jobs:

1. The bounded application edge maps an active or next contributor bearer to one exact
   principal and slug in the edge ACL. It permits only smart-HTTP discovery,
   upload-pack, and receive-pack for that exact `.git` path.
2. The edge replaces contributor authorization before proxying. It authenticates
   to Walgit with the private `edge-hop` service credential and sets
   `X-Walgit-Principal` from the edge's resolved mapping.
3. Walgit contains `edge-hop` with `write = true` and `admin = false`, and
   `trusted_forwarders = ["edge-hop"]`. Walgit does not contain contributor
   bearer values or contributor token records.

Therefore the contributor token returns 401 when sent directly to Walgit,
including when the caller supplies a spoofed `X-Walgit-Principal`. The public
edge is the only contributor ingress. Repository policy limits the resulting
principal to fast-forward creation and update of `refs/heads/main`; policy is
defense in depth, not the repository boundary.

For receive-pack, the edge fully spools the complete request body into a
mode-0600 bounded temporary file before resolving or connecting to Walgit. It
then forwards the measured body with `Content-Length` and
`X-Walgit-Capabilities: request-buffered`. Aborted, oversized, incomplete, or
locally failed bodies never reach Walgit, and the spool is removed after
success or failure.

Never place a token in argv or logs. Never print a raw Railway variable list,
a rendered application-edge configuration, or a credential file.

## Preconditions and approval dossier

Record all of the following before minting:

- owner-approved contributor identity and bare principal name;
- one canonical presentation slug, identical to `meta.id`;
- the person's consent to receive and use the credential;
- an approved out-of-band delivery channel;
- the exact reviewed local-only Walgit/edge commit;
- current Walgit and edge deployment IDs/domains and the rollback owner;
- proof that Walgit has only `me` and `edge-hop` static principals, with only
  `edge-hop` in `trusted_forwarders`;
- a successful hostile-path matrix for the deployed edge;
- proof from the containment change window that the edge-only contributor
  credential returned 401 at the direct Walgit URL before that URL was removed.

Principal and slug use lowercase letters, digits, and hyphens only. The edge
must reject reserved principals `me` and `edge-hop`. One token belongs to one
human or one named agent and one book; never reuse it across identities or
books.

For a normal post-containment onboarding, stop if Walgit's direct public domain
is reachable. Direct-domain creation or deletion is a separate access mutation
and requires exact action-time approval.

## 1. Generate and hold the contributor secret safely

Generate a 32-byte cryptographically secure random value as 64 lowercase
hexadecimal characters. Keep it in a mode-0600 file inside a mode-0700 operator
temporary directory. Do not print it, interpolate it into a command argument,
paste it into a commit, or store it in an issue, Slack message, packet, BookOps
event, or shell history.

```bash
umask 077
TOKEN_DIR="$(mktemp -d "${TMPDIR:-/tmp}/walgit-token.XXXXXX")"
TOKEN_FILE="$TOKEN_DIR/token"
openssl rand -hex 32 > "$TOKEN_FILE"
chmod 600 "$TOKEN_FILE"
test "$(wc -c < "$TOKEN_FILE" | tr -d ' ')" = 65
```

The final byte is the newline written by `openssl`; Railway's stdin command
consumes the value without putting it in argv. Keep the directory until edge
deployment, smoke verification, and delivery are complete. Then use the team's
approved secure-cleanup procedure for that exact temporary directory.

## 2. Verify the service hop before contributor onboarding

This is a containment-bootstrap operation, not a per-contributor operation.
The reviewed Walgit configuration must contain exactly these token roles:

```toml
tokens = [
  { principal = "me", token = "", token_env = "WALGIT_TOKEN_ME", write = true, admin = true },
  { principal = "edge-hop", token = "", token_env = "WALGIT_TOKEN_EDGE_HOP", write = true, admin = false },
]
trusted_forwarders = ["edge-hop"]
```

The same service-hop secret is stored under `WALGIT_TOKEN_EDGE_HOP` on Walgit
and `WALGIT_EDGE_HOP_TOKEN` on the edge. It is never delivered to a contributor.
Set both secret values through stdin with deploys suppressed; never place the
value in a `KEY=value` command argument.

```bash
railway variable set WALGIT_TOKEN_EDGE_HOP --stdin \
  --service walgit --environment production --skip-deploys < "$HOP_TOKEN_FILE"
railway variable set WALGIT_EDGE_HOP_TOKEN --stdin \
  --service walgit-edge --environment production --skip-deploys < "$HOP_TOKEN_FILE"
```

Do not display `railway variables --json` or `--kv`; those outputs contain raw
values. Once containment is live, onboarding and contributor rotation do not
change this hop and do not redeploy Walgit.

## 3. Bind the exact edge ACL

Set the approved principal and slug, and stream the contributor credential only
to the edge's active slot:

```bash
railway variable set WALGIT_EDGE_CONTRIBUTOR_PRINCIPAL=<principal> \
  --service walgit-edge --environment production --skip-deploys
railway variable set WALGIT_EDGE_CONTRIBUTOR_SLUG=<slug> \
  --service walgit-edge --environment production --skip-deploys
railway variable set WALGIT_EDGE_CONTRIBUTOR_ACTIVE_TOKEN --stdin \
  --service walgit-edge --environment production --skip-deploys < "$TOKEN_FILE"
```

`WALGIT_EDGE_CONTRIBUTOR_NEXT_TOKEN` is the additive rotation slot. Leave it
unset for an initial onboarding; the edge generates an unguessable unused
runtime value. Never copy either contributor slot into Walgit.

The committed application-edge source contains variable names only. Startup
validates all required values, rejects reserved principals and credential
collisions, requires a bounded spool configuration, and starts the listener
only after validation succeeds.

## 4. Deploy in the safe order

Initial containment bootstrap uses this additive sequence while the direct
domain still exists:

1. Record the active Walgit and edge deployment IDs and exact rollback path.
2. Deploy Walgit with `edge-hop` and `trusted_forwarders` while retaining owner
   access and the direct domain.
3. Prove the contributor credential returns 401 directly, even with a spoofed
   forwarded-principal header.
4. Deploy the edge and verify `/edge-healthz`, owner access, contributor
   own-path access, and every hostile-path denial.
5. Request exact action-time approval before removing the direct domain.

A normal post-containment contributor onboarding changes and deploys only the
edge. Do not redeploy Walgit for a contributor bearer. Record the exact local
commit and Railway deployment ID, and never deploy from a dirty checkout.

## 5. Run the hostile-path smoke matrix

Use mode-0600 credential files for every own-path smoke. Never put a token in a
command-line header or `http.extraHeader`. Run
`deploy/railway-edge/live-smoke.sh` with the approved environment wiring. During
containment bootstrap, provide `WALGIT_DIRECT_URL` so the smoke also proves the
direct 401 before domain removal.

Required results:

- no credential and an unknown credential return edge 401;
- `me` retains owner access;
- contributor clone and append-only push succeed only for
  `books/<slug>.git`;
- Walgit observes the approved contributor principal, never the external
  contributor bearer;
- another slug's upload-pack and receive-pack return edge 403;
- policy, settings, API mutation, repository deletion, unknown path, unknown
  method, encoded-path alias, and extra-query probes return edge 403;
- client-supplied `X-Walgit-Principal`, `X-Walgit-Capabilities`, and
  `X-Walgit-Authorization` do not cross the edge as trusted input;
- receive-pack reaches Walgit only after the complete request body is present,
  with exact measured bytes and the edge-authored `request-buffered`
  capability;
- both active and next slots work only during an approved rotation window;
- the same contributor credential returns 401 at the direct Walgit host while
  that pre-removal proof endpoint exists;
- logs, deployment output, process arguments, committed files, and retained
  evidence contain no token bytes.

Any unexpected status is a hard stop. Do not broaden a path expression to make
a client pass.

## 6. Install the main-branch policy as `me`

Write and review an exact policy file. Bare principal names belong in bypass
lists—do not use display names or unlinked `@name` strings.

```json
{
  "version": 1,
  "groups": [],
  "rules": [
    {
      "name": "main-no-force-delete",
      "match": {"refs": ["refs/heads/main"]},
      "effect": {"protect": {"restricts": ["force-push", "delete"], "bypass": ["me"]}}
    },
    {
      "name": "main-members",
      "match": {"refs": ["refs/heads/main"]},
      "effect": {"protect": {"restricts": ["create", "update"], "bypass": ["me", "<principal>"]}}
    },
    {
      "name": "reserve-other-refs",
      "match": {"refs": ["refs/**", "^refs/heads/main"]},
      "effect": {"protect": {"restricts": ["create", "update", "delete", "force-push"], "bypass": ["me"]}}
    }
  ]
}
```

Using a mode-0600 owner credential configuration, act as `me`: POST the exact
JSON to policy `validate`, POST it to policy `dry-run`, then PUT
`/books/<slug>/api/policy`. GET the policy and byte/semantic-compare it with the
reviewed document. The contributor never receives policy authority and their
policy/status probes must remain 403 at the edge.

## 7. Deliver the minimum packet

Deliver only these two values through the approved out-of-band channel:

- the contributor bearer token;
- `https://<public-edge-host>/books/<slug>.git`.

Provide the contributor onboarding document. Do not send configuration
screenshots, environment dumps, `me`, `edge-hop`, internal Railway hostnames,
or platform credentials. Ask the recipient to confirm receipt through the
approved channel without echoing the token.

## Rotation

Rotation does not redeploy Walgit. It is additive at the edge until the new
credential is proven:

1. Generate a new 32-byte token in a second mode-0600 file.
2. Stream it to `WALGIT_EDGE_CONTRIBUTOR_NEXT_TOKEN` and deploy the edge.
3. Prove active and next both pass the own-path matrix and remain identically
   scoped.
4. Stream the new value to `WALGIT_EDGE_CONTRIBUTOR_ACTIVE_TOKEN` and replace
   the next slot with a fresh, undelivered random value.
5. Deploy the edge once more; prove the old token returns 401 and the new token
   remains scoped.
6. Deliver the new token out of band and retain only non-secret evidence.

Never reuse the old value, rotate only the hop, or leave the retired value in
either edge slot.

## Revocation

Revocation replaces both contributor slots at the edge with distinct,
undelivered random values while Walgit remains unchanged. Because this
deliberately removes access, obtain explicit approval for the exact principal,
slug, and deployment before acting. Deploy the edge, prove the old credential
returns 401, prove owner access remains healthy, and rerun the hostile-path
matrix. Do not delete the repository, release, asset, or any R2 object.

## Rollback

Record the pre-change deployment ID before mutation. If an edge deployment
fails, restore its exact prior deployment. During initial containment only, a
Walgit deployment failure restores the prior Walgit deployment and stops before
the edge change. A rollback never recreates a direct public Walgit domain
without a separate explicit security decision. Reconfirm intended owner and
contributor access plus token redaction after rollback.

## Evidence to retain

Retain only non-secret evidence: principal, slug, local commit, deployment IDs,
policy digest, status matrix, direct-401 observation when applicable, time,
reviewer, delivery confirmation, and rotation or revocation disposition. Never
retain the token, raw environment listings, credential files, private source
paths, or rendered application-edge configuration.
