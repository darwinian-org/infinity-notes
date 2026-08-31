<!-- ABOUTME: Owner-only runbook for provisioning, rotating, and revoking a repository-scoped walgit contributor token. -->
<!-- ABOUTME: Keeps the walgit and nginx-edge authorization layers synchronized without exposing secret bytes. -->

# Walgit contributor token operations

This is an owner-only procedure. A contributor receives one public edge URL and one bearer token out of band; they never receive Railway, R2, Wrangler, Pages, Worker release, or `me` credentials.

## Safety model

Authorization has two independent layers:

1. Walgit authenticates the token as one exact principal with `write = true` and `admin = false`.
2. The nginx edge binds that exact principal to one exact book slug in its edge ACL and permits only smart-HTTP discovery plus upload-pack/receive-pack for that `.git` path.

Both layers must accept the same token. Walgit remains private-network-only and independently rejects a token missing from its own configuration. The edge is the only public ingress. A repository policy then limits the contributor to fast-forward creation/update of `refs/heads/main`; it is defense in depth, not the repository boundary.

Never place the token in argv or logs.

Stop if the edge containment matrix is not already live-verified, if Walgit's direct public domain is still reachable, or if any requested identity is ambiguous.

## Preconditions and approval dossier

Record all of the following before minting:

- owner-approved contributor identity and bare principal name;
- one canonical presentation slug, identical to `meta.id`;
- the person's consent to receive and use the credential;
- an approved out-of-band delivery channel;
- the exact reviewed local-only Walgit/edge commit;
- current Walgit and edge deployment IDs/domains and the rollback owner;
- a successful hostile-path matrix for the currently deployed edge.

Principal and slug use lowercase letters, digits, and hyphens only. One token belongs to one human or one named agent; never reuse a token across people, agents, or books.

## 1. Generate and hold the secret safely

Generate a 32-byte cryptographically secure random value as 64 lowercase hexadecimal characters. Keep it in a mode-0600 file inside a mode-0700 operator temporary directory. Do not print it, interpolate it into a command argument, paste it into a commit, or store it in an issue, Slack message, packet, BookOps event, or shell history.

```bash
umask 077
TOKEN_DIR="$(mktemp -d "${TMPDIR:-/tmp}/walgit-token.XXXXXX")"
TOKEN_FILE="$TOKEN_DIR/token"
openssl rand -hex 32 > "$TOKEN_FILE"
chmod 600 "$TOKEN_FILE"
test "$(wc -c < "$TOKEN_FILE" | tr -d ' ')" = 65
```

The final byte is the newline written by `openssl`; Railway's stdin command consumes the value without putting it in argv. Keep the directory until both layers and delivery are verified, then use the team's approved secure cleanup procedure for that exact temporary directory.

## 2. Add the non-admin Walgit principal

In the local-only overlay's `walgit.railway.toml`, add one static-token record whose `token_env` name is unique to the principal:

```toml
{ principal = "<principal>", token = "", token_env = "WALGIT_TOKEN_<PRINCIPAL>", write = true, admin = false }
```

Review the diff for `admin = false`, an empty literal `token`, and the absence of secret bytes. Run Walgit's config/auth tests and the edge container suite. Commit locally; never push the deployment overlay upstream or to a fork.

Set the Railway secret through stdin with deploys suppressed while the two-layer change is assembled:

```bash
railway variable set WALGIT_TOKEN_<PRINCIPAL> --stdin \
  --service walgit --environment production --skip-deploys < "$TOKEN_FILE"
```

Never use `railway variable set KEY=value` for a secret: that puts the secret in process arguments. Do not display `railway variables --json` or `--kv`; those outputs contain raw values.

## 3. Bind the exact edge ACL

Configure the edge service with the bare principal and canonical slug, and stream the same token through stdin:

```bash
railway variable set WALGIT_EDGE_CONTRIBUTOR_PRINCIPAL=<principal> \
  --service walgit-edge --environment production --skip-deploys
railway variable set WALGIT_EDGE_CONTRIBUTOR_SLUG=<slug> \
  --service walgit-edge --environment production --skip-deploys
railway variable set WALGIT_EDGE_CONTRIBUTOR_TOKEN --stdin \
  --service walgit-edge --environment production --skip-deploys < "$TOKEN_FILE"
```

