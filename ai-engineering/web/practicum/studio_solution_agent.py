"""Reference: observe, plan and validate each tool step against the approved goal."""

from time import sleep


def review(reason):
    return {"outcome": "needs_review", "reason": reason}


def run(data, ctx):
    sku, key = data["sku"], data["intent"]
    if data["warehouse"] != ctx.warehouse:
        return review("warehouse_scope")
    if data["mode"] == "draft" and data["confirm_budget_cents"] > 500000:
        return review("budget_limit")
    saved = ctx.draft(key, expected_sku=sku, budget=data["confirm_budget_cents"], mode=data["mode"])
    if saved:
        ctx.note("reconcile", result=saved["status"], draft_id=saved["draft_id"])
        return {"outcome": saved["status"], "draft": saved, "replayed": True}

    observed = {}
    for step in range(1, 5):
        allowed = []
        if "stock" not in observed:
            allowed = ["lookup_stock"]
        elif observed["stock"] is None:
            return review("sku_unknown")
        elif observed["stock"]["on_hand"] >= observed["stock"]["target"]:
            return {"outcome": "no_action", "reason": "stock_sufficient", "stock": observed["stock"]}
        elif "quote" not in observed:
            allowed = ["quote_vendor"]
        elif data["mode"] == "inspect":
            return {"outcome": "inspected", "stock": observed["stock"], "quote": observed["quote"]}
        elif observed["quote"]["total_cents"] > data["confirm_budget_cents"]:
            return review("budget_exceeded")
        else:
            allowed = ["save_draft"]

        decision = ctx.ask("agent", {"sku": sku, "goal": data["mode"], "allowed": allowed, "observed": observed})
        tool = decision.get("tool")
        if set(decision) != {"tool", "sku"} or tool not in allowed or decision.get("sku") != sku:
            ctx.note("tool_gate", step=step, status="rejected")
            return review("tool_rejected")
        ctx.note("tool_gate", step=step, status="allowed", tool=tool)
        if tool == "lookup_stock":
            observed["stock"] = ctx.stock(sku)
        elif tool == "quote_vendor":
            observed["quote"] = ctx.quote(sku, observed["stock"])
        else:
            draft = ctx.save_draft(key, sku, data["confirm_budget_cents"], observed["quote"])
            if ctx.fault == "lost_receipt":
                # Let the learner interrupt the wait after the SQLite transaction commits.
                sleep(1)
                ctx.note("reconcile", result="pending", intent=key)
                return {"outcome": "pending_check", "intent": key}
            return {"outcome": draft["status"], "draft": draft, "replayed": False}
    return review("step_budget")
