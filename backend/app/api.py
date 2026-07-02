"""Aggregates all module routers under the configured API prefix."""
from __future__ import annotations

from fastapi import APIRouter

from app.core.config import settings
from app.modules.analytics.router import router as analytics_router
from app.modules.assignments.router import router as assignments_router
from app.modules.auth.router import router as auth_router
from app.modules.consents.router import router as consents_router
from app.modules.dashboard.router import router as dashboard_router
from app.modules.trips.router import router as trips_router
from app.modules.users.router import router as users_router

api_router = APIRouter(prefix=settings.api_prefix)


@api_router.get("/healthz", tags=["health"])
def healthz() -> dict:
    return {"status": "ok", "environment": settings.environment}


api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(consents_router)
api_router.include_router(trips_router)
api_router.include_router(assignments_router)
api_router.include_router(dashboard_router)
api_router.include_router(analytics_router)
