"""Starter: add version-aware ranking, then verify the answer against retrieved passages."""


def run(data, ctx):
    question = data["question"]
    version = data["version"]
    # TODO 1: use the question and restrict candidates to this version before ranking.
    rows = ctx.catalog["docs"][:2]
    ctx.note("retrieve", version=version, candidates=[row["id"] for row in rows])
    # TODO 2: ask the model to select a verbatim quote and verify its document ID and text.
    return {"outcome": "abstained", "answer": "", "citations": [], "reason": "starter"}
