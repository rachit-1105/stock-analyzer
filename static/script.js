let chartInstance    = null;
let predChartInstance = null;
let globalData       = null;

function currencySymbol(symbol) {
  if (!symbol) return "$";
  const s = symbol.toUpperCase();
  if (s.endsWith(".BSE") || s.endsWith(".NSE")) return "₹";
  return "$";
}
let CUR = "$";

function quickSearch(symbol) {
  document.getElementById("searchInput").value = symbol;
  search();
}

document.getElementById("searchInput").addEventListener("keydown", e => {
  if (e.key === "Enter") search();
});

async function search() {
  const symbol = document.getElementById("searchInput").value.trim().toUpperCase();
  if (!symbol) return;

  const btn    = document.getElementById("searchBtn");
  const status = document.getElementById("status");
  const result = document.getElementById("result");

  btn.disabled = true;
  result.style.display = "none";
  status.style.display = "block";
  status.innerHTML = `<div class="loader"></div><p>Fetching data & running C algorithms + prediction model...</p>`;

  try {
    const res  = await fetch(`/api/stock?symbol=${symbol}`);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    globalData = data;
    CUR = currencySymbol(symbol);
    renderResult(data, 30);
    status.style.display = "none";
    result.style.display = "block";
  } catch (err) {
    status.innerHTML = `<p style="color:#f85149">Error: ${err.message}</p>`;
  } finally {
    btn.disabled = false;
  }
}

function setRange(days, el) {
  document.querySelectorAll(".range-btn").forEach(b => b.classList.remove("active"));
  el.classList.add("active");
  if (!globalData) return;
  renderResult(globalData, days);
}

function recomputeAlgo(prices) {
  const n = prices.length;
  let minPrice = prices[0], minIdx = 0;
  let bestProfit = 0, buyDay = 0, sellDay = 0;
  for (let i = 1; i < n; i++) {
    if (prices[i] - minPrice > bestProfit) {
      bestProfit = prices[i] - minPrice;
      buyDay = minIdx; sellDay = i;
    }
    if (prices[i] < minPrice) { minPrice = prices[i]; minIdx = i; }
  }
  let multiProfit = 0;
  for (let i = 1; i < n; i++) {
    if (prices[i] > prices[i-1]) multiProfit += prices[i] - prices[i-1];
  }
  const lowest  = Math.min(...prices);
  const highest = Math.max(...prices);
  const trend   = prices[n-1] >= prices[0] ? "Bullish" : "Bearish";
  return { maxProfit: bestProfit, buyDay, sellDay, buyPrice: prices[buyDay], sellPrice: prices[sellDay], multiProfit, lowest, highest, trend };
}

