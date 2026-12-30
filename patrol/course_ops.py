"""Course applications sharing the live campus simulator and its clock."""
from collections import deque
from dataclasses import dataclass
from math import atan2, dist
from time import time
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.services.avl import AVL, height
from app.services.campus_grid import INFLATE, _seg_dist
from app.services.robot_simulator import ROBOTS, ROUTES, campus_grid, simulator
from app.services.pedestrians import populate


@dataclass
class Link:
    data: dict
    prev: object = None
    next: object = None


class Journal:
    def __init__(self):
        self.head = self.tail = self.cursor = None
        self.count = 0

    def append(self, name, point, kind):
        self.count += 1
        record = dict(seq=self.count, at=round(time()*1000), name=name,
                      x=point['x'], z=point['z'], kind=kind)
        node = Link(record, self.tail)
        if self.tail:
            self.tail.next = node
        else:
            self.head = node
        if self.cursor is self.tail:
            self.cursor = node
        self.tail = node

    def move(self, direction):
        if direction == 'latest':
            self.cursor = self.tail
        else:
            self.cursor = getattr(self.cursor, direction) or self.cursor

    def read(self):
        return dict(current=self.cursor.data, count=self.count,
                    prev=bool(self.cursor.prev), next=bool(self.cursor.next))


@dataclass
class Space:
    """Left child / right sibling representation of the campus hierarchy."""
    name: str
    left: object = None
    right: object = None
    station: str = ''

    def add(self, name):
        child = Space(name, right=self.left)
        self.left = child
        return child

    def walk(self, path=()):
        yield self, path + (self.name,)
        if self.left:
            yield from self.left.walk(path + (self.name,))
        if self.right:
            yield from self.right.walk(path)


def spaces():
    root = Space("昌平校区")
    for route, stops in ROUTES.items():
        area = root.add(route)
        for stop in stops:
            building = area.add(stop['name'])
            building.station = stop['name']
            if stop['name'] in ('网球场', '红旗操场'):
                building.add('场边巡检口').station = stop['name']
            else:
                for floor in (2, 1):
                    level = building.add(f'{floor} 层')
                    for room in ('02', '01'):
                        level.add(f'{floor}{room} 室').station = stop['name']
    return root


def xy(obj):
    return obj['x'], obj['z']


def charging_tree(stations):
    """Kruskal on the complete undirected graph, 10 metres per scene unit."""
    parent = {s: s for s in stations}

    def find(key):
        while parent[key] != key:
            parent[key] = parent[parent[key]]
            key = parent[key]
        return key

    pairs = sorted((10*dist(xy(stations[a]), xy(stations[b])), a, b)
                   for a in stations for b in stations if a < b)
    edges, total, skipped = [], 0, 0
    for weight, a, b in pairs:
        u, v = find(a), find(b)
        if u == v:
            skipped += 1
            continue
        parent[u] = v
        total += weight
        edges.append(dict(a=a, b=b, meters=round(weight, 1), total=round(total, 1),
                          rejected=skipped))
        if len(edges) == len(stations)-1:
            break
    return edges


class PeopleIndex:
    def __init__(self, obstacles):
        self.tree = AVL()
        self.radius = 0
        for o in obstacles:
            if o.get('kind') == '行人':
                self.tree.put((o['x'], o['id']), o)
                self.radius = max(self.radius, o['radius'])

    def scan(self, start, end):
        margin = INFLATE + self.radius
        low, high = min(start[0], end[0])-margin, max(start[0], end[0])+margin
        hits = []
        checked = 0

        def visit(node):
            nonlocal checked
            if node is None:
                return
            x = node.key[0]
            if x >= low:
                visit(node.left)
            if low <= x <= high:
                checked += 1
                person = node.value
                if _seg_dist(*xy(person), *start, *end) <= INFLATE+person['radius']:
                    hits.append(person['id'])
            if x <= high:
                visit(node.right)
        visit(self.tree.root)
        return dict(height=height(self.tree.root), candidates=checked, hits=hits)


