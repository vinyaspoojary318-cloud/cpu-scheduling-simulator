/**
 * CPU Scheduling Algorithms Engine
 * Supports: FCFS, SJF, SRTF, Priority (Non-Preemptive & Preemptive), Round Robin
 */

(function (global) {
  'use strict';

  /**
   * Normalizes and clones input processes.
   * @param {Array<{id: string, at: number, bt: number, priority: number}>} processes
   */
  function normalizeProcesses(processes) {
    return processes.map((p, index) => ({
      id: String(p.id || `P${index + 1}`),
      index,
      at: Number(p.at),
      bt: Number(p.bt),
      priority: Number(p.priority ?? 1),
      rtRemaining: Number(p.bt),
      startTime: null,
      ct: 0,
      tat: 0,
      wt: 0,
      rt: 0,
    }));
  }

  /**
   * Computes final per-process metrics and overall averages.
   */
  function finalizeResult(algorithm, procs, gantt, trace, totalIdleTime) {
    const sortedProcs = [...procs].sort((a, b) => a.index - b.index);
    const n = sortedProcs.length;

    let sumTat = 0;
    let sumWt = 0;
    let sumRt = 0;
    let totalBt = 0;
    let minAt = Infinity;
    let maxCt = 0;

    for (const p of sortedProcs) {
      p.tat = p.ct - p.at;
      p.wt = p.tat - p.bt;
      p.rt = p.startTime - p.at;
      sumTat += p.tat;
      sumWt += p.wt;
      sumRt += p.rt;
      totalBt += p.bt;
      if (p.at < minAt) minAt = p.at;
      if (p.ct > maxCt) maxCt = p.ct;
    }

    const totalTime = maxCt > 0 ? maxCt : 0;
    const activeSpan = totalTime - (minAt < Infinity ? minAt : 0);
    const cpuUtilization = totalTime > 0 ? ((totalBt / totalTime) * 100) : 0;
    const throughput = activeSpan > 0 ? (n / activeSpan) : 0;

    return {
      algorithm,
      processes: sortedProcs.map((p) => ({
        id: p.id,
        at: p.at,
        bt: p.bt,
        priority: p.priority,
        startTime: p.startTime,
        ct: p.ct,
        tat: p.tat,
        wt: p.wt,
        rt: p.rt,
      })),
      gantt: mergeAdjacentGantt(gantt),
      trace,
      metrics: {
        avgTat: n > 0 ? sumTat / n : 0,
        avgWt: n > 0 ? sumWt / n : 0,
        avgRt: n > 0 ? sumRt / n : 0,
        cpuUtilization,
        throughput,
        totalTime,
        totalIdleTime,
      },
    };
  }

  function mergeAdjacentGantt(gantt) {
    const merged = [];
    for (const block of gantt) {
      if (block.start === block.end) continue;
      const last = merged[merged.length - 1];
      if (last && last.id === block.id && last.end === block.start) {
        last.end = block.end;
      } else {
        merged.push({ ...block });
      }
    }
    return merged;
  }

  /**
   * 1. First-Come, First-Served (FCFS) - Non-Preemptive
   */
  function solveFCFS(inputProcesses) {
    const procs = normalizeProcesses(inputProcesses);
    const queue = [...procs].sort((a, b) => a.at - b.at || a.index - b.index);
    const gantt = [];
    const trace = [];
    let time = 0;
    let totalIdleTime = 0;

    for (const p of queue) {
      if (time < p.at) {
        gantt.push({ id: 'IDLE', start: time, end: p.at });
        trace.push(`t=${time} to ${p.at}: CPU is idle waiting for ${p.id} (AT=${p.at}).`);
        totalIdleTime += p.at - time;
        time = p.at;
      }
      p.startTime = time;
      const end = time + p.bt;
      gantt.push({ id: p.id, start: time, end });
      trace.push(`t=${time}: ${p.id} starts execution (AT=${p.at}, BT=${p.bt}) and finishes at t=${end}.`);
      p.ct = end;
      time = end;
    }

    return finalizeResult('FCFS', procs, gantt, trace, totalIdleTime);
  }

  /**
   * 2. Shortest Job First (SJF) - Non-Preemptive
   */
  function solveSJF(inputProcesses) {
    const procs = normalizeProcesses(inputProcesses);
    const n = procs.length;
    const completed = new Set();
    const gantt = [];
    const trace = [];
    let time = 0;
    let totalIdleTime = 0;

    while (completed.size < n) {
      const available = procs
        .filter((p) => !completed.has(p.index) && p.at <= time)
        .sort((a, b) => a.bt - b.bt || a.at - b.at || a.index - b.index);

      if (available.length === 0) {
        const nextArrival = Math.min(
          ...procs.filter((p) => !completed.has(p.index)).map((p) => p.at)
        );
        gantt.push({ id: 'IDLE', start: time, end: nextArrival });
        trace.push(`t=${time} to ${nextArrival}: No process ready. CPU is idle.`);
        totalIdleTime += nextArrival - time;
        time = nextArrival;
        continue;
      }

      const chosen = available[0];
      const readyList = available.map((p) => `${p.id}(BT=${p.bt})`).join(', ');
      chosen.startTime = time;
      const end = time + chosen.bt;
      gantt.push({ id: chosen.id, start: time, end });
      trace.push(
        `t=${time}: Ready=[${readyList}]. ${chosen.id} has shortest BT=${chosen.bt}, runs until t=${end}.`
      );
      chosen.ct = end;
      completed.add(chosen.index);
      time = end;
    }

    return finalizeResult('SJF', procs, gantt, trace, totalIdleTime);
  }

  /**
   * 3. Shortest Remaining Time First (SRTF) - Preemptive SJF
   */
  function solveSRTF(inputProcesses) {
    const procs = normalizeProcesses(inputProcesses);
    const n = procs.length;
    const completed = new Set();
    const gantt = [];
    const trace = [];
    let time = 0;
    let totalIdleTime = 0;
    let lastPid = null;

    while (completed.size < n) {
      const available = procs
        .filter((p) => !completed.has(p.index) && p.at <= time)
        .sort((a, b) => {
          if (a.rtRemaining !== b.rtRemaining) return a.rtRemaining - b.rtRemaining;
          // Prefer keeping the currently running process on exact tie, else earlier AT/index
          if (a.id === lastPid) return -1;
          if (b.id === lastPid) return 1;
          return a.at - b.at || a.index - b.index;
        });

      if (available.length === 0) {
        const nextArrival = Math.min(
          ...procs.filter((p) => !completed.has(p.index)).map((p) => p.at)
        );
        gantt.push({ id: 'IDLE', start: time, end: nextArrival });
        trace.push(`t=${time} to ${nextArrival}: No process ready. CPU is idle.`);
        totalIdleTime += nextArrival - time;
        time = nextArrival;
        lastPid = null;
        continue;
      }

      const chosen = available[0];
      if (chosen.startTime === null) {
        chosen.startTime = time;
      }

      if (lastPid !== chosen.id) {
        const readyList = available.map((p) => `${p.id}(rem=${p.rtRemaining})`).join(', ');
        if (lastPid !== null && lastPid !== 'IDLE') {
          trace.push(
            `t=${time}: Preemption/Switch -> Ready=[${readyList}]. ${chosen.id} selected (shortest remaining=${chosen.rtRemaining}).`
          );
        } else {
          trace.push(
            `t=${time}: Ready=[${readyList}]. ${chosen.id} starts/resumes (remaining=${chosen.rtRemaining}).`
          );
        }
      }

      // Advance to next arrival or completion of chosen
      const futureArrivals = procs
        .filter((p) => !completed.has(p.index) && p.at > time)
        .map((p) => p.at);
      const nextEventTime =
        futureArrivals.length > 0
          ? Math.min(time + chosen.rtRemaining, Math.min(...futureArrivals))
          : time + chosen.rtRemaining;

      const delta = nextEventTime - time;
      gantt.push({ id: chosen.id, start: time, end: nextEventTime });
      chosen.rtRemaining -= delta;
      time = nextEventTime;
      lastPid = chosen.id;

      if (chosen.rtRemaining === 0) {
        chosen.ct = time;
        completed.add(chosen.index);
        trace.push(`t=${time}: ${chosen.id} completes execution.`);
        lastPid = null;
      }
    }

    return finalizeResult('SRTF', procs, gantt, trace, totalIdleTime);
  }

  /**
   * 4. Priority Scheduling
   * @param {Object} options
   * @param {boolean} options.lowerIsHigher - true if smaller priority number means higher priority
   * @param {boolean} options.preemptive - false for non-preemptive (default), true for preemptive
   */
  function solvePriority(inputProcesses, options = {}) {
    const lowerIsHigher = options.lowerIsHigher !== undefined ? options.lowerIsHigher : true;
    const preemptive = Boolean(options.preemptive);
    const procs = normalizeProcesses(inputProcesses);
    const n = procs.length;
    const completed = new Set();
    const gantt = [];
    const trace = [];
    let time = 0;
    let totalIdleTime = 0;
    let lastPid = null;

    const comparePriority = (a, b) => {
      if (a.priority !== b.priority) {
        return lowerIsHigher ? a.priority - b.priority : b.priority - a.priority;
      }
      if (preemptive) {
        if (a.id === lastPid) return -1;
        if (b.id === lastPid) return 1;
      }
      return a.at - b.at || a.index - b.index;
    };

    while (completed.size < n) {
      const available = procs
        .filter((p) => !completed.has(p.index) && p.at <= time)
        .sort(comparePriority);

      if (available.length === 0) {
        const nextArrival = Math.min(
          ...procs.filter((p) => !completed.has(p.index)).map((p) => p.at)
        );
        gantt.push({ id: 'IDLE', start: time, end: nextArrival });
        trace.push(`t=${time} to ${nextArrival}: No process ready. CPU is idle.`);
        totalIdleTime += nextArrival - time;
        time = nextArrival;
        lastPid = null;
        continue;
      }

      const chosen = available[0];
      if (chosen.startTime === null) {
        chosen.startTime = time;
      }

      if (!preemptive) {
        const readyList = available.map((p) => `${p.id}(P=${p.priority})`).join(', ');
        const end = time + chosen.bt;
        gantt.push({ id: chosen.id, start: time, end });
        trace.push(
          `t=${time}: Ready=[${readyList}]. ${chosen.id} has highest priority (${chosen.priority}), runs until t=${end}.`
        );
        chosen.ct = end;
        completed.add(chosen.index);
        time = end;
      } else {
        if (lastPid !== chosen.id) {
          const readyList = available.map((p) => `${p.id}(P=${p.priority})`).join(', ');
          trace.push(
            `t=${time}: Ready=[${readyList}]. ${chosen.id} runs (priority=${chosen.priority}, rem=${chosen.rtRemaining}).`
          );
        }
        const futureArrivals = procs
          .filter((p) => !completed.has(p.index) && p.at > time)
          .map((p) => p.at);
        const nextEventTime =
          futureArrivals.length > 0
            ? Math.min(time + chosen.rtRemaining, Math.min(...futureArrivals))
            : time + chosen.rtRemaining;

        const delta = nextEventTime - time;
        gantt.push({ id: chosen.id, start: time, end: nextEventTime });
        chosen.rtRemaining -= delta;
        time = nextEventTime;
        lastPid = chosen.id;

        if (chosen.rtRemaining === 0) {
          chosen.ct = time;
          completed.add(chosen.index);
          trace.push(`t=${time}: ${chosen.id} completes execution.`);
          lastPid = null;
        }
      }
    }

    return finalizeResult('Priority', procs, gantt, trace, totalIdleTime);
  }

  /**
   * 5. Round Robin (RR) - Preemptive with Time Quantum
   */
  function solveRoundRobin(inputProcesses, quantum = 2) {
    const q = Math.max(1, Math.floor(Number(quantum) || 2));
    const procs = normalizeProcesses(inputProcesses);
    const sortedByAt = [...procs].sort((a, b) => a.at - b.at || a.index - b.index);
    const n = procs.length;
    const readyQueue = [];
    const gantt = [];
    const trace = [];
    let time = 0;
    let totalIdleTime = 0;
    let nextArrivalIdx = 0;
    let completedCount = 0;

    const enqueueArrivalsUpTo = (t) => {
      while (nextArrivalIdx < n && sortedByAt[nextArrivalIdx].at <= t) {
        readyQueue.push(sortedByAt[nextArrivalIdx]);
        nextArrivalIdx++;
      }
    };

    enqueueArrivalsUpTo(time);

    while (completedCount < n) {
      if (readyQueue.length === 0) {
        const nextAt = sortedByAt[nextArrivalIdx].at;
        gantt.push({ id: 'IDLE', start: time, end: nextAt });
        trace.push(`t=${time} to ${nextAt}: Ready queue empty. CPU is idle.`);
        totalIdleTime += nextAt - time;
        time = nextAt;
        enqueueArrivalsUpTo(time);
        continue;
      }

      const current = readyQueue.shift();
      if (current.startTime === null) {
        current.startTime = time;
      }

      const runTime = Math.min(q, current.rtRemaining);
      const end = time + runTime;
      gantt.push({ id: current.id, start: time, end });
      current.rtRemaining -= runTime;

      if (current.rtRemaining === 0) {
        trace.push(
          `t=${time}: ${current.id} runs for ${runTime} unit(s) and completes at t=${end}.`
        );
        current.ct = end;
        completedCount++;
        time = end;
        enqueueArrivalsUpTo(time);
      } else {
        trace.push(
          `t=${time}: ${current.id} runs for quantum ${runTime} (remaining=${current.rtRemaining}) until t=${end}, then moves to back of queue.`
        );
        time = end;
        // Standard RR: arrivals up to `time` enter queue before preempted process re-enters
        enqueueArrivalsUpTo(time);
        readyQueue.push(current);
      }
    }

    return finalizeResult('Round Robin', procs, gantt, trace, totalIdleTime);
  }

  const api = {
    solveFCFS,
    solveSJF,
    solveSRTF,
    solvePriority,
    solveRoundRobin,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.SchedulerEngine = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
