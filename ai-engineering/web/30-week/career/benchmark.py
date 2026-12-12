"""Compare a query-blind control and BM25 at two corpus sizes."""
from contextlib import closing
from time import perf_counter_ns
import json

import support


ADDITIONS = [
    ("退货地址", "退货申请通过后可查看收件地址。"),
    ("退款进度", "在售后页面查看退款审核状态。"),
    ("运费险", "运费险理赔结果可在保单页查询。"),
    ("更改地址", "发货前可在订单详情页更改收货人。"),
    ("发票下载", "电子发票开具完成后可以下载。"),
    ("开票时间", "商品签收后可申请开票。"),
]


def experiment(extra, bm25, timed=False):
    docs = support.read("handbook.json")
    if extra:
        docs.extend(dict(id=f"T{i}", version=1, title=t, text=s, scope="public")
                    for i, (t, s) in enumerate(ADDITIONS, 1))
    with closing(support.connect(documents=docs)) as db:
        rows = []
        for case in support.read("cases.json"):
            if case["want"] is None:
                continue
            staff = case.get("staff", False)
            start = perf_counter_ns()
            if bm25:
                hits = support.retrieve(db, case["question"], staff, limit=5)
            else:
                hits = [dict(ref=f"{r['id']}@{r['version']}", bm25=None) for r in db.execute(
                    "SELECT * FROM docs WHERE scope='public' OR (scope='staff' AND ?) ORDER BY id DESC LIMIT 5",
                    (staff,))]
            elapsed = perf_counter_ns() - start
            row = {**case, "refs": [h["ref"] for h in hits],
                   "scores": [round(h["bm25"], 4) if bm25 else None for h in hits]}
            if timed:
                row["elapsed_us"] = elapsed / 1000
            rows.append(row)
        return dict(size=db.execute("SELECT count(*) FROM docs").fetchone()[0],
                    method="BM25" if bm25 else "编号倒序", rows=rows,
                    first=sum(r["want"] in r["refs"][:1] for r in rows),
                    top3=sum(r["want"] in r["refs"][:3] for r in rows))


def comparisons(timed=False):
    return [experiment(extra, method, timed)
            for extra, method in [(False, False), (True, False), (True, True)]]


if __name__ == "__main__":
    print(json.dumps(comparisons(True), ensure_ascii=False, indent=2))
