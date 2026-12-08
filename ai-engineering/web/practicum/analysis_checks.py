"""Reference calculations for the synthetic case assignments.

The source for each result is the independent case record. The demo uses
different inputs and is safe to reveal before a learner submits an artifact.
"""

from fractions import Fraction
from itertools import combinations
from math import ceil


def percent(n, d):
    return float(100 * Fraction(n, d))


def market(case):
    row = next(r for r in case["roles"] if r["role"] == case["target"])
    rag, ci = row["rag_and_agent"], row["ci_cd"]
    mix_pct, ci_pct = percent(rag,row["n"]), percent(ci,row["n"])
    artifact = "quality" if mix_pct >= ci_pct else "release"
    return {"mix_pct":mix_pct, "ci_pct":ci_pct,
            "artifact":artifact if max(mix_pct,ci_pct)>case["minimum"] else "resample"}


def quality(case):
    eligible = [r for r in case["rows"] if r[1] == "answerable"]
    unknown = [r for r in case["rows"] if r[1] == "unsupported"]
    hit = percent(sum(row[2] for row in eligible), len(eligible))
    grounded = percent(sum(row[3] == "grounded" for row in eligible), len(eligible))
    refused = percent(sum(row[3] == "refusal" for row in unknown), len(unknown))
    decision = "release" if grounded >= case["minimum_grounded"] and refused >= case["minimum_refusal"] else "hold"
    return {"hit_pct":hit, "grounded_pct":grounded, "refusal_pct":refused, "gate":decision}


def portfolio(case):
    better = sum(before != "grounded" and after == "grounded" for _, before, after in case["rows"])
    regressions = [case_id for case_id,before,after in case["rows"] if before == "grounded" and after != "grounded"]
    return {"improved":better, "regressed":regressions[0] if regressions else "none",
            "delta_pp":percent(better-len(regressions),len(case["rows"]))}


def system(case):
    rate = Fraction(case["slots_per_instance"] * 1000,case["service_ms"]) * Fraction(case["target_util_pct"],100)
    count = ceil(case["peak_qps"] / rate) + case["instances_lost"]
    return {"rate_per_replica":float(rate),"replicas":count,
            "generate_budget_ms":case["deadline_ms"]-case["index_p95_ms"]-case["render_budget_ms"]}


def scope(case):
    mandatory = [r for r in case["options"] if r[3]]
    choices = [r for r in case["options"] if not r[3]]
    best = []
    best_score = -1
    for size in range(len(choices)+1):
        for optional in combinations(choices,size):
            chosen = mandatory + list(optional)
            value, spent = sum(r[2] for r in chosen), sum(r[1] for r in chosen)
            if spent <= case["minutes"] and value > best_score:
                best, best_score = chosen, value
    names = "+".join(sorted(r[0] for r in best))
    return {"items":names,"work_minutes":sum(r[1] for r in best),"value":best_score}


def funnel(case):
    rows = [r[2] for r in case["rows"] if r[1] == case["cutoff"]]
    completed = [stage for stage in rows if stage != "pending"]
    screened = sum(s in ("screen_rejected","offer") for s in completed)
    return {"mature":len(completed),"pending":rows.count("pending"),
            "screen_pct":percent(screened,len(completed)),
            "offer_after_screen_pct":percent(completed.count("offer"),screened)}


def service(case):
    eligible = [r for r in case["rows"] if r[1] == "request"]
    rank = ceil(Fraction(95*len(eligible),100))
    sorted_times = sorted(r[3] for r in eligible)
    bad = sum(r[2] >= 500 or r[3] > case["threshold_ms"] for r in eligible)
    allowed = len(eligible)*case["allowed_bad_pct"]//100
    return {"eligible":len(eligible),"p95_ms":sorted_times[rank-1],"bad":bad,"spare":allowed-bad}


def canary(case):
    old = sum(Fraction(r[2],r[1])*r[5] for r in case["rows"])/100
    new = sum(Fraction(r[4],r[3])*r[5] for r in case["rows"])/100
    row = next(r for r in case["rows"] if r[0]=="high_risk")
    change = (Fraction(row[4],row[3])-Fraction(row[2],row[1]))*100
    enough = all(min(r[1],r[3]) >= case["minimum_each"] for r in case["rows"])
    return {"adjusted_pp":float((new-old)*100),"high_risk_pp":float(change),
            "gate":"promote" if enough and new>old and change>=-case["max_high_risk_drop_pp"] else "hold"}


def handoff(case):
    events = {kind:(when,version) for when,kind,version in case["events"]}
    duration = events["smoke_verified"][0]-events["alert"][0]
    return {"switched":events["pointer_swapped"][1],"verify_minutes":duration,
            "outcome":"met" if duration<=case["deadline_minutes"] and events["smoke_verified"][1]==case["expected_version"] else "missed"}


def target(case):
    visible = set(case["evidence"])
    accepted = [r for r in case["requirements"] if r[1]==case["allowed_mode"] and r[2] in visible]
    row = max(accepted,key=lambda r:Fraction(len(visible.intersection(r[3])),len(r[3])))
    return {"target":row[0],"coverage_pct":percent(len(visible.intersection(row[3])),len(row[3])),
            "missing":"+".join(sorted(set(row[3])-visible))}


def impact(case):
    metrics = {(r[0],r[1]):Fraction(r[3],r[2])*100 for r in case["rows"]}
    pilot = metrics[("pilot","after")]-metrics[("pilot","before")]
    control = metrics[("control","after")]-metrics[("control","before")]
    return {"pilot_pp":float(pilot),"control_pp":float(control),"net_pp":float(pilot-control)}


def offer(case):
    a,b = [r for r in case["options"] if r[3]]
    score = lambda row: row[1]-row[2]*case["office_penalty"]
    difference = score(a)-score(b)
    return {"winner":a[0] if difference>0 else b[0] if difference<0 else "tie",
            "margin":abs(difference),"crossover":float(Fraction(a[1]-b[1],a[2]-b[2]))}


CALCULATE = {
    "role-map":market,"evaluate":quality,"portfolio":portfolio,"system-design":system,
    "take-home":scope,"offer-review":funnel,"day-30":service,"day-60":canary,"day-90":handoff,
    "next-role":target,"case-stories":impact,"next-offer":offer,
}
