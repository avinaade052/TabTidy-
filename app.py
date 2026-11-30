"""TabTidy Flask application.

Serves the single-page TabTidy UI and provides stateless validation and URL
normalization endpoints. User data (links, collections, and saved sessions) is
persisted in browser LocalStorage, not on the server.
"""

from __future__ import annotations

import ipaddress
import os
import re
from typing import Any
from urllib.parse import urlsplit, urlunsplit

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

MAX_TITLE_LENGTH = 200
MAX_URL_LENGTH = 2048
MAX_COLLECTION_NAME_LENGTH = 60

_DOMAIN_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_CONTAINS_WHITESPACE_OR_CTRL_RE = re.compile(r"[\s\x00-\x1f\x7f]")


def _is_valid_hostname(hostname: str) -> bool:
    """Validate an ASCII/IDN hostname, localhost, or IPv4/IPv6 literal."""
    if not hostname or len(hostname) > 253:
        return False

    if hostname == "localhost":
        return True

    # IPv4 or IPv6 address (urlsplit strips square brackets from IPv6 hostnames)
    try:
        ipaddress.ip_address(hostname)
        return True
    except ValueError:
        pass

    # Convert internationalized domain names to ASCII Punycode before label checks
    try:
        ascii_host = hostname.encode("idna").decode("ascii").lower()
    except UnicodeError:
        return False

    if ascii_host.endswith("."):
        ascii_host = ascii_host[:-1]

    labels = ascii_host.split(".")
    if len(labels) < 2:
        return False

    if any(not _DOMAIN_LABEL_RE.match(label) for label in labels):
        return False

    tld = labels[-1]
    if len(tld) < 2 or tld.isdigit():
        return False

    return True


def _format_netloc(hostname: str, port: int | None, scheme: str) -> str:
    """Build a normalized netloc, omitting default HTTP/HTTPS ports."""
    is_ipv6 = ":" in hostname
    host_part = f"[{hostname}]" if is_ipv6 else hostname

    if port is None:
        return host_part
    if (scheme == "http" and port == 80) or (scheme == "https" and port == 443):
        return host_part
    return f"{host_part}:{port}"


def validate_and_normalize_link(title: Any, url: Any) -> tuple[dict[str, str] | None, dict[str, str]]:
    """Validate title and URL and return (normalized_data, field_errors)."""
    errors: dict[str, str] = {}

    clean_title = title.strip() if isinstance(title, str) else ""
    clean_url = url.strip() if isinstance(url, str) else ""

    if not clean_title:
        errors["title"] = "Title is required."
    elif len(clean_title) > MAX_TITLE_LENGTH:
        errors["title"] = f"Title must be {MAX_TITLE_LENGTH} characters or fewer."

    normalized_url = ""
    normalized_host = ""

    if not clean_url:
        errors["url"] = "URL is required."
    elif len(clean_url) > MAX_URL_LENGTH:
        errors["url"] = f"URL must be {MAX_URL_LENGTH} characters or fewer."
    elif _CONTAINS_WHITESPACE_OR_CTRL_RE.search(clean_url):
        errors["url"] = "URL cannot contain spaces or control characters."
    else:
        try:
            parsed = urlsplit(clean_url)
        except ValueError:
            parsed = None

        if parsed is None:
            errors["url"] = "Enter a valid http or https URL."
        else:
            scheme = parsed.scheme.lower()
            if not scheme:
                errors["url"] = (
                    "URL must include http:// or https:// "
                    "(for example, https://example.com)."
                )
            elif scheme not in {"http", "https"}:
                errors["url"] = "Only http and https URLs are supported."
            elif parsed.username is not None or parsed.password is not None:
                errors["url"] = "URLs with embedded credentials are not supported."
            else:
                try:
                    port = parsed.port
                except ValueError:
                    errors["url"] = "URL contains an invalid port number."
                else:
                    hostname = (parsed.hostname or "").lower()
                    if not _is_valid_hostname(hostname):
                        errors["url"] = "Enter a valid website domain or IP address."
                    else:
                        netloc = _format_netloc(hostname, port, scheme)
                        normalized_url = urlunsplit(
                            (scheme, netloc, parsed.path, parsed.query, parsed.fragment)
                        )
                        normalized_host = hostname

    if errors:
        return None, errors

    return {
        "title": clean_title,
        "url": normalized_url,
        "host": normalized_host,
    }, {}


def validate_collection_name(name: Any) -> tuple[str | None, dict[str, str]]:
    """Validate and normalize a collection name."""
    clean_name = " ".join(name.split()) if isinstance(name, str) else ""
    if not clean_name:
        return None, {"name": "Collection name is required."}
    if len(clean_name) > MAX_COLLECTION_NAME_LENGTH:
        return None, {
            "name": f"Collection name must be {MAX_COLLECTION_NAME_LENGTH} characters or fewer."
        }
    return clean_name, {}


@app.get("/")
def index() -> str:
    """Serve the TabTidy single-page web app."""
    return render_template("index.html")


@app.get("/health")
def health():
    """Health check endpoint for local checks and Render deployment."""
    return jsonify({"status": "ok"}), 200


@app.post("/api/validate-link")
def api_validate_link():
    """Validate and normalize a link payload without storing it server-side."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return (
            jsonify(
                {
                    "valid": False,
                    "message": "Invalid JSON request body.",
                    "errors": {},
                }
            ),
            400,
        )

    normalized, errors = validate_and_normalize_link(
        payload.get("title"), payload.get("url")
    )
    if errors or normalized is None:
        return (
            jsonify(
                {
                    "valid": False,
                    "message": "Please fix the validation errors below.",
                    "errors": errors,
                }
            ),
            400,
        )

    return (
        jsonify(
            {
                "valid": True,
                "message": "Link validated and normalized.",
                "normalized": normalized,
            }
        ),
        200,
    )


@app.post("/api/validate-collection")
def api_validate_collection():
    """Validate and normalize a collection name without storing it server-side."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return (
            jsonify(
                {
                    "valid": False,
                    "message": "Invalid JSON request body.",
                    "errors": {},
                }
            ),
            400,
        )

    clean_name, errors = validate_collection_name(payload.get("name"))
    if errors or clean_name is None:
        return (
            jsonify(
                {
                    "valid": False,
                    "message": errors.get("name", "Invalid collection name."),
                    "errors": errors,
                }
            ),
            400,
        )

    return (
        jsonify(
            {
                "valid": True,
                "message": "Collection name validated.",
                "normalized": {"name": clean_name},
            }
        ),
        200,
    )


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
