#!/usr/bin/env python3
"""Deploy RiftGraph's license-safe static Next.js export (frontend/out) to AWS S3 + CloudFront (HTTPS).

Usage:
    cd frontend && NEXT_PUBLIC_DEMO_MODE=static pnpm build
    cd .. && uv run --with boto3 python scripts/deploy_aws.py
"""

from __future__ import annotations

import json
import mimetypes
import sys
import time
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = PROJECT_ROOT / "frontend" / "out"
REGION = "us-east-1"
DIST_COMMENT = "RiftGraph Cloud9 x JetBrains Hackathon 2026 Static Demo"


def ensure_bucket(s3, bucket_name: str) -> None:
    try:
        s3.head_bucket(Bucket=bucket_name)
        print(f"Using existing S3 bucket: s3://{bucket_name}")
    except ClientError:
        print(f"Creating private S3 bucket: s3://{bucket_name} ({REGION})")
        s3.create_bucket(Bucket=bucket_name)
        s3.put_public_access_block(
            Bucket=bucket_name,
            PublicAccessBlockConfiguration={
                "BlockPublicAcls": True,
                "IgnorePublicAcls": True,
                "BlockPublicPolicy": True,
                "RestrictPublicBuckets": True,
            },
        )


def upload_static_export(s3, bucket_name: str, out_dir: Path) -> int:
    if not out_dir.exists() or not (out_dir / "index.html").exists():
        raise FileNotFoundError(
            f"Missing static export at {out_dir}. Run `cd frontend && NEXT_PUBLIC_DEMO_MODE=static pnpm build` first."
        )

    uploaded = 0
    for file_path in sorted(out_dir.rglob("*")):
        if not file_path.is_file():
            continue
        rel = file_path.relative_to(out_dir).as_posix()
        # Safety check: never upload raw GRID feeds or secrets
        if any(rel.endswith(ext) for ext in (".zst", ".jsonl", ".sqlite", ".db", ".env")):
            raise RuntimeError(f"Refusing to upload forbidden file: {rel}")

        content_type, _ = mimetypes.guess_type(str(file_path))
        if file_path.suffix == ".json":
            content_type = "application/json; charset=utf-8"
        elif file_path.suffix == ".js":
            content_type = "application/javascript; charset=utf-8"
        elif file_path.suffix == ".css":
            content_type = "text/css; charset=utf-8"
        elif file_path.suffix == ".html":
            content_type = "text/html; charset=utf-8"
        elif file_path.suffix == ".svg":
            content_type = "image/svg+xml"
        elif file_path.suffix == ".woff2":
            content_type = "font/woff2"
        elif not content_type:
            content_type = "application/octet-stream"

        if rel.startswith("_next/static/"):
            cache_control = "public, max-age=31536000, immutable"
        elif rel.endswith(".html"):
            cache_control = "public, max-age=0, must-revalidate"
        else:
            cache_control = "public, max-age=300"

        s3.upload_file(
            str(file_path),
            bucket_name,
            rel,
            ExtraArgs={"ContentType": content_type, "CacheControl": cache_control},
        )
        uploaded += 1
    print(f"Uploaded {uploaded} static files to s3://{bucket_name}")
    return uploaded


def ensure_oac(cf, oac_name: str) -> str:
    resp = cf.list_origin_access_controls()
    for item in resp.get("OriginAccessControlList", {}).get("Items", []):
        if item["Name"] == oac_name:
            return item["Id"]
    created = cf.create_origin_access_control(
        OriginAccessControlConfig={
            "Name": oac_name,
            "Description": "OAC for RiftGraph static S3 origin",
            "SigningProtocol": "sigv4",
            "SigningBehavior": "always",
            "OriginAccessControlOriginType": "s3",
        }
    )
    return created["OriginAccessControl"]["Id"]


