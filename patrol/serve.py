"""Local course demonstration. Keep the original campus project read-only."""
import os
import sys
from pathlib import Path
from typing import Literal
import uvicorn
from fastapi.staticfiles import StaticFiles

HERE = Path(__file__).resolve().parent
CAMPUS = Path(os.environ.get("CAMPUS_ROOT", HERE.parent / "Campus-patrol")).resolve()
for item in ["app/main.py", "dist/index.html", "public/data/campus-local.json"]:
    if not (CAMPUS / item).is_file():
        raise SystemExit(f"请设置 CAMPUS_ROOT 并构建校园前端，缺少 {CAMPUS / item}")
sys.path.insert(0, str(CAMPUS))
os.environ["PATROL_HISTORY_DB"] = str(HERE / "course.sqlite3")
from app.main import app
from app.services.robot_simulator import simulator, campus_grid, ROBOTS
from app.services.pedestrians import populate
from app.api.navigation import allocate

# Install the course routes before the existing catch-all 3D site.
site = app.router.routes.pop()
assert site.name == "frontend"

@app.post("/course/control/{action}")
async def control(action: Literal["start", "pause"]):
    for robot in ROBOTS:
        if action == "pause" and robot["status"] != "待命":
            robot["_resume_state"] = robot["status"]
            simulator.control([robot["id"]], "pause")
        elif action == "start" and robot["status"] == "待命":
            robot["status"] = robot.pop("_resume_state", "巡检中")
    return {"action": action}

@app.on_event("startup")
async def prepare():
    populate(campus_grid(), ROBOTS, count=0)
    await allocate()
    simulator.control(None, "pause")

app.mount("/course", StaticFiles(directory=HERE / "ui", html=True))
app.router.routes.append(site)

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=18748, access_log=False)

