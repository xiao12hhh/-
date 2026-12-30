"""Local course demonstration. Keep the original campus project read-only."""
import os
import sys
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from typing import Literal
import uvicorn
from fastapi.staticfiles import StaticFiles

HERE = Path(__file__).resolve().parent
CAMPUS = Path(os.environ.get("CAMPUS_ROOT", HERE.parent / "Campus-patrol")).resolve()
for item in ["app/__init__.py", "app/main.py", "dist/index.html", "public/data/campus-local.json"]:
    if not (CAMPUS / item).is_file():
        raise FileNotFoundError(f"请设置 CAMPUS_ROOT 并构建校园前端，缺少 {CAMPUS / item}")
os.environ["PATROL_HISTORY_DB"] = os.getenv("COURSE_DB", str(HERE / "course.sqlite3"))

# The campus backend uses absolute app.* imports. Load only that package.
package_file = CAMPUS / "app" / "__init__.py"
if "app" in sys.modules:
    if getattr(sys.modules["app"], "__file__", None) != str(package_file):
        raise ImportError("已有同名 app 包，请在独立进程启动巡检服务")
else:
    spec = spec_from_file_location("app", package_file)
    if spec is None or spec.loader is None:
        raise ImportError(f"无法加载 {package_file}")
    package = module_from_spec(spec)
    sys.modules["app"] = package
    spec.loader.exec_module(package)

from app.main import app
from app.services.robot_simulator import simulator, campus_grid, ROBOTS
from app.services.pedestrians import populate
from app.api.navigation import allocate
import course_ops

# Install the course routes before the existing catch-all 3D site.
if not app.router.routes or app.router.routes[-1].name != "frontend":
    raise RuntimeError("校园前端路由顺序异常，未挂载巡检页面")
site = app.router.routes.pop()
app.include_router(course_ops.router)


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
    course_ops.install()


app.mount("/course", StaticFiles(directory=HERE / "ui", html=True))
app.router.routes.append(site)

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(os.getenv("COURSE_PORT", "18748")), access_log=False)

