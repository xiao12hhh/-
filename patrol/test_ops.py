"""Run in a separate process with CAMPUS_ROOT configured. No live service required."""
import asyncio
from math import dist
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from serve import prepare, ROBOTS, simulator
from app.services.patrol_history import PatrolHistory
from course_ops import PeopleIndex, journeys, network, paths, stations, tick, xy


def check_tree():
    assert all(any(name == s and path[2] == name for s, path in paths) for name in stations)
    assert len(network) == len(stations) - 1 == 16
    reached = {next(iter(stations))}
    cost = 0
    while len(reached) < len(stations):
        weight, target = min((dist(xy(stations[a]), xy(stations[b])), b)
                             for a in reached for b in stations if b not in reached)
        reached.add(target)
        cost += weight
    assert round(10 * cost, 1) == network[-1]['total']
    print('Prim vs Kruskal', network[-1]['total'])


def check_people():
    people = [dict(x=x, z=z, id=i, kind='行人', radius=.2)
              for i, (x, z) in enumerate([(1, 0), (1, 5), (50, 0), (2, 0)])]
    result = PeopleIndex(people).scan((0, 0), (3, 0))
    assert result['candidates'] == 3 and set(result['hits']) == {0, 3}


def check_priority():
    robot = ROBOTS[1]
    trip = journeys[robot['id']]
    initial = list(robot['queue'])
    trip.dispatch(robot, initial[-1], '常规')
    for kind in ('火情', '冲突'):
        trip.dispatch(robot, initial[0], kind)
    assert [r['category'] for r in robot['queue'][:2]] == ['冲突', '火情']
    for _ in range(2):
        tick(robot)
        assert robot['status'] == '检测中'
        for _ in range(simulator.DETECT_SECONDS):
            tick(robot)
    assert robot['queue'][:-1] == initial and robot['queue_index'] == 0
    assert robot['queue'][-1]['category'] == '常规'
    assert trip.book.count == 3
    trip.book.move('prev')
    assert trip.book.read()['current']['kind'] == '冲突'
    trip.book.move('next')
    assert trip.book.read()['current']['kind'] == '火情'
    rows = simulator.history.between(0, 10**14, initial[0]['name'])
    assert len(rows['rows']) == 2 and 'visits_station_time' in str(rows['plan'])


def check_return():
    robot = ROBOTS[0]
    trip = journeys[robot['id']]
    robot['status'] = '巡检中'
    positions = []
    for _ in range(5):
        positions.append(xy(robot))
        tick(robot)
    assert trip.stack == positions
    trip.retrace(robot)
    with patch('course_ops.campus_grid') as grid:
        grid.return_value.segment_clear.return_value = False
        tick(robot)
        assert trip.stack == positions and trip.popped == 0
    for expected in reversed(positions):
        tick(robot)
        assert xy(robot) == expected
    assert not trip.returning and robot['status'] == '待命'


if __name__ == '__main__':
    with TemporaryDirectory() as folder:
        simulator.history = PatrolHistory(Path(folder) / 'test.sqlite3')
        asyncio.run(prepare())
        check_tree()
        check_people()
        check_priority()
        check_return()
        print('Patrol checks passed')
