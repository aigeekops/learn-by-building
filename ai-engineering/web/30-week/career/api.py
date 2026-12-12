"""仅供本地练习。公开咨询和客服审批使用同一份持久化数据。"""
from contextlib import closing
import hmac
import os
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.concurrency import run_in_threadpool
import httpx
from pydantic import BaseModel, Field

import editorial
import support


class Question(BaseModel):
    request_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,64}$")
    question: str = Field(min_length=1, max_length=500, pattern=r"\S")


class Decision(BaseModel):
    approve: bool = Field(strict=True)


class Source(BaseModel):
    id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,48}$")
    title: str = Field(min_length=1, max_length=160, pattern=r"\S")
    text: str = Field(min_length=1, max_length=1500, pattern=r"\S")
    source: str = Field(min_length=1, max_length=300, pattern=r"\S")


class Research(BaseModel):
    request_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,64}$")
    topic: str = Field(min_length=1, max_length=240, pattern=r"\S")
    sources: list[Source] = Field(min_length=1, max_length=100)


def is_staff(authorization):
    key = os.getenv("LBB_STAFF_KEY")
    return bool(key and authorization and hmac.compare_digest(
        authorization.encode(), ("Bearer " + key).encode()))


def create_app(path=Path(__file__).with_name("workshop.sqlite3")):
    app = FastAPI(title="售后助手 · 本地实验")
    live = os.getenv("LBB_LIVE") == "1"
    if live:
        from model import Model
        if not Model().embedding:
            raise ValueError("请配置 LBB_EMBED_MODEL")

    studio = Path(__file__).with_name("studio")
    app.mount("/assets", StaticFiles(directory=studio), name="assets")

    @app.get("/studio")
    def desk():
        return FileResponse(studio / "index.html")

    @app.get("/samples")
    def samples():
        return {"mode": "live" if live else "offline", "sources": support.read("editorial.json")}

    def checked(fn, *args):
        try:
            return fn(path, *args)
        except KeyError as exc:
            raise HTTPException(404, "任务不存在") from exc
        except editorial.Conflict as exc:
            raise HTTPException(409, str(exc)) from exc

    @app.post("/research")
    def create_task(item: Research):
        if len({s.id for s in item.sources}) != len(item.sources):
            raise HTTPException(422, "材料编号重复")
        return checked(editorial.create, item.request_id, item.topic,
                       [s.model_dump() for s in item.sources], "live" if live else "offline")

    @app.get("/research/{key}")
    def task(key: str):
        return checked(editorial.get, key)

    @app.post("/research/{key}/run")
    async def events(key: str, after: int = 0):
        state = await run_in_threadpool(checked, editorial.get, key)
        if not 0 <= after <= len(state["events"]):
            raise HTTPException(422, "续传序号超出已保存范围")
        token = await run_in_threadpool(checked, editorial.claim, key, "live" if live else "offline")

        async def stream():
            iterator = editorial.run(path, key, token, Model() if live else None, after)
            try:
                while True:
                    event = await run_in_threadpool(next, iterator, None)
                    if event is None:
                        break
                    yield f"id: {event['seq']}\ndata: {editorial.encode(event)}\n\n"
            except httpx.HTTPError:
                yield 'event: error\ndata: {"error":"上游调用中断，可从最近一步恢复"}\n\n'
            finally:
                iterator.close()
        return StreamingResponse(stream(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})

    @app.post("/research/{key}/review")
    def review_task(key: str, decision: Decision, authorization: str = Header(default="")):
        if not is_staff(authorization):
            raise HTTPException(403, "需要审核身份")
        return checked(editorial.review, key, decision.approve)

    @app.post("/consult")
    def consult(item: Question, authorization: str = Header(default="")):
        with closing(support.connect(path)) as db:
            try:
                answer = support.consult(db, item.question, is_staff(authorization),
                                         Model() if live else None)
            except (httpx.HTTPError, ValueError, TypeError, IndexError, KeyError) as err:
                raise HTTPException(502, "模型调用或引用核对失败，未创建草稿") from err
            if answer["action"] == "draft":
                try:
                    answer["draft"] = support.draft(db, item.request_id, item.question)
                except ValueError as err:
                    raise HTTPException(409, str(err)) from err
            return {"request_id": item.request_id, **answer}

    @app.post("/drafts/{request_id}/review")
    def review(request_id: str, decision: Decision, authorization: str = Header(default="")):
        with closing(support.connect(path)) as db:
            try:
                return support.review(db, request_id, decision.approve, is_staff(authorization))
            except PermissionError as err:
                raise HTTPException(403, str(err)) from err
            except KeyError as err:
                raise HTTPException(404, "没有对应草稿") from err
            except ValueError as err:
                raise HTTPException(409, str(err)) from err

    return app


app = create_app(Path(os.getenv("LBB_DATABASE", str(Path(__file__).with_name("workshop.sqlite3")))))
