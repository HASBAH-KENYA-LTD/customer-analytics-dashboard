"""
geo_assets.py — serve map shapes once, by URL, instead of inside every figure.

Plotly copies a choropleth's GeoJSON into every trace, and a map coloured by a
category gets one trace per category. A filter click on /shptest re-sent the
same 4.6 MB of shapes for each of its 22 distributors: about 89 MB per update.
Plotly also accepts the GeoJSON as a URL, which the browser downloads once and
reuses for every trace and every update.

publish() keeps a GeoJSON in memory under a name, url() gives the address to
pass as `geojson=`, and register() adds the route that serves it. The address
carries a hash of the content, so browsers may cache it for good, and changed
shapes get a new address.
"""
import hashlib
import json
import os

import dash
from flask import Response

_ROUTE = "/geo/"
_bodies: dict = {}   # file name -> JSON bytes
_files: dict = {}    # shape set name -> current file name


def publish(name, geojson):
    """Store a GeoJSON dict under `name`. Returns its size in bytes."""
    body = json.dumps(geojson, separators=(",", ":")).encode()
    fname = f"{name}.{hashlib.sha1(body).hexdigest()[:12]}.json"
    _bodies[fname] = body
    _files[name] = fname
    return len(body)


def url(name):
    """The address of a published shape set, for a trace's `geojson=`."""
    path = _ROUTE + _files[name]
    try:
        return dash.get_relative_path(path)
    except Exception:
        # Some figures are built at import time, before the Dash app exists.
        # Neither app sets a prefix in code, so use the env vars Dash reads.
        prefix = (os.environ.get("DASH_REQUESTS_PATHNAME_PREFIX")
                  or os.environ.get("DASH_URL_BASE_PATHNAME") or "/")
        return prefix.rstrip("/") + path


def register(server):
    """Add the route that serves published shapes to the Flask server."""

    @server.route(_ROUTE + "<fname>")
    def _geo_asset(fname):
        body = _bodies.get(fname)
        if body is None:
            return Response("Not found", status=404, mimetype="text/plain")
        return Response(
            body,
            mimetype="application/json",
            headers={"Cache-Control": "public, max-age=31536000, immutable"},
        )
