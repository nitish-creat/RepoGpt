from fastapi import APIRouter

from app.api.v1 import artifacts, chats, me, notebooks, notes, sources

v1_router = APIRouter(prefix="/api/v1")
v1_router.include_router(me.router)
v1_router.include_router(notebooks.router)
v1_router.include_router(sources.router)
v1_router.include_router(chats.router)
v1_router.include_router(notes.router)
v1_router.include_router(artifacts.router)