function fmt(val) { return Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function renderResult(d, rangeDays) {
  const prices = d.prices.slice(-rangeDays);
  const n = prices.length;
  const labels = prices.map((_, i) => `Day ${i + 1}`);
  const algo = recomputeAlgo(prices);
  const change = prices[n-1] - prices[0];
  const changePct = ((change / prices[0]) * 100).toFixed(2);
  const isUp = change >= 0;
  const holdDays = algo.sellDay - algo.buyDay;
  let upMoves = 0;
  for (let i = 1; i < n; i++) { if (prices[i] > prices[i-1]) upMoves++; }

  const pred = d.prediction || {};
  const signalClass = `signal-${pred.signal || 'NEUTRAL'}`;

  // ── Prediction horizon cards ──
  function horizonCard(label, data, lastPrice) {
    if (!data) return '';
    const diff = data.price - lastPrice;
    const pct  = ((diff / lastPrice) * 100).toFixed(2);
    const dir  = diff >= 0 ? 'up' : 'down';
    const arrow = diff >= 0 ? '▲' : '▼';
    return `
      <div class="pred-card">
        <div class="pred-horizon">${label}</div>
        <div class="pred-price">${CUR}${fmt(data.price)}</div>
        <div class="pred-change ${dir}">${arrow} ${Math.abs(pct)}%</div>
        <div class="pred-band">Range: <span>${CUR}${fmt(data.low)} – ${CUR}${fmt(data.high)}</span></div>
      </div>`;
  }

  document.getElementById("result").innerHTML = `
    <div class="stock-header">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <span class="stock-symbol">${d.symbol}</span>
        <span class="stock-price">${CUR}${fmt(prices[n-1])}</span>
        <span class="stock-change ${isUp ? 'up' : 'down'}">
          ${isUp ? '▲' : '▼'} ${fmt(Math.abs(change))} (${Math.abs(changePct)}%)
        </span>
        <span style="font-size:12px;color:#484f58;">Last ${n} days</span>
      </div>
      <div class="range-switcher">
        <button class="range-btn ${rangeDays===7?'active':''}"  onclick="setRange(7,this)">7D</button>
        <button class="range-btn ${rangeDays===14?'active':''}" onclick="setRange(14,this)">14D</button>
        <button class="range-btn ${rangeDays===30?'active':''}" onclick="setRange(30,this)">30D</button>
      </div>
    </div>

    <div class="chart-card">
      <div class="chart-title">Historical Price — Last ${n} Days</div>
      <div class="chart-wrap"><canvas id="priceChart"></canvas></div>
    </div>

    <div class="algo-grid">
      <div class="algo-card">
        <span class="algo-tag tag-dp">Dynamic Programming</span>
        <div class="algo-title">Best single trade</div>
        <div class="algo-value">+${CUR}${fmt(algo.maxProfit)}</div>
        <div class="algo-sub">
          Buy <span class="highlight">Day ${algo.buyDay+1}</span> at ${CUR}${fmt(algo.buyPrice)}<br>
          Sell <span class="highlight">Day ${algo.sellDay+1}</span> at ${CUR}${fmt(algo.sellPrice)}
          <span class="algo-explain">Scanned all ${n} days to find the single buy-sell pair with maximum return. Optimal hold: ${holdDays} day${holdDays!==1?'s':''}.</span>
        </div>
      </div>

      <div class="algo-card">
        <span class="algo-tag tag-greedy">Greedy</span>
        <div class="algo-title">Max profit (unlimited trades)</div>
        <div class="algo-value">+${CUR}${fmt(algo.multiProfit)}</div>
        <div class="algo-sub">
          Buy every dip, sell every peak.<br>
          Sum of all positive day-to-day gains.
          <span class="algo-explain">Captured ${upMoves} of ${n-1} day-to-day gains — never holds through a loss.</span>
        </div>
      </div>

      <div class="algo-card">
        <span class="algo-tag tag-dc">Divide &amp; Conquer</span>
        <div class="algo-title">Price range (Merge Sort)</div>
        <div class="algo-value" style="color:${algo.trend==='Bullish'?'#00d09c':'#f85149'}">${algo.trend}</div>
        <div class="algo-sub">
          Lowest: <span class="highlight">${CUR}${fmt(algo.lowest)}</span><br>
          Highest: <span class="highlight">${CUR}${fmt(algo.highest)}</span>
          <span class="algo-explain">${CUR}${fmt(algo.highest-algo.lowest)} range over ${n} days. Price ended ${algo.trend==='Bullish'?'higher':'lower'} than it started.</span>
        </div>
      </div>
    </div>

    <!-- ── PREDICTION SECTION ── -->
    <div class="section-divider">
      <div class="section-divider-line"></div>
      <div class="section-divider-label">🔮 AI Price Predictor</div>
      <div class="section-divider-line"></div>
    </div>

    <div style="display:flex;align-items:center;gap:14px;margin-bottom:18px;flex-wrap:wrap;">
      <span class="signal-badge ${signalClass}">${pred.signal === 'BULLISH' ? '▲' : pred.signal === 'BEARISH' ? '▼' : '●'} ${pred.signal || 'N/A'} Outlook</span>
      <span style="font-size:13px;color:#6e7681;">
        Projected change over 1 month:
        <strong style="color:${(pred.changePercent||0)>=0?'#00d09c':'#f85149'}">
          ${(pred.changePercent||0)>=0?'+':''}${pred.changePercent||0}%
        </strong>
      </span>
    </div>

    <div class="pred-horizon-grid">
      ${horizonCard('1 Week (Day 7)', pred.week1, pred.lastPrice)}
      ${horizonCard('2 Weeks (Day 14)', pred.week2, pred.lastPrice)}
      ${horizonCard('1 Month (Day 30)', pred.month1, pred.lastPrice)}
    </div>

    <div class="pred-chart-card">
      <div class="chart-title">30-Day Price Forecast with Confidence Band</div>
      <div class="pred-chart-wrap"><canvas id="predChart"></canvas></div>
      <div class="pred-meta">
        <div class="pred-meta-item"><strong>Model:</strong> Linear Regression + 14-day EMA (60/40 blend)</div>
        <div class="pred-meta-item"><strong>Daily Volatility:</strong> ${pred.dailyVolatility||0}%</div>
        <div class="pred-meta-item"><strong>Trend Slope:</strong> ${pred.slope||0} per day</div>
      </div>
    </div>

    <div class="disclaimer">
      ⚠️ Predictions are generated by a statistical model for educational purposes only.<br>
      They do not constitute financial advice. Past performance is not indicative of future results.
    </div>
  `;

  drawChart(labels, prices, algo.buyDay, algo.sellDay);
  if (pred.predictions) drawPredChart(pred);
}

function drawChart(labels, prices, buyDay, sellDay) {
  if (chartInstance) chartInstance.destroy();

  const pointColors = prices.map((_, i) => {
    if (i === buyDay)  return '#00d09c';
    if (i === sellDay) return '#f85149';
    return 'transparent';
  });
  const pointRadius = prices.map((_, i) => (i===buyDay||i===sellDay) ? 7 : 0);

  const ctx = document.getElementById("priceChart").getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 260);
  gradient.addColorStop(0, 'rgba(0,208,156,0.15)');
  gradient.addColorStop(1, 'rgba(0,208,156,0)');

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: prices,
        borderColor: '#00d09c',
        borderWidth: 2,
        backgroundColor: gradient,
        fill: true,
        tension: 0.3,
        pointBackgroundColor: pointColors,
        pointBorderColor: pointColors,
        pointRadius: pointRadius,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: '#58a6ff',
        pointHoverBorderColor: '#0d1117',
        pointHoverBorderWidth: 2,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1c2128',
          borderColor: '#30363d',
          borderWidth: 1,
          titleColor: '#8b949e',
          bodyColor: '#e6edf3',
          padding: 12,
          callbacks: {
            title: ctx => ctx[0].label,
            label: ctx => {
              const i = ctx.dataIndex;
              let label = `  ${CUR}${fmt(ctx.parsed.y)}`;
              if (i === buyDay)  label += '   ← BUY';
              if (i === sellDay) label += '   ← SELL';
              return label;
            },
            afterLabel: ctx => {
              const i = ctx.dataIndex;
              const prices = ctx.chart.data.datasets[0].data;
              if (i > 0) {
                const diff = prices[i] - prices[i-1];
                return `  ${diff>=0?'+':''}${CUR}${fmt(diff)} vs prev`;
              }
              return '';
            }
          }
        }
      },
      scales: {
        x: { ticks: { color: '#484f58', font: { size: 11 }, maxTicksLimit: 10 }, grid: { color: '#21262d' } },
        y: { ticks: { color: '#484f58', font: { size: 11 }, callback: v => CUR+fmt(v) }, grid: { color: '#21262d' } }
      }
    }
  });
}