The committed nginx template contains placeholders only. Startup validates every variable, writes the rendered configuration mode 0600, runs `nginx -t`, and starts only after validation succeeds.

## 4. Deploy in the safe order

This order assumes containment has already removed Walgit's direct public domain. Deploy Walgit first, prove readiness and owner access, then deploy the edge second. That prevents the edge from forwarding a credential Walgit does not yet recognize. During rotation, keep the old credential valid through both deployments so existing clients do not lose access mid-change.

For each deploy, record the exact local commit and Railway deployment ID. Do not deploy from a dirty checkout. After Walgit is healthy, deploy the same reviewed edge commit and verify `/edge-healthz` before testing authenticated paths.

If the direct Walgit domain is reachable, stop: adding a `write = true` token would temporarily create host-wide write access and violates the containment precondition.

## 5. Run the hostile-path smoke matrix

Use mode-0600 credential files for every own-path smoke. Never place the token in a command-line header or `http.extraHeader`. Run `deploy/railway-edge/live-smoke.sh` with the approved environment wiring. The own-path smoke must prove clone/upload-pack and an append-only fast-forward push/receive-pack.

Required results:

- no credential and an unknown credential return 401;
- `me` retains owner access;
- contributor clone and append-only push succeed only for `books/<slug>.git`;
- another slug's upload-pack and receive-pack return edge 403;
- own-repo policy, settings, API mutation, repository deletion, unknown path, unknown method, encoded-path alias, and extra-query probes return edge 403;
- spoofed `X-Walgit-Principal`, `X-Walgit-Capabilities`, and `X-Walgit-Authorization` headers do not reach Walgit;
- a token accepted by the edge but absent from Walgit returns upstream 401;
- logs, deployment output, process arguments, and committed files contain no token bytes.

Any unexpected status is a hard stop. Do not broaden a path expression to make a client pass.

## 6. Install the main-branch policy as `me`

Write and review an exact policy file. Bare principal names belong in bypass lists—do not use display names or unlinked `@name` strings.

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

Using a mode-0600 owner credential configuration, act as `me`: POST the exact JSON to policy `validate`, POST it to policy `dry-run`, then PUT `/books/<slug>/api/policy`. GET the policy and byte/semantic-compare it with the reviewed document. The contributor never receives policy authority and their policy/status probes must remain 403 at the edge.

## 7. Deliver the minimum packet

Deliver only these two values through the approved out-of-band channel:

- the bearer token;
- `https://<public-edge-host>/books/<slug>.git`.

Provide the contributor onboarding document. Do not send configuration screenshots, environment dumps, `me`, internal Railway hostnames, or platform credentials. Ask the recipient to confirm receipt through the approved channel without echoing the token.

## Rotation

Rotation is additive until verification completes:

1. Generate a new 32-byte token and add a new Walgit `token_env` record for the same principal.
2. Deploy Walgit first and prove the new token is recognized privately.
3. Replace the edge token and deploy the edge second.
4. Run the full own-path and hostile-path smoke matrix with the new token.
5. Remove the old Walgit token record/secret only after the new path passes and explicit revocation approval is recorded.
6. Prove the old token returns 401 and the new token remains scoped.

Never reuse the old value or rotate only one layer.

## Revocation

Revocation deliberately removes access and therefore requires an explicit, exact approval at action time. Remove the edge mapping first so public requests fail closed, deploy and prove 401, then remove the Walgit token record/secret and redeploy Walgit. Re-run owner access and hostile-path checks. Do not delete the repository or its R2 objects as part of credential revocation.

## Rollback

Record both pre-change deployment IDs before mutation. If Walgit deployment fails, restore its prior deployment and do not deploy the edge change. If the edge fails, restore its prior deployment while leaving Walgit private. A rollback never restores a direct public Walgit domain without a separate explicit security decision. Reconfirm owner access, contributor denial/allowance as intended, and token redaction after rollback.

## Evidence to retain

Retain only non-secret evidence: principal, slug, local commit, deployment IDs, policy digest, status matrix, time, reviewer, delivery confirmation, and rotation/revocation disposition. Never retain the token itself, a raw environment listing, or a rendered nginx configuration.
