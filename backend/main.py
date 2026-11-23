from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles


static_dir = Path(__file__).parent / "static"

app = FastAPI(title="Project Management MVP")


@app.get("/api/hello")
def hello():
    return {"message": "Hello from FastAPI"}


app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
