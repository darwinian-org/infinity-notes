#!/usr/bin/env python3
"""Minimal signed S3 access to R2, for bulk reads wrangler is too slow for.

`wrangler r2 object get` costs about 3.2s per object because each call is a
fresh node process. Restoring one book's notes means hundreds of objects and
the full set is 2,501, so the CLI would take hours. R2 speaks the S3 API and
the credentials are already in .env, so this signs requests directly and lets
them run concurrently.

There is no boto3 or aws CLI on this machine, and adding one to the system
python for a read loop is not worth it - SigV4 is a few dozen lines.

Credentials come from the environment: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
R2_SECRET_ACCESS_KEY.
"""
import datetime
import hashlib
import hmac
import os
import urllib.parse
import urllib.request

EMPTY_SHA256 = hashlib.sha256(b"").hexdigest()


def _sign(key: bytes, message: str) -> bytes:
    return hmac.new(key, message.encode("utf-8"), hashlib.sha256).digest()


def signing_key(secret: str, date_stamp: str, region: str, service: str) -> bytes:
    key = _sign(f"AWS4{secret}".encode("utf-8"), date_stamp)
    key = _sign(key, region)
    key = _sign(key, service)
    return _sign(key, "aws4_request")


def signed_request(method, bucket, key, query=None, region="auto"):
    """Build a urllib Request for one R2 object, signed with SigV4."""
    account = os.environ["R2_ACCOUNT_ID"]
    access = os.environ["R2_ACCESS_KEY_ID"]
    secret = os.environ["R2_SECRET_ACCESS_KEY"]
    host = f"{account}.r2.cloudflarestorage.com"
    # Each path segment is encoded separately: "/" between segments must survive.
    canonical_uri = "/" + "/".join(
        urllib.parse.quote(part, safe="") for part in f"{bucket}/{key}".split("/") if part != ""
    )
    canonical_query = urllib.parse.urlencode(sorted((query or {}).items()), quote_via=urllib.parse.quote)
    now = datetime.datetime.now(datetime.timezone.utc)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = now.strftime("%Y%m%d")
    canonical_headers = f"host:{host}\nx-amz-content-sha256:{EMPTY_SHA256}\nx-amz-date:{amz_date}\n"
    signed_headers = "host;x-amz-content-sha256;x-amz-date"
    canonical_request = "\n".join(
        [method, canonical_uri, canonical_query, canonical_headers, signed_headers, EMPTY_SHA256]
    )
    scope = f"{date_stamp}/{region}/s3/aws4_request"
    to_sign = "\n".join(
        [
            "AWS4-HMAC-SHA256",
            amz_date,
            scope,
            hashlib.sha256(canonical_request.encode("utf-8")).hexdigest(),
        ]
    )
    signature = hmac.new(
        signing_key(secret, date_stamp, region, "s3"), to_sign.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    authorization = (
        f"AWS4-HMAC-SHA256 Credential={access}/{scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )
    url = f"https://{host}{canonical_uri}"
    if canonical_query:
        url = f"{url}?{canonical_query}"
    return urllib.request.Request(
        url,
        method=method,
        headers={
            "host": host,
            "x-amz-content-sha256": EMPTY_SHA256,
            "x-amz-date": amz_date,
            "authorization": authorization,
        },
    )


def get_object(bucket: str, key: str, timeout: int = 60) -> bytes:
    with urllib.request.urlopen(signed_request("GET", bucket, key), timeout=timeout) as response:
        return response.read()


if __name__ == "__main__":
    import sys

    sys.stdout.buffer.write(get_object(sys.argv[1], sys.argv[2]))