function drawPredChart(pred) {
  if (predChartInstance) predChartInstance.destroy();

  const preds = pred.predictions;
  const labels = preds.map(p => `Day +${p.day}`);
  const midLine = preds.map(p => p.price);
  const highBand = preds.map(p => p.high);
  const lowBand  = preds.map(p => p.low);

  const ctx = document.getElementById("predChart").getContext("2d");
  const gradPurple = ctx.createLinearGradient(0, 0, 0, 240);
  gradPurple.addColorStop(0, 'rgba(188,140,255,0.12)');
  gradPurple.addColorStop(1, 'rgba(188,140,255,0)');

  predChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'High (confidence band)',
          data: highBand,
          borderColor: 'rgba(188,140,255,0.25)',
          borderWidth: 1,
          borderDash: [4, 4],
          backgroundColor: 'transparent',
          fill: false,
          tension: 0.3,
          pointRadius: 0,
        },
        {
          label: 'Predicted Price',
          data: midLine,
          borderColor: '#bc8cff',
          borderWidth: 2.5,
          backgroundColor: gradPurple,
          fill: '-1',
          tension: 0.3,
          pointRadius: preds.map((_, i) => (i===6||i===13||i===29) ? 6 : 0),
          pointBackgroundColor: '#bc8cff',
          pointBorderColor: '#0d1117',
          pointBorderWidth: 2,
        },
        {
          label: 'Low (confidence band)',
          data: lowBand,
          borderColor: 'rgba(188,140,255,0.25)',
          borderWidth: 1,
          borderDash: [4, 4],
          backgroundColor: 'rgba(188,140,255,0.06)',
          fill: '-1',
          tension: 0.3,
          pointRadius: 0,
        },
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1c2128',
          borderColor: '#30363d',
          borderWidth: 1,
          titleColor: '#8b949e',
          bodyColor: '#e6edf3',
          padding: 12,
          filter: item => item.datasetIndex === 1,  // only show mid line tooltip
          callbacks: {
            title: ctx => {
              const i = ctx[0].dataIndex;
              const milestones = { 6: ' ← 1 Week', 13: ' ← 2 Weeks', 29: ' ← 1 Month' };
              return ctx[0].label + (milestones[i] || '');
            },
            label: ctx => `  Predicted: ${CUR}${fmt(ctx.parsed.y)}`,
            afterLabel: ctx => {
              const i = ctx.dataIndex;
              return `  Range: ${CUR}${fmt(lowBand[i])} – ${CUR}${fmt(highBand[i])}`;
            }
          }
        },
        annotation: {}
      },
      scales: {
        x: { ticks: { color: '#484f58', font: { size: 11 }, maxTicksLimit: 8 }, grid: { color: '#21262d' } },
        y: { ticks: { color: '#484f58', font: { size: 11 }, callback: v => CUR+fmt(v) }, grid: { color: '#21262d' } }
      }
    }
  });
}