class Journey:
    def __init__(self, robot):
        self.book = Journal()
        self.book.append('出发点', robot, '初始化')
        self.stack = []
        self.returning = False
        self.note = '等待巡检'
        self.last_hit = ''
        self.last = xy(robot)
        self.popped = 0
        self.actions = deque(maxlen=8)

    def say(self, msg):
        self.note = msg
        self.actions.appendleft(msg)

    def dispatch(self, robot, stop, category, address=''):
        if self.returning or robot['status'] in ('充电中', '返航') or robot.get('_resume_state') in ('充电中','返航'):
            raise HTTPException(409, '正在返航或充电，请稍后调度')
        if len(robot['queue']) >= 48:
            raise HTTPException(409, '当前任务已满')
        queue = deque(robot['queue'])
        index = robot['queue_index']
        if robot.get('cooperative'):
            queue.rotate(-index)
        else:
            for _ in range(min(index, len(queue))):
                queue.popleft()
        task = dict(name=stop['name'], x=stop['x'], z=stop['z'], category=category)
        if address:
            task['address'] = address
        urgent = category != '常规'
        if urgent:
            queue.appendleft(task)
        else:
            queue.append(task)
        robot.update(queue=list(queue), queue_index=0)
        if urgent or len(queue) == 1:
            invalidate(robot)
            robot.pop('_resume_state', None)
            robot['status'] = '巡检中'
        if urgent or len(queue) == 1:
            robot['mission'] = f"{category} · {stop['name']}"
        self.say(f"{category} · {stop['name']} · " + ('队首抢占' if urgent else '队尾追加'))

    def retrace(self, robot):
        if not self.stack:
            raise HTTPException(409, '尚无移动轨迹，请先开始巡检')
        if robot['battery'] <= simulator.LOW_BATTERY or robot['status'] in ('充电中','返航'):
            raise HTTPException(409, '低电量返充优先')
        self.returning = True
        self.popped = 0
        robot.pop('_resume_state', None)
        robot.update(status='巡检中', mission='原路返航')
        invalidate(robot)
        self.say('暂停原任务，开始逆序出栈')

    def back(self, robot):
        start, end = xy(robot), self.stack[-1]
        grid = campus_grid()
        blocked = not grid.segment_clear(*start, *end) or any(
            _seg_dist(*xy(other), *start, *end) < .7 for other in ROBOTS if other is not robot)
        robot['speed'] = 0
        if blocked:
            self.note = '返程受阻，保留栈顶等待'
            return
        x, z = self.stack.pop()
        self.popped += 1
        robot.update(x=x, z=z, speed=dist(start, end), heading=atan2(x-start[0], z-start[1]),
                     battery=max(0, robot['battery']-simulator.DRAIN_PER_TICK),
                     path=list(reversed(self.stack[-100:])))
        self.note = f'已弹出 {self.popped} 步，剩余 {len(self.stack)} 步'
        if not self.stack:
            self.returning = False
            robot.update(status='待命', speed=0, mission='已原路返回')
            self.book.append('出发点', robot, '返航到达')
            self.say('原路返航完成，点击开始巡检可继续任务')


def invalidate(robot):
    rid = robot['id']
    simulator._path_key.pop(rid, None)
    simulator._path.pop(rid, None)
    robot.pop('_visit_logged', None)
    robot.update(path=[], navigation_blocked=False, speed=0)


def projected(robot):
    start = xy(robot)
    for point in robot.get('path', []):
        distance = dist(start, point)
        if distance > .02:
            ratio = min(1, simulator.MOVE_SPEED/distance)
            return tuple(a+(b-a)*ratio for a,b in zip(start, point))
    return start


journeys = {}
stations = {s['name']: s for route in ROUTES.values() for s in route}
paths = [(node.station, path) for node, path in spaces().walk() if node.station]
network = charging_tree(stations)
router = APIRouter(prefix='/course/ops')
original_tick = simulator._tick


