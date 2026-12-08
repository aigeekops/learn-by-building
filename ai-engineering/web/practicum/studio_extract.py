"""Starter: ask for typed fields and verify their evidence and arithmetic."""


def run(data, ctx):
    result = ctx.ask("extract", {"text": data["text"]})
    ctx.note("schema", received_object=isinstance(result, dict))
    # TODO 1: enforce required fields, types and a consistent set of lines.
    # TODO 2: validate each value against the source and reconcile the total in cents.
    return {"outcome": "needs_review", "reason": "starter"}
