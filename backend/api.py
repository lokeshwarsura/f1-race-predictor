"""Entry point for `uvicorn api:app` (used by Render and Docker)."""
from pitwall.app import app

__all__ = ["app"]