def tick(robot):
    rid = robot['id']
    trip = journeys[rid]
    start = xy(robot)
    if dist(start, trip.last) > .01:
        trip = journeys[rid] = Journey(robot)
    if robot['status'] == '待命':
        return
    if trip.returning:
        if robot['status'] != '巡检中' or robot['battery'] <= simulator.LOW_BATTERY:
            trip.returning = False
            trip.say('原路返航中止，交还仿真控制')
            invalidate(robot)
        else:
            trip.back(robot)
            trip.last = xy(robot)
            return
    before = robot['status']
    point = simulator._target_of(robot)
    if before == '巡检中' and robot.get('path'):
        check = PeopleIndex(campus_grid().obstacles.values()).scan(start, projected(robot))
        if check['hits']:
            trip.last_hit = '、'.join(check['hits'])
            invalidate(robot)
            trip.say('AVL 检测到行人，重新规划')
    original_tick(robot)
    trip.last = xy(robot)
    if start != trip.last:
        trip.stack.append(start)
    if before == '巡检中' and robot['status'] == '检测中':
        trip.book.append(point.get('address') or point['name'], robot, point.get('category','到站'))
        trip.say('到达 ' + point['name'])
    if before == '检测中' and robot['status'] == '巡检中':
        robot.pop('_visit_logged', None)
    if before == '检测中' and robot['status'] == '巡检中' and point and point.get('category'):
        # The simulator advances its cyclic cursor first. Retire the one-shot task.
        if robot.get('cooperative') and point in robot['queue']:
            i = next(j for j, item in enumerate(robot['queue']) if item is point)
            robot['queue'].pop(i)
            robot['queue_index'] = i % max(1, len(robot['queue']))
        following = simulator._target_of(robot)
        if following:
            robot['mission'] = following.get('category', '巡检') + ' · ' + following['name']
        trip.say(point['category'] + '任务结束，恢复巡检')


def install():
    journeys.update({r['id']: Journey(r) for r in ROBOTS})
    simulator._tick = tick


class Command(BaseModel):
    robot: str
    action: Literal['prev','next','latest','return','cancel','dispatch','people','clear']
    station: str = ''
    address: str = ''
    category: Literal['常规','火情','冲突'] = '常规'


@router.get('/catalog')
async def catalog():
    return dict(stations=list(stations.values()), paths=paths, network=network)


@router.get('/state')
async def state():
    people = PeopleIndex(campus_grid().obstacles.values())
    results = {}
    for r in ROBOTS:
        t = journeys[r['id']]
        end = t.stack[-1] if t.returning and t.stack else projected(r)
        results[r['id']] = dict(log=t.book.read(), stack=len(t.stack), popped=t.popped,
            returning=t.returning, trace=t.stack[-500:], note=t.note, actions=list(t.actions),
            collision=people.scan(xy(r), end), hit=t.last_hit)
    return dict(robots=results, people=[p for _, p in people.tree.items()])


@router.post('/command')
async def command(cmd: Command):
    r = next((item for item in ROBOTS if item['id'] == cmd.robot), None)
    if r is None:
        raise HTTPException(404, '机器狗不存在')
    trip = journeys[r['id']]
    if cmd.action in ('prev','next','latest'):
        trip.book.move(cmd.action)
    elif cmd.action == 'dispatch':
        if cmd.station not in stations:
            raise HTTPException(400, '点位不存在')
        if cmd.address and not any(s == cmd.station and ' › '.join(p) == cmd.address for s, p in paths):
            raise HTTPException(400, '空间目录与点位不符')
        trip.dispatch(r, stations[cmd.station], cmd.category, cmd.address)
    elif cmd.action == 'return':
        trip.retrace(r)
    elif cmd.action == 'cancel':
        if trip.returning:
            trip.returning = False
            invalidate(r)
            r.update(status='待命', mission='返航暂停')
            r.pop('_resume_state', None)
            trip.say('已中止返航，保留剩余轨迹')
    else:
        people_on = cmd.action == 'people'
        populate(campus_grid(), ROBOTS, count=36 if people_on else 0, seed=2026)
        simulator.people_moving = people_on
    return await state()
