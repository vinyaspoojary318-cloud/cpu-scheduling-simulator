(function () {
  'use strict';

  const {
    solveFCFS,
    solveSJF,
    solveSRTF,
    solvePriority,
    solveRoundRobin,
  } = window.SchedulerEngine;

  // Classic, readable colors (high contrast, print-friendly)
  const PROCESS_COLORS = [
    { bg: '#dbeafe', text: '#1e3a8a' }, // Blue
    { bg: '#dcfce7', text: '#14532d' }, // Green
    { bg: '#fef3c7', text: '#78350f' }, // Amber
    { bg: '#fee2e2', text: '#7f1d1d' }, // Red
    { bg: '#ccfbf1', text: '#134e4a' }, // Teal
    { bg: '#e0e7ff', text: '#312e81' }, // Indigo
    { bg: '#fce7f3', text: '#831843' }, // Rose
    { bg: '#f3e8ff', text: '#581c87' }, // Purple
  ];

  const ALGO_META = {
    FCFS: {
      title: 'First-Come, First-Served (FCFS)',
      badge: 'Non-Preemptive',
      description:
        'Processes are executed strictly in the order they arrive in the ready queue (smallest Arrival Time first). Once a process starts, it runs until completion. Simple to implement, but can cause the "convoy effect" when a long process delays shorter ones.',
    },
    SJF: {
      title: 'Shortest Job First (SJF)',
      badge: 'Non-Preemptive',
      description:
        'Among all processes that have arrived so far, the CPU selects the one with the smallest Burst Time (BT). It gives the minimum average waiting time among non-preemptive algorithms, though long processes may wait if short jobs keep arriving.',
    },
    SRTF: {
      title: 'Shortest Remaining Time First (SRTF)',
      badge: 'Preemptive',
      description:
        'The preemptive version of SJF. Whenever a new process arrives, its Burst Time is compared with the remaining time of the currently running process. If the new process has a shorter remaining time, the CPU switches to it immediately.',
    },
    PRIORITY: {
      title: 'Priority Scheduling',
      badge: 'Non-Preemptive',
      description:
        'Each process is assigned a priority. The CPU is allocated to the arrived process with the highest priority. Ties are broken by Arrival Time (FCFS). You can switch between "Lower number = Higher priority" (standard textbook convention) or "Higher number = Higher priority", and toggle Preemptive mode.',
    },
    RR: {
      title: 'Round Robin (RR)',
      badge: 'Preemptive',
      description:
        'Designed for time-sharing systems. Each process gets a fixed CPU time slice called the Time Quantum (q). If a process does not finish within q units, it is preempted and placed at the back of the FIFO ready queue. Newly arrived processes at the same time enter the queue first.',
    },
  };

  const DEFAULT_PROCESSES = [
    { id: 'P1', at: 0, bt: 8, priority: 3 },
    { id: 'P2', at: 1, bt: 4, priority: 1 },
    { id: 'P3', at: 2, bt: 9, priority: 4 },
    { id: 'P4', at: 3, bt: 5, priority: 2 },
  ];

  // State
  let processes = DEFAULT_PROCESSES.map((p) => ({ ...p }));
  let activeAlgo = 'FCFS';

  // DOM Elements
  const processInputBody = document.getElementById('processInputBody');
  const btnAddProcess = document.getElementById('btnAddProcess');
  const btnExample = document.getElementById('btnExample');
  const btnClear = document.getElementById('btnClear');
  const btnRun = document.getElementById('btnRun');
  const btnPrint = document.getElementById('btnPrint');
  const inputError = document.getElementById('inputError');

  const algoTabs = document.querySelectorAll('.algo-tab');
  const algoOptionsBar = document.getElementById('algoOptionsBar');
  const rrOptions = document.getElementById('rrOptions');
  const priorityOptions = document.getElementById('priorityOptions');
  const timeQuantumInput = document.getElementById('timeQuantum');
  const priorityOrderSelect = document.getElementById('priorityOrder');
  const priorityPreemptiveCheckbox = document.getElementById('priorityPreemptive');

  const singleAlgoView = document.getElementById('singleAlgoView');
  const compareAllView = document.getElementById('compareAllView');
  const printAlgoTitle = document.getElementById('printAlgoTitle');

  const algoTitle = document.getElementById('algoTitle');
  const algoBadge = document.getElementById('algoBadge');
  const algoDescription = document.getElementById('algoDescription');

  const metricAvgTat = document.getElementById('metricAvgTat');
  const metricAvgWt = document.getElementById('metricAvgWt');
  const metricAvgRt = document.getElementById('metricAvgRt');
  const metricCpuUtil = document.getElementById('metricCpuUtil');
  const metricThroughput = document.getElementById('metricThroughput');

  const ganttContainer = document.getElementById('ganttContainer');
  const outputTableBody = document.getElementById('outputTableBody');
  const traceList = document.getElementById('traceList');

  const compareQuantumLabel = document.getElementById('compareQuantumLabel');
  const compareTableBody = document.getElementById('compareTableBody');
  const compareGanttList = document.getElementById('compareGanttList');

  function getProcessColor(id) {
    if (id === 'IDLE') return null;
    const idx = processes.findIndex((p) => p.id === id);
    const colorIdx = (idx >= 0 ? idx : 0) % PROCESS_COLORS.length;
    return PROCESS_COLORS[colorIdx];
  }

  function renderInputTable() {
    processInputBody.innerHTML = '';
    processes.forEach((proc, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><input type="text" class="inp-id" data-idx="${idx}" value="${escapeHtml(proc.id)}" maxlength="8" /></td>
        <td><input type="number" class="inp-at" data-idx="${idx}" value="${proc.at}" min="0" step="1" /></td>
        <td><input type="number" class="inp-bt" data-idx="${idx}" value="${proc.bt}" min="1" step="1" /></td>
        <td><input type="number" class="inp-prio" data-idx="${idx}" value="${proc.priority}" min="0" step="1" /></td>
        <td>
          <button type="button" class="btn-icon-remove" data-idx="${idx}" title="Remove process" ${processes.length <= 1 ? 'disabled' : ''}>&times;</button>
        </td>
      `;
      processInputBody.appendChild(tr);
    });
  }

  function validateInputs() {
    if (processes.length === 0) {
      return 'Please add at least one process.';
    }
    const seenIds = new Set();
    for (let i = 0; i < processes.length; i++) {
      const p = processes[i];
      const id = String(p.id).trim();
      if (!id) return `Row ${i + 1}: Process name cannot be empty.`;
      if (seenIds.has(id)) return `Duplicate process name "${id}". Use unique names.`;
      seenIds.add(id);

      if (!Number.isFinite(p.at) || p.at < 0) {
        return `${id}: Arrival Time (AT) must be 0 or greater.`;
      }
      if (!Number.isFinite(p.bt) || p.bt <= 0) {
        return `${id}: Burst Time (BT) must be greater than 0.`;
      }
      if (!Number.isFinite(p.priority) || p.priority < 0) {
        return `${id}: Priority must be 0 or greater.`;
      }
    }
    const q = Number(timeQuantumInput.value);
    if (!Number.isFinite(q) || q < 1) {
      return 'Round Robin Time Quantum (q) must be at least 1.';
    }
    return null;
  }

  function updateOptionsBarVisibility() {
    const showRR = activeAlgo === 'RR' || activeAlgo === 'COMPARE';
    const showPriority = activeAlgo === 'PRIORITY' || activeAlgo === 'COMPARE';

    rrOptions.hidden = !showRR;
    priorityOptions.hidden = !showPriority;
    algoOptionsBar.hidden = !showRR && !showPriority;
  }

  function runSimulation() {
    const err = validateInputs();
    if (err) {
      inputError.textContent = err;
      inputError.hidden = false;
      return;
    }
    inputError.hidden = true;

    const q = Math.max(1, Math.floor(Number(timeQuantumInput.value) || 4));
    const lowerIsHigher = priorityOrderSelect.value === 'lower';
    const prioPreemptive = priorityPreemptiveCheckbox.checked;

    if (activeAlgo === 'COMPARE') {
      singleAlgoView.hidden = true;
      compareAllView.hidden = false;
      printAlgoTitle.textContent = 'CPU Scheduling — All 5 Algorithms Comparison Report';
      compareQuantumLabel.textContent = String(q);
      renderComparison(q, lowerIsHigher, prioPreemptive);
      return;
    }

    singleAlgoView.hidden = false;
    compareAllView.hidden = true;

    let result;
    const meta = { ...ALGO_META[activeAlgo] };
    if (activeAlgo === 'PRIORITY') {
      meta.badge = prioPreemptive ? 'Preemptive' : 'Non-Preemptive';
    }

    switch (activeAlgo) {
      case 'FCFS':
        result = solveFCFS(processes);
        break;
      case 'SJF':
        result = solveSJF(processes);
        break;
      case 'SRTF':
        result = solveSRTF(processes);
        break;
      case 'PRIORITY':
        result = solvePriority(processes, { lowerIsHigher, preemptive: prioPreemptive });
        break;
      case 'RR':
        result = solveRoundRobin(processes, q);
        break;
    }

    printAlgoTitle.textContent = `${meta.title} — Simulation Report`;
    renderSingleResult(meta, result);
  }

  function renderSingleResult(meta, result) {
    algoTitle.textContent = meta.title;
    algoBadge.textContent = meta.badge;
    algoDescription.textContent = meta.description;

    const m = result.metrics;
    metricAvgTat.textContent = m.avgTat.toFixed(2);
    metricAvgWt.textContent = m.avgWt.toFixed(2);
    metricAvgRt.textContent = m.avgRt.toFixed(2);
    metricCpuUtil.textContent = `${m.cpuUtilization.toFixed(1)}%`;
    metricThroughput.textContent = `${m.throughput.toFixed(3)} /unit`;

    renderGanttChart(ganttContainer, result.gantt, m.totalTime);

    outputTableBody.innerHTML = '';
    for (const p of result.processes) {
      const color = getProcessColor(p.id);
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><span class="pid-dot" style="background:${color.bg};border:1px solid ${color.text}"></span><strong>${escapeHtml(p.id)}</strong></td>
        <td>${p.at}</td>
        <td>${p.bt}</td>
        <td class="prio-col">${p.priority}</td>
        <td><strong>${p.ct}</strong></td>
        <td>${p.tat}</td>
        <td>${p.wt}</td>
        <td>${p.rt}</td>
      `;
      outputTableBody.appendChild(tr);
    }

    traceList.innerHTML = '';
    for (const step of result.trace) {
      const li = document.createElement('li');
      li.textContent = step;
      traceList.appendChild(li);
    }
  }

  function renderGanttChart(container, gantt, totalTime) {
    container.innerHTML = '';
    if (!gantt || gantt.length === 0 || totalTime <= 0) {
      container.textContent = 'No timeline to display.';
      return;
    }

    const track = document.createElement('div');
    track.className = 'gantt-track';

    const timeline = document.createElement('div');
    timeline.className = 'gantt-timeline';

    gantt.forEach((block, idx) => {
      const duration = block.end - block.start;
      const pct = (duration / totalTime) * 100;

      const div = document.createElement('div');
      div.className = block.id === 'IDLE' ? 'gantt-block idle' : 'gantt-block';
      div.style.flex = `${duration} 0 ${Math.max(pct, 3)}%`;
      div.title = `${block.id}: t=${block.start} to t=${block.end} (duration ${duration})`;

      if (block.id !== 'IDLE') {
        const color = getProcessColor(block.id);
        div.style.backgroundColor = color.bg;
        div.style.color = color.text;
      }
      div.textContent = block.id;
      track.appendChild(div);

      const timeCell = document.createElement('div');
      timeCell.className = 'gantt-time-cell';
      timeCell.style.flex = `${duration} 0 ${Math.max(pct, 3)}%`;

      const startSpan = document.createElement('span');
      startSpan.className = 'gantt-time-start';
      startSpan.textContent = block.start;
      timeCell.appendChild(startSpan);

      if (idx === gantt.length - 1) {
        const endSpan = document.createElement('span');
        endSpan.className = 'gantt-time-end';
        endSpan.textContent = block.end;
        timeCell.appendChild(endSpan);
      }

      timeline.appendChild(timeCell);
    });

    container.appendChild(track);
    container.appendChild(timeline);
  }

  function renderComparison(q, lowerIsHigher, prioPreemptive) {
    const runs = [
      { key: 'FCFS', name: 'FCFS', type: 'Non-Preemptive', res: solveFCFS(processes) },
      { key: 'SJF', name: 'SJF', type: 'Non-Preemptive', res: solveSJF(processes) },
      { key: 'SRTF', name: 'SRTF', type: 'Preemptive', res: solveSRTF(processes) },
      {
        key: 'PRIORITY',
        name: 'Priority',
        type: prioPreemptive ? 'Preemptive' : 'Non-Preemptive',
        res: solvePriority(processes, { lowerIsHigher, preemptive: prioPreemptive }),
      },
      { key: 'RR', name: `Round Robin (q=${q})`, type: 'Preemptive', res: solveRoundRobin(processes, q) },
    ];

    const minWt = Math.min(...runs.map((r) => r.res.metrics.avgWt));

    compareTableBody.innerHTML = '';
    compareGanttList.innerHTML = '';

    for (const r of runs) {
      const m = r.res.metrics;
      const isBest = Math.abs(m.avgWt - minWt) < 1e-9;

      const tr = document.createElement('tr');
      if (isBest) tr.className = 'best-row';
      tr.innerHTML = `
        <td><strong>${escapeHtml(r.name)}</strong>${isBest ? '<span class="best-badge">Lowest Avg WT</span>' : ''}</td>
        <td>${r.type}</td>
        <td>${m.avgTat.toFixed(2)}</td>
        <td><strong>${m.avgWt.toFixed(2)}</strong></td>
        <td>${m.avgRt.toFixed(2)}</td>
        <td>${m.cpuUtilization.toFixed(1)}%</td>
        <td>${m.totalTime}</td>
      `;
      compareTableBody.appendChild(tr);

      const gItem = document.createElement('div');
      gItem.className = 'compare-gantt-item';
      const title = document.createElement('h4');
      title.textContent = `${r.name} — Avg WT: ${m.avgWt.toFixed(2)}, Avg TAT: ${m.avgTat.toFixed(2)}`;
      const gBox = document.createElement('div');
      gBox.className = 'gantt-container';
      renderGanttChart(gBox, r.res.gantt, m.totalTime);
      gItem.appendChild(title);
      gItem.appendChild(gBox);
      compareGanttList.appendChild(gItem);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Event Listeners
  processInputBody.addEventListener('input', (e) => {
    const idx = Number(e.target.dataset.idx);
    if (Number.isNaN(idx) || !processes[idx]) return;

    if (e.target.classList.contains('inp-id')) {
      processes[idx].id = e.target.value;
    } else if (e.target.classList.contains('inp-at')) {
      processes[idx].at = Number(e.target.value);
    } else if (e.target.classList.contains('inp-bt')) {
      processes[idx].bt = Number(e.target.value);
    } else if (e.target.classList.contains('inp-prio')) {
      processes[idx].priority = Number(e.target.value);
    }
    runSimulation();
  });

  processInputBody.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-icon-remove');
    if (!btn || processes.length <= 1) return;
    const idx = Number(btn.dataset.idx);
    processes.splice(idx, 1);
    renderInputTable();
    runSimulation();
  });

  btnAddProcess.addEventListener('click', () => {
    const nextNum = processes.length + 1;
    let candidate = `P${nextNum}`;
    let suffix = nextNum;
    while (processes.some((p) => p.id === candidate)) {
      suffix++;
      candidate = `P${suffix}`;
    }
    const lastAt = processes.length > 0 ? processes[processes.length - 1].at : 0;
    processes.push({ id: candidate, at: lastAt + 1, bt: 4, priority: 1 });
    renderInputTable();
    runSimulation();
  });

  btnExample.addEventListener('click', () => {
    processes = DEFAULT_PROCESSES.map((p) => ({ ...p }));
    timeQuantumInput.value = 4;
    renderInputTable();
    runSimulation();
  });

  btnClear.addEventListener('click', () => {
    processes = [{ id: 'P1', at: 0, bt: 4, priority: 1 }];
    renderInputTable();
    runSimulation();
  });

  btnRun.addEventListener('click', runSimulation);
  btnPrint.addEventListener('click', () => window.print());

  algoTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      algoTabs.forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      activeAlgo = tab.dataset.algo;
      updateOptionsBarVisibility();
      runSimulation();
    });
  });

  timeQuantumInput.addEventListener('input', runSimulation);
  priorityOrderSelect.addEventListener('change', runSimulation);
  priorityPreemptiveCheckbox.addEventListener('change', runSimulation);

  // Initial render
  renderInputTable();
  updateOptionsBarVisibility();
  runSimulation();
})();
