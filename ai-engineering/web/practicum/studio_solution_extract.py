"""Reference: verify model fields against source lines and reconcile in minor units."""

import re


HEADER = {
    "order_id": re.compile(r"Order: ([A-Z]{2}-\d{3,8})"),
    "currency": re.compile(r"Currency: (USD|CNY|EUR)"),
    "total_cents": re.compile(r"Total: (\d{1,8}\.\d{2})"),
}
ITEM = re.compile(r"Item: ([A-Z0-9-]{1,24}) \| ([1-9]\d{0,3}) \| (\d{1,8}\.\d{2})")


def cents(value):
    whole, fraction = value.split(".")
    return int(whole) * 100 + int(fraction)


def review(ctx, field):
    ctx.note("verify_fields", status="rejected", field=field)
    return {"outcome": "needs_review", "reason": field}


def run(data, ctx):
    reply = ctx.ask("extract", {"text": data["text"]})
    if set(reply) != {"order_id", "currency", "lines", "total_cents", "evidence"}:
        return review(ctx, "shape")
    source = data["text"].splitlines()
    evidence, items = reply["evidence"], reply["lines"]
    if not isinstance(evidence, dict) or set(evidence) != set(HEADER) or not isinstance(items, list) or not items:
        return review(ctx, "shape")
    for field, pattern in HEADER.items():
        matches = [line for line in source if pattern.fullmatch(line)]
        if len(matches) != 1 or evidence[field] != matches[0]:
            return review(ctx, field)
        raw = pattern.fullmatch(matches[0])[1]
        expected = cents(raw) if field == "total_cents" else raw
        if type(reply[field]) is not type(expected) or reply[field] != expected:
            return review(ctx, field)
    source_items = [line for line in source if line.startswith("Item:")]
    if len(items) != len(source_items):
        return review(ctx, "line_coverage")
    sources_seen = []
    for item in items:
        if not isinstance(item, dict) or set(item) != {"sku", "qty", "unit_cents", "evidence"}:
            return review(ctx, "line_shape")
        line = item["evidence"]
        match = ITEM.fullmatch(line) if isinstance(line, str) else None
        if not match or line not in source_items:
            return review(ctx, "line_evidence")
        sku, qty, price = match.groups()
        if (item["sku"] != sku or type(item["qty"]) is not int or item["qty"] != int(qty)
                or type(item["unit_cents"]) is not int or item["unit_cents"] != cents(price)):
            return review(ctx, "line_value")
        sources_seen.append(line)
    if sorted(sources_seen) != sorted(source_items):
        return review(ctx, "line_coverage")
    if sum(item["qty"] * item["unit_cents"] for item in items) != reply["total_cents"]:
        return review(ctx, "total_mismatch")
    ctx.note("verify_fields", status="verified", line_count=len(items))
    return {"outcome": "accepted", "order": reply}
