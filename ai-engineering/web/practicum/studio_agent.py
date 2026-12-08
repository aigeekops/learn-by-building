"""Starter: turn the stock read into a bounded, recoverable tool workflow."""


def run(data, ctx):
    stock = ctx.stock(data["sku"])
    if stock is None:
        return {"outcome": "needs_review", "reason": "sku_unknown"}
    if stock["on_hand"] >= stock["target"]:
        return {"outcome": "no_action", "reason": "stock_sufficient"}
    # TODO 1: request and validate a plan, one tool at a time, using confirmed observations.
    # TODO 2: check the same intent after a lost receipt. Save a pending draft with the original key.
    return {"outcome": "needs_review", "reason": "starter"}
