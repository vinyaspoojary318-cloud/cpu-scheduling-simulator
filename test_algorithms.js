const assert = require('assert');
const {
  solveFCFS,
  solveSJF,
  solveSRTF,
  solvePriority,
  solveRoundRobin,
} = require('./algorithms.js');

// Classic textbook dataset:
// P1: AT=0, BT=8, P=3
// P2: AT=1, BT=4, P=1
// P3: AT=2, BT=9, P=4
// P4: AT=3, BT=5, P=2
const procs = [
  { id: 'P1', at: 0, bt: 8, priority: 3 },
  { id: 'P2', at: 1, bt: 4, priority: 1 },
  { id: 'P3', at: 2, bt: 9, priority: 4 },
  { id: 'P4', at: 3, bt: 5, priority: 2 },
];

// 1. FCFS: P1(0-8), P2(8-12), P3(12-21), P4(21-26)
const fcfs = solveFCFS(procs);
assert.deepStrictEqual(
  fcfs.processes.map((p) => p.ct),
  [8, 12, 21, 26]
);
assert.strictEqual(fcfs.metrics.avgWt, (0 + 7 + 10 + 18) / 4);

// 2. SJF (Non-preemptive): P1(0-8), P2(8-12), P4(12-17), P3(17-26)
const sjf = solveSJF(procs);
assert.deepStrictEqual(
  sjf.processes.map((p) => p.ct),
  [8, 12, 26, 17]
);

// 3. SRTF (Preemptive SJF):
// t=0..1: P1 (rem=7)
// t=1..5: P2 arrives (BT=4 < 7), runs 1..5 -> CT=5
// t=5..10: P4 (BT=5 < 7), runs 5..10 -> CT=10
// t=10..17: P1 (rem=7 < 9), runs 10..17 -> CT=17
// t=17..26: P3 (rem=9), runs 17..26 -> CT=26
const srtf = solveSRTF(procs);
assert.deepStrictEqual(
  srtf.processes.map((p) => p.ct),
  [17, 5, 26, 10]
);
assert.strictEqual(srtf.metrics.avgWt, ((17 - 8) + (5 - 1 - 4) + (26 - 2 - 9) + (10 - 3 - 5)) / 4);

// 4. Priority (Non-preemptive, lower number = higher priority):
// t=0..8: P1 (only one at t=0) -> CT=8
// t=8..12: P2 (P=1) -> CT=12
// t=12..17: P4 (P=2) -> CT=17
// t=17..26: P3 (P=4) -> CT=26
const prio = solvePriority(procs, { lowerIsHigher: true, preemptive: false });
assert.deepStrictEqual(
  prio.processes.map((p) => p.ct),
  [8, 12, 26, 17]
);

// 5. Round Robin (q=4):
// t=0..4: P1 (rem=4); arrivals at t<=4: P2(1), P3(2), P4(3), then P1
// t=4..8: P2 (rem=0) -> CT=8
// t=8..12: P3 (rem=5) -> requeue
// t=12..16: P4 (rem=1) -> requeue
// t=16..20: P1 (rem=0) -> CT=20
// t=20..24: P3 (rem=1) -> requeue
// t=24..25: P4 (rem=0) -> CT=25
// t=25..26: P3 (rem=0) -> CT=26
const rr = solveRoundRobin(procs, 4);
assert.deepStrictEqual(
  rr.processes.map((p) => p.ct),
  [20, 8, 26, 25]
);

// 6. Idle gap test: P1(AT=2, BT=3), P2(AT=7, BT=2)
const idleProcs = [
  { id: 'P1', at: 2, bt: 3, priority: 1 },
  { id: 'P2', at: 7, bt: 2, priority: 2 },
];
const fcfsIdle = solveFCFS(idleProcs);
assert.strictEqual(fcfsIdle.gantt[0].id, 'IDLE');
assert.strictEqual(fcfsIdle.gantt[0].end, 2);
assert.strictEqual(fcfsIdle.metrics.totalIdleTime, 4);

console.log('All 5 scheduling algorithm tests passed!');