def ensure_cloudfront(cf, s3, account_id: str, bucket_name: str) -> tuple[str, str, str]:
    origin_domain = f"{bucket_name}.s3.{REGION}.amazonaws.com"
    origin_id = f"S3-{bucket_name}"
    oac_id = ensure_oac(cf, f"{bucket_name}-oac")

    existing_dist = None
    paginator = cf.get_paginator("list_distributions")
    for page in paginator.paginate():
        for item in page.get("DistributionList", {}).get("Items", []):
            if item.get("Comment") == DIST_COMMENT:
                existing_dist = item
                break
        if existing_dist:
            break

    if existing_dist:
        dist_id = existing_dist["Id"]
        domain = existing_dist["DomainName"]
        status = existing_dist["Status"]
        print(f"Found existing CloudFront distribution: {dist_id} (https://{domain}, status={status})")
        cf.create_invalidation(
            DistributionId=dist_id,
            InvalidationBatch={
                "Paths": {"Quantity": 1, "Items": ["/*"]},
                "CallerReference": f"riftgraph-{int(time.time())}",
            },
        )
        print("Created CloudFront cache invalidation for /*")
    else:
        print("Creating CloudFront HTTPS distribution with OAC + Brotli/Gzip compression...")
        # Managed CachingOptimized cache policy ID
        caching_optimized_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
        created = cf.create_distribution(
            DistributionConfig={
                "CallerReference": f"riftgraph-{int(time.time())}",
                "Comment": DIST_COMMENT,
                "Enabled": True,
                "IsIPV6Enabled": True,
                "HttpVersion": "http2and3",
                "PriceClass": "PriceClass_100",
                "DefaultRootObject": "index.html",
                "Origins": {
                    "Quantity": 1,
                    "Items": [
                        {
                            "Id": origin_id,
                            "DomainName": origin_domain,
                            "OriginAccessControlId": oac_id,
                            "S3OriginConfig": {"OriginAccessIdentity": ""},
                        }
                    ],
                },
                "DefaultCacheBehavior": {
                    "TargetOriginId": origin_id,
                    "ViewerProtocolPolicy": "redirect-to-https",
                    "AllowedMethods": {
                        "Quantity": 2,
                        "Items": ["GET", "HEAD"],
                        "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]},
                    },
                    "Compress": True,
                    "CachePolicyId": caching_optimized_id,
                },
                "CustomErrorResponses": {
                    "Quantity": 2,
                    "Items": [
                        {
                            "ErrorCode": 403,
                            "ResponsePagePath": "/index.html",
                            "ResponseCode": "200",
                            "ErrorCachingMinTTL": 60,
                        },
                        {
                            "ErrorCode": 404,
                            "ResponsePagePath": "/index.html",
                            "ResponseCode": "200",
                            "ErrorCachingMinTTL": 60,
                        },
                    ],
                },
            }
        )
        dist = created["Distribution"]
        dist_id = dist["Id"]
        domain = dist["DomainName"]
        status = dist["Status"]
        print(f"Created CloudFront distribution: {dist_id} (https://{domain}, status={status})")

    dist_arn = f"arn:aws:cloudfront::{account_id}:distribution/{dist_id}"
    policy = {
        "Version": "2012-10-17",
        "Statement": [
            {
                "Sid": "AllowCloudFrontServicePrincipalReadOnly",
                "Effect": "Allow",
                "Principal": {"Service": "cloudfront.amazonaws.com"},
                "Action": "s3:GetObject",
                "Resource": f"arn:aws:s3:::{bucket_name}/*",
                "Condition": {"StringEquals": {"AWS:SourceArn": dist_arn}},
            }
        ],
    }
    s3.put_bucket_policy(Bucket=bucket_name, Policy=json.dumps(policy))
    return dist_id, domain, status


def main() -> None:
    sts = boto3.client("sts", region_name=REGION)
    account_id = sts.get_caller_identity()["Account"]
    bucket_name = f"riftgraph-demo-{account_id}"

    s3 = boto3.client("s3", region_name=REGION)
    cf = boto3.client("cloudfront", region_name=REGION)

    ensure_bucket(s3, bucket_name)
    upload_static_export(s3, bucket_name, OUT_DIR)
    dist_id, domain, status = ensure_cloudfront(cf, s3, account_id, bucket_name)

    result = {
        "bucket": bucket_name,
        "distribution_id": dist_id,
        "url": f"https://{domain}",
        "status": status,
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
