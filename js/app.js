/**
 * app.js
 * Main application controller - 2 subsystem architecture
 * System 1: Tổng hợp (Summary) 
 * System 2: Dưới 1 triệu (Under 1M) - by load component
 * System 3: Trên 1 triệu (Over 1M) - by customer
 */

const App = {
  data: null,
  analysisResults: null,
  activeSystem: 'summary',
  renderedSystems: new Set(),
  renderedSubTabs: {},

  /**
   * Initialize the application
   */
  async init() {
    this.setupSystemTabs();
    this.setupSubTabs();
    this.setupUpload();
    this.setupThemeToggle();
    
    // Try loading default data
    try {
      this.data = DataParser.parseDefaultData();
      this.onDataLoaded();
    } catch (e) {
      console.log('No default data, waiting for upload');
    }
  },

  // ═══════════════════════════════════════════
  // THEME TOGGLE
  // ═══════════════════════════════════════════

  setupThemeToggle() {
    const toggle = document.getElementById('theme-toggle');
    const saved = localStorage.getItem('theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    
    if (toggle) {
      toggle.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('theme', next);
        // Update chart colors
        this.updateChartTheme(next);
      });
    }
  },

  updateChartTheme(theme) {
    const textColor = theme === 'light' ? '#475569' : '#94A3B8';
    const gridColor = theme === 'light' ? 'rgba(0,0,0,0.06)' : 'rgba(148,163,184,0.1)';
    // Update all existing Chart instances
    Object.values(Charts.instances || {}).forEach(chart => {
      if (chart && chart.options) {
        if (chart.options.scales?.x) {
          chart.options.scales.x.ticks.color = textColor;
          chart.options.scales.x.grid.color = gridColor;
        }
        if (chart.options.scales?.y) {
          chart.options.scales.y.ticks.color = textColor;
          chart.options.scales.y.grid.color = gridColor;
        }
        if (chart.options.plugins?.legend?.labels) {
          chart.options.plugins.legend.labels.color = textColor;
        }
        chart.update('none');
      }
    });
  },

  // ═══════════════════════════════════════════
  // PROGRESS BAR
  // ═══════════════════════════════════════════

  showProgress(title, subtitle) {
    const overlay = document.getElementById('progress-overlay');
    if (overlay) overlay.classList.add('active');
    if (title) document.getElementById('progress-title').textContent = title;
    if (subtitle) document.getElementById('progress-subtitle').textContent = subtitle;
    this.updateProgress(0, 'Đang khởi tạo...');
  },

  updateProgress(pct, detail) {
    const fill = document.getElementById('progress-bar-fill');
    const text = document.getElementById('progress-text');
    const det = document.getElementById('progress-detail');
    if (fill) fill.style.width = `${Math.min(100, pct)}%`;
    if (text) text.textContent = `${Math.round(pct)}%`;
    if (det) det.textContent = detail || '';
  },

  hideProgress() {
    const overlay = document.getElementById('progress-overlay');
    if (overlay) overlay.classList.remove('active');
  },

  // ═══════════════════════════════════════════
  // TAB NAVIGATION
  // ═══════════════════════════════════════════

  setupSystemTabs() {
    document.querySelectorAll('.system-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchSystem(btn.dataset.system);
      });
    });
  },

  switchSystem(systemId) {
    this.activeSystem = systemId;

    // Update system tab buttons
    document.querySelectorAll('.system-tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.system === systemId);
    });

    // Update system panels
    document.querySelectorAll('.system-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === `system-${systemId}`);
    });

    // Render system content if needed
    if (this.data && !this.renderedSystems.has(systemId)) {
      this.renderSystemContent(systemId);
      this.renderedSystems.add(systemId);
    }
  },

  setupSubTabs() {
    document.querySelectorAll('.sub-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const system = btn.dataset.system;
        const subtab = btn.dataset.subtab;
        this.switchSubTab(system, subtab);
      });
    });
  },

  switchSubTab(system, subtab) {
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';

    // Update sub-tab buttons for this system
    document.querySelectorAll(`.sub-tab-btn[data-system="${system}"]`).forEach(btn => {
      btn.classList.toggle('active', btn.dataset.subtab === subtab);
    });

    // Update sub-panels
    const panelIds = ['overview', 'decomposition', 'forecast', 'evaluation', 'models', 'components'];
    panelIds.forEach(id => {
      const panel = document.getElementById(`${prefix}-panel-${id}`);
      if (panel) panel.classList.toggle('active', id === subtab);
    });

    // Render sub-tab content if needed — defer to allow browser reflow after display:block
    const tabKey = `${system}-${subtab}`;
    if (this.data && !this.renderedSubTabs[tabKey]) {
      setTimeout(() => {
        this.renderSubTabContent(system, subtab);
        this.renderedSubTabs[tabKey] = true;
      }, 50);
    }
  },

  // ═══════════════════════════════════════════
  // UPLOAD / DOWNLOAD
  // ═══════════════════════════════════════════

  setupUpload() {
    // Under 1M upload
    this.setupSystemUpload('under1m');
    // Over 1M upload
    this.setupSystemUpload('over1m');
  },

  setupSystemUpload(system) {
    const fileInput = document.getElementById(`file-input-${system}`);
    const uploadBtn = document.getElementById(`btn-upload-${system}`);
    const downloadBtn = document.getElementById(`btn-download-${system}`);
    const recalcBtn = document.getElementById(`btn-recalc-${system}`);

    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) this.handleSystemUpload(system, e.target.files[0]);
      });
    }

    if (downloadBtn) {
      downloadBtn.addEventListener('click', () => this.downloadSystemTemplate(system));
    }

    if (recalcBtn) {
      recalcBtn.addEventListener('click', () => this.recalculate());
    }
  },

  downloadSystemTemplate(system) {
    if (!this.data) {
      this.showNotification('⚠️', 'Chưa có dữ liệu để tạo biểu mẫu', 'error');
      return;
    }
    try {
      const result = DataParser.generateSystemTemplate(this.data, system);
      this.showNotification(
        `✅ Đã tải biểu mẫu: ${result.fileName}`,
        `Nhập dữ liệu tháng mới, sau đó upload lại.`,
        'success'
      );
    } catch (err) {
      this.showNotification('❌ Lỗi', err.message, 'error');
    }
  },

  async handleSystemUpload(system, file) {
    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      this.showNotification('❌ Lỗi định dạng', 'Vui lòng chọn file Excel (.xlsx)', 'error');
      return;
    }

    this.showLoading(`Đang đọc file ${system === 'under1m' ? 'dưới 1 triệu' : 'trên 1 triệu'}...`);
    try {
      if (system === 'under1m') {
        this.data = await DataParser.parseExcelFile(file);
      } else {
        // For over1m: parse customer-level data and merge
        const over1mData = await DataParser.parseOver1mCustomerFile(file);
        if (this.data) {
          DataParser.mergeOver1mData(this.data, over1mData);
        }
      }

      // Show recalculate button
      const recalcBtn = document.getElementById(`btn-recalc-${system}`);
      if (recalcBtn) recalcBtn.classList.remove('hidden');

      // Update status
      const infoEl = document.getElementById(`${system}-data-info`);
      if (infoEl) infoEl.textContent = `Đã cập nhật: ${file.name}`;

      this.showNotification(
        `✅ Đã cập nhật: ${file.name}`,
        `Nhấn "🔄 Tính toán" để chạy lại dự báo.`,
        'success'
      );
    } catch (err) {
      this.showNotification('❌ Lỗi đọc file', err.message, 'error');
    } finally {
      this.hideLoading();
    }
  },

  recalculate() {
    if (!this.data) return;

    this.showLoading('Đang tính toán lại dự báo...');
    
    setTimeout(() => {
      try {
        Charts.destroyAll();
        this.runAnalysis();
        this.renderedSystems = new Set();
        this.renderedSubTabs = {};

        // Re-render active system
        this.renderSystemContent(this.activeSystem);
        this.renderedSystems.add(this.activeSystem);
        this.updateHeader();

        const lastParsed = this.data.parsedMonths[this.data.parsedMonths.length - 1];
        const nextMonth = lastParsed.month === 12 ? 1 : lastParsed.month + 1;
        const nextYear = lastParsed.month === 12 ? lastParsed.year + 1 : lastParsed.year;
        const fcTotal = this.analysisResults.total.forecast?.[0]?.forecast || 0;
        this.showNotification(
          `✅ Tính toán hoàn tất`,
          `Dự báo tháng ${nextMonth}/${nextYear}: ${Math.round(fcTotal).toLocaleString('vi-VN')} kWh`,
          'success'
        );
      } catch (err) {
        this.showNotification('❌ Lỗi tính toán', err.message, 'error');
      } finally {
        this.hideLoading();
      }
    }, 100);
  },

  // ═══════════════════════════════════════════
  // DATA LOADED
  // ═══════════════════════════════════════════

  onDataLoaded() {
    this.showProgress('⚙️ Đang tính toán dự báo', '15 mô hình × ' + (Object.keys(this.data.components || {}).length) + ' thành phần');

    setTimeout(() => {
      try {
        this.updateProgress(10, 'Phân tích dữ liệu tổng...');
        this.runAnalysis();
        this.updateProgress(80, 'Đang render giao diện...');
        this.updateHeader();
        this.renderSystemContent('summary');
        this.renderedSystems.add('summary');
        this.updateProgress(100, 'Hoàn tất!');
        setTimeout(() => this.hideProgress(), 500);
      } catch (err) {
        console.error('Analysis error:', err);
        alert('Lỗi phân tích: ' + err.message);
        this.hideProgress();
      }
    }, 100);
  },

  // ═══════════════════════════════════════════
  // ANALYSIS
  // ═══════════════════════════════════════════

  runAnalysis() {
    const { monthNumbers, under1m, over1m, totalValues, components } = this.data;

    // Analyze totals
    const under1mResult = Forecaster.forecastComponent('Dưới 1 triệu', under1m.total, monthNumbers, { trendDegree: 'auto', weightedYears: 3 });
    const over1mResult = Forecaster.forecastComponent('Trên 1 triệu', over1m.total, monthNumbers, { trendDegree: 'auto', weightedYears: 3 });
    const totalResult = Forecaster.forecastComponent('Tổng sản lượng', totalValues, monthNumbers, { trendDegree: 'auto', weightedYears: 3 });

    // Backtests for main totals
    for (const { result, values } of [
      { result: totalResult, values: totalValues },
      { result: under1mResult, values: under1m.total },
      { result: over1mResult, values: over1m.total }
    ]) {
      if (!result.backtest?.errors?.length) {
        try {
          result.backtest = Forecaster.backtest(values, monthNumbers, 12, { trendDegree: 'auto', weightedYears: 3 });
          if (result.backtest.mape !== null && result.mape == null) result.mape = result.backtest.mape;
        } catch (e) { console.warn('Backtest failed:', e); }
      }
      try {
        const bt6 = Forecaster.backtest(values, monthNumbers, 6, { trendDegree: 'auto', weightedYears: 3 });
        result.mape6 = bt6.mape;
        result.backtest6 = bt6;
      } catch (e) { result.mape6 = null; }
    }

    // Sub-components - Over 1M (trim leading zeros for customers)
    const over1mSubResults = {};
    for (const name of over1m.subNames) {
      if (components[name]) {
        const vals = components[name];
        // Find first sustained non-zero (at least 3 consecutive non-zero values)
        let startIdx = 0;
        for (let i = 0; i < vals.length - 2; i++) {
          if (vals[i] > 0 && vals[i + 1] > 0 && vals[i + 2] > 0) {
            startIdx = i;
            break;
          }
        }
        const trimmedVals = vals.slice(startIdx);
        const trimmedMonths = monthNumbers.slice(startIdx);
        over1mSubResults[name] = Forecaster.forecastComponent(name, trimmedVals, trimmedMonths, { trendDegree: 'auto', weightedYears: 3 });
        // Store full-length info for charting
        over1mSubResults[name].fullValues = vals;
        over1mSubResults[name].trimStartIdx = startIdx;
      }
    }

    const under1mSubResults = {};
    for (const name of under1m.subNames) {
      if (components[name]) {
        under1mSubResults[name] = Forecaster.forecastComponent(name, components[name], monthNumbers, { trendDegree: 'auto', weightedYears: 2 });
      }
    }

    // Bottom-up aggregation
    const sumForecast = (subResults) => {
      let sum = 0;
      for (const [, r] of Object.entries(subResults)) {
        sum += r.hasEnoughData && r.forecast ? r.forecast[0].forecast : (r.simpleForecast || 0);
      }
      return sum;
    };
    const over1mAggForecast = sumForecast(over1mSubResults);
    const under1mAggForecast = sumForecast(under1mSubResults);
    const totalAggForecast = under1mAggForecast + over1mAggForecast;

    // Bottom-up MAPE
    const computeBottomUpMAPE = (subResults, actualTotals) => {
      const holdout = 12, n = actualTotals.length;
      if (n <= holdout + 12) return null;
      const errs = [];
      for (let h = 0; h < holdout; h++) {
        const idx = n - holdout + h;
        const actual = actualTotals[idx];
        if (actual <= 0) continue;
        let pred = 0, hasAny = false;
        for (const [name, r] of Object.entries(subResults)) {
          if (r.backtest?.errors?.length > h) { pred += r.backtest.errors[h].predicted; hasAny = true; }
          else { const cv = components[name]; if (cv) pred += cv[idx - 1] || 0; }
        }
        if (hasAny) errs.push(Math.abs(pred - actual) / actual * 100);
      }
      return errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : null;
    };

    this.analysisResults = {
      total: totalResult,
      under1m: under1mResult,
      over1m: over1mResult,
      over1mSub: over1mSubResults,
      under1mSub: under1mSubResults,
      over1mAggForecast, under1mAggForecast, totalAggForecast,
      bottomUpMAPE: {
        total: computeBottomUpMAPE({ ...under1mSubResults, ...over1mSubResults }, totalValues),
        under1m: computeBottomUpMAPE(under1mSubResults, under1m.total),
        over1m: computeBottomUpMAPE(over1mSubResults, over1m.total)
      }
    };
  },

  // ═══════════════════════════════════════════
  // RENDER ROUTING
  // ═══════════════════════════════════════════

  renderSystemContent(systemId) {
    switch (systemId) {
      case 'summary': this.renderSummary(); break;
      case 'under1m':
        this.renderSubsystemOverview('under1m');
        this.renderedSubTabs['under1m-overview'] = true;
        break;
      case 'over1m':
        this.renderSubsystemOverview('over1m');
        this.renderedSubTabs['over1m-overview'] = true;
        break;
    }
  },

  renderSubTabContent(system, subtab) {
    switch (subtab) {
      case 'overview': this.renderSubsystemOverview(system); break;
      case 'decomposition': this.renderSubsystemDecomp(system); break;
      case 'forecast': this.renderSubsystemForecast(system); break;
      case 'evaluation': this.renderSubsystemEval(system); break;
      case 'models': this.renderModelCompetition(system); break;
      case 'components': this.renderSubsystemComponents(system); break;
    }
  },

  // ═══════════════════════════════════════════
  // HEADER
  // ═══════════════════════════════════════════

  updateHeader() {
    const status = document.getElementById('header-status');
    if (status && this.data) {
      status.innerHTML = `
        <span class="status-dot active"></span>
        ${this.data.numRows} tháng dữ liệu (${this.data.dateRange.start} → ${this.data.dateRange.end})
      `;
    }
  },

  // ═══════════════════════════════════════════
  // SYSTEM: SUMMARY (Tổng hợp)
  // ═══════════════════════════════════════════

  renderSummary() {
    if (!this.data || !this.analysisResults) return;
    const data = this.data;
    const results = this.analysisResults;
    const lastIdx = data.totalValues.length - 1;
    const lastParsed = data.parsedMonths[lastIdx];
    const fcMonthNum = (lastParsed.month % 12) + 1;
    const fcYearNum = fcMonthNum === 1 ? lastParsed.year + 1 : lastParsed.year;
    const fcMonth = `T${fcMonthNum}/${fcYearNum}`;

    const totalFc = results.total.forecast?.[0]?.forecast || 0;
    const under1mFc = results.under1m.forecast?.[0]?.forecast || 0;
    const over1mFc = results.over1m.forecast?.[0]?.forecast || 0;

    // Stats
    const lastTotal = data.totalValues[lastIdx];
    const lastUnder = data.under1m.total[lastIdx];
    const lastOver = data.over1m.total[lastIdx];
    const prev12Total = lastIdx >= 12 ? data.totalValues[lastIdx - 12] : null;
    const yoyGrowth = prev12Total ? ((lastTotal - prev12Total) / prev12Total * 100) : null;

    document.getElementById('stats-grid').innerHTML = `
      <div class="stat-card electric">
        <div class="stat-label">SẢN LƯỢNG GẦN NHẤT (${data.monthLabels[lastIdx]})</div>
        <div class="stat-value">${this.formatNum(lastTotal)}</div>
        <div class="stat-change ${yoyGrowth >= 0 ? 'up' : 'down'}">
          ${yoyGrowth !== null ? `${yoyGrowth >= 0 ? '↑' : '↓'} ${Math.abs(yoyGrowth).toFixed(1)}% YoY` : ''}
        </div>
      </div>
      <div class="stat-card emerald">
        <div class="stat-label">DƯỚI 1 TRIỆU</div>
        <div class="stat-value">${this.formatNum(lastUnder)}</div>
      </div>
      <div class="stat-card amber">
        <div class="stat-label">TRÊN 1 TRIỆU</div>
        <div class="stat-value">${this.formatNum(lastOver)}</div>
      </div>
      <div class="stat-card violet">
        <div class="stat-label">DỰ BÁO ${fcMonth}</div>
        <div class="stat-value">${this.formatNum(totalFc)}</div>
        <div class="stat-change">MAPE: ${results.total.mape !== null ? results.total.mape.toFixed(2) + '%' : 'N/A'}</div>
      </div>
    `;

    // Overview chart with forecast dashed line
    const forecastInfo = { monthLabel: fcMonth, total: totalFc, under1m: under1mFc, over1m: over1mFc };
    Charts.renderOverviewChart('chart-overview', data, forecastInfo);

    // Composition chart
    Charts.renderCompositionChart('chart-composition', data);

    // Year comparison with forecast
    this.renderYearCompareForComponent('total');
    const yearSelect = document.getElementById('year-compare-select');
    if (yearSelect) {
      // Remove old listener by cloning
      const newSelect = yearSelect.cloneNode(true);
      yearSelect.parentNode.replaceChild(newSelect, yearSelect);
      newSelect.addEventListener('change', () => this.renderYearCompareForComponent(newSelect.value));
    }

    // Comparison: Top-down vs Bottom-up
    this.renderComparison(fcMonth);
  },

  renderYearCompareForComponent(key) {
    const data = this.data;
    const results = this.analysisResults;
    const lastParsed = data.parsedMonths[data.parsedMonths.length - 1];
    const fcMonthNum = (lastParsed.month % 12) + 1;
    const fcYearNum = fcMonthNum === 1 ? lastParsed.year + 1 : lastParsed.year;

    let values, title, fcValue;
    if (key === 'total') { values = data.totalValues; title = 'So sánh sản lượng tổng theo năm'; fcValue = results.total.forecast?.[0]?.forecast || 0; }
    else if (key === 'under1m') { values = data.under1m.total; title = 'So sánh: Tổng dưới 1 triệu'; fcValue = results.under1m.forecast?.[0]?.forecast || 0; }
    else if (key === 'over1m') { values = data.over1m.total; title = 'So sánh: Tổng trên 1 triệu'; fcValue = results.over1m.forecast?.[0]?.forecast || 0; }
    else if (key.startsWith('sub.')) {
      const name = key.replace('sub.', '');
      values = data.components[name];
      title = `So sánh: ${name}`;
      const sub = results.under1mSub[name] || results.over1mSub[name];
      fcValue = sub?.forecast?.[0]?.forecast || sub?.simpleForecast || 0;
    }
    if (!values) return;
    const yearlySummary = DataParser.getYearlySummary(values, data.parsedMonths);
    Charts.renderYearComparisonChart('chart-year-compare', yearlySummary, title, { month: fcMonthNum, year: fcYearNum, value: fcValue });
  },

  renderComparison(fcMonthLabel) {
    const results = this.analysisResults;
    const topDown = {
      total: results.total.forecast?.[0]?.forecast || 0,
      under1m: results.under1m.forecast?.[0]?.forecast || 0,
      over1m: results.over1m.forecast?.[0]?.forecast || 0
    };
    const tdMAPE = { total: results.total.mape, under1m: results.under1m.mape, over1m: results.over1m.mape };
    const bottomUp = { total: results.totalAggForecast || 0, under1m: results.under1mAggForecast || 0, over1m: results.over1mAggForecast || 0 };
    const buMAPE = results.bottomUpMAPE || {};

    const items = [
      { name: 'Tổng sản lượng', td: topDown.total, bu: bottomUp.total, tdM: tdMAPE.total, buM: buMAPE.total },
      { name: 'Dưới 1 triệu', td: topDown.under1m, bu: bottomUp.under1m, tdM: tdMAPE.under1m, buM: buMAPE.under1m },
      { name: 'Trên 1 triệu', td: topDown.over1m, bu: bottomUp.over1m, tdM: tdMAPE.over1m, buM: buMAPE.over1m }
    ];

    let rows = '';
    for (const item of items) {
      const pctDiff = item.td > 0 ? ((item.bu - item.td) / item.td * 100) : 0;
      const diffSign = pctDiff >= 0 ? '+' : '';
      const diffClass = Math.abs(pctDiff) <= 2 ? 'positive' : Math.abs(pctDiff) <= 5 ? '' : 'negative';
      const fmtMAPE = (v) => v != null ? v.toFixed(2) + '%' : 'N/A';
      const mapeClass = (v) => v == null ? '' : v <= 3 ? 'positive' : v <= 5 ? '' : 'negative';
      let recommend = '—', rStyle = 'color:var(--text-muted)';
      if (item.tdM != null && item.buM != null) {
        if (item.tdM < item.buM) { recommend = '✅ Cách 1'; rStyle = 'color:var(--electric);font-weight:700'; }
        else if (item.buM < item.tdM) { recommend = '✅ Cách 2'; rStyle = 'color:var(--emerald);font-weight:700'; }
        else { recommend = '≈'; }
      }
      rows += `<tr>
        <td style="font-weight:600">${item.name}</td>
        <td style="color:var(--electric);font-weight:600">${this.formatNum(item.td)}</td>
        <td class="${mapeClass(item.tdM)}">${fmtMAPE(item.tdM)}</td>
        <td style="color:var(--emerald);font-weight:600">${this.formatNum(item.bu)}</td>
        <td class="${mapeClass(item.buM)}">${fmtMAPE(item.buM)}</td>
        <td class="${diffClass}">${diffSign}${pctDiff.toFixed(2)}%</td>
        <td style="${rStyle}">${recommend}</td>
      </tr>`;
    }
    document.getElementById('comparison-table-body').innerHTML = rows;

    // Comparison chart
    Charts.createChart('chart-comparison', {
      type: 'bar',
      data: {
        labels: items.map(i => i.name),
        datasets: [
          { label: 'Cách 1: Top-down', data: items.map(i => i.td), backgroundColor: 'rgba(14,165,233,0.7)', borderColor: '#0EA5E9', borderWidth: 1, borderRadius: 6, yAxisID: 'y' },
          { label: 'Cách 2: Bottom-up', data: items.map(i => i.bu), backgroundColor: 'rgba(16,185,129,0.7)', borderColor: '#10B981', borderWidth: 1, borderRadius: 6, yAxisID: 'y' },
          { label: 'MAPE C1 (%)', data: items.map(i => i.tdM), type: 'line', borderColor: '#60a5fa', backgroundColor: '#60a5fa', borderWidth: 2, borderDash: [5, 3], pointRadius: 6, pointBackgroundColor: '#60a5fa', pointBorderColor: '#fff', pointBorderWidth: 2, yAxisID: 'y1' },
          { label: 'MAPE C2 (%)', data: items.map(i => i.buM), type: 'line', borderColor: '#34d399', backgroundColor: '#34d399', borderWidth: 2, borderDash: [5, 3], pointRadius: 6, pointBackgroundColor: '#34d399', pointBorderColor: '#fff', pointBorderWidth: 2, yAxisID: 'y1' }
        ]
      },
      options: {
        ...Charts.defaultOptions(`So sánh dự báo ${fcMonthLabel}`),
        scales: {
          x: Charts.defaultOptions().scales.x,
          y: { ...Charts.defaultOptions().scales.y, position: 'left', title: { display: true, text: 'Sản lượng (kWh)', color: '#94A3B8', font: { size: 10 } } },
          y1: { position: 'right', min: 0, grid: { drawOnChartArea: false }, ticks: { color: '#94A3B8', font: { size: 10, family: 'JetBrains Mono' }, callback: v => v.toFixed(1) + '%' }, title: { display: true, text: 'MAPE (%)', color: '#94A3B8', font: { size: 10 } } }
        },
        plugins: { ...Charts.defaultOptions().plugins, tooltip: { ...Charts.defaultOptions().plugins.tooltip, callbacks: { label: ctx => ctx.dataset.yAxisID === 'y1' ? ` ${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(2)}%` : ` ${ctx.dataset.label}: ${Math.round(ctx.parsed.y).toLocaleString('vi-VN')} kWh` } } }
      }
    });
  },

  // ═══════════════════════════════════════════
  // SUBSYSTEM: OVERVIEW
  // ═══════════════════════════════════════════

  renderSubsystemOverview(system) {
    if (!this.data || !this.analysisResults) return;
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const data = this.data;
    const results = this.analysisResults;
    const sysData = system === 'under1m' ? data.under1m : data.over1m;
    const sysResult = system === 'under1m' ? results.under1m : results.over1m;
    const subResults = system === 'under1m' ? results.under1mSub : results.over1mSub;
    const lastIdx = sysData.total.length - 1;
    const lastParsed = data.parsedMonths[lastIdx];
    const fcMonthNum = (lastParsed.month % 12) + 1;
    const fcYearNum = fcMonthNum === 1 ? lastParsed.year + 1 : lastParsed.year;
    const fcMonth = `T${fcMonthNum}/${fcYearNum}`;
    const fc = sysResult.forecast?.[0]?.forecast || 0;
    const lastVal = sysData.total[lastIdx];
    const label = system === 'under1m' ? 'Dưới 1 triệu' : 'Trên 1 triệu';

    // Stats
    const prev12 = lastIdx >= 12 ? sysData.total[lastIdx - 12] : null;
    const yoy = prev12 ? ((lastVal - prev12) / prev12 * 100) : null;
    const numComponents = sysData.subNames.length;

    document.getElementById(`${prefix}-stats-grid`).innerHTML = `
      <div class="stat-card electric">
        <div class="stat-label">${label} — ${data.monthLabels[lastIdx]}</div>
        <div class="stat-value">${this.formatNum(lastVal)}</div>
        <div class="stat-change ${yoy >= 0 ? 'up' : 'down'}">${yoy !== null ? `${yoy >= 0 ? '↑' : '↓'} ${Math.abs(yoy).toFixed(1)}% YoY` : ''}</div>
      </div>
      <div class="stat-card violet">
        <div class="stat-label">DỰ BÁO ${fcMonth}</div>
        <div class="stat-value">${this.formatNum(fc)}</div>
        <div class="stat-change">MAPE: ${sysResult.mape !== null ? sysResult.mape.toFixed(2) + '%' : 'N/A'}</div>
      </div>
      <div class="stat-card emerald">
        <div class="stat-label">${system === 'under1m' ? 'SỐ THÀNH PHẦN' : 'SỐ KHÁCH HÀNG'}</div>
        <div class="stat-value">${numComponents}</div>
      </div>
      <div class="stat-card amber">
        <div class="stat-label">SỐ THÁNG DỮ LIỆU</div>
        <div class="stat-value">${data.numRows}</div>
      </div>
    `;

    // Overview line chart (total of this system over time)
    const chartData = {
      labels: data.monthLabels,
      datasets: [{
        label: label,
        data: sysData.total,
        borderColor: system === 'under1m' ? '#0EA5E9' : '#F59E0B',
        borderWidth: 2,
        tension: 0.3,
        fill: true,
        backgroundColor: system === 'under1m' ? 'rgba(14,165,233,0.1)' : 'rgba(245,158,11,0.1)',
        pointRadius: 1
      }]
    };
    // Add forecast dashed point
    const fcData = new Array(data.monthLabels.length + 1).fill(null);
    fcData[data.monthLabels.length - 1] = sysData.total[lastIdx];
    fcData[data.monthLabels.length] = fc;
    const allLabels = [...data.monthLabels, fcMonth];
    chartData.labels = allLabels;
    chartData.datasets[0].data = [...sysData.total, null];
    chartData.datasets.push({
      label: `Dự báo ${fcMonth}`,
      data: fcData,
      borderColor: '#F43F5E',
      borderWidth: 2.5,
      borderDash: [8, 4],
      tension: 0,
      pointRadius: fcData.map(v => v !== null ? 6 : 0),
      pointBackgroundColor: '#F43F5E',
      pointBorderColor: '#fff',
      pointBorderWidth: 2,
      fill: false,
      spanGaps: true
    });

    Charts.createChart(`${prefix}-chart-overview`, {
      type: 'line',
      data: chartData,
      options: Charts.defaultOptions(`${label} theo tháng`)
    });

    // Pie chart
    const latestValues = [];
    const compNames = [];
    for (const name of sysData.subNames) {
      const vals = data.components[name];
      if (vals) { latestValues.push(vals[lastIdx]); compNames.push(name); }
    }
    Charts.renderPieChart(`${prefix}-chart-pie`, latestValues, compNames, `Cơ cấu — ${data.monthLabels[lastIdx]}`);

    // Year comparison
    const yearlySummary = DataParser.getYearlySummary(sysData.total, data.parsedMonths);
    Charts.renderYearComparisonChart(`${prefix}-chart-year`, yearlySummary, `So sánh ${label} theo năm`, { month: fcMonthNum, year: fcYearNum, value: fc });

    // Populate year comparison dropdown with sub-components
    const yearSelect = document.getElementById(`${prefix}-year-compare-select`);
    if (yearSelect && yearSelect.options.length <= 1) {
      for (const name of sysData.subNames) {
        const opt = document.createElement('option');
        opt.value = `sub.${name}`;
        opt.textContent = name;
        yearSelect.appendChild(opt);
      }
      yearSelect.addEventListener('change', () => {
        const key = yearSelect.value;
        let vals, ttl, fcVal;
        if (key === system) {
          vals = sysData.total; ttl = `So sánh ${label} theo năm`; fcVal = fc;
        } else {
          const n = key.replace('sub.', '');
          vals = data.components[n]; ttl = `So sánh: ${n}`;
          const sr = subResults[n]; fcVal = sr?.forecast?.[0]?.forecast || sr?.simpleForecast || 0;
        }
        if (vals) {
          const ys = DataParser.getYearlySummary(vals, data.parsedMonths);
          Charts.renderYearComparisonChart(`${prefix}-chart-year`, ys, ttl, { month: fcMonthNum, year: fcYearNum, value: fcVal });
        }
      });
    }
  },

  // ═══════════════════════════════════════════
  // SUBSYSTEM: DECOMPOSITION
  // ═══════════════════════════════════════════

  renderSubsystemDecomp(system) {
    if (!this.data || !this.analysisResults) return;
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const sysData = system === 'under1m' ? this.data.under1m : this.data.over1m;
    const sysResult = system === 'under1m' ? this.analysisResults.under1m : this.analysisResults.over1m;
    const subResults = system === 'under1m' ? this.analysisResults.under1mSub : this.analysisResults.over1mSub;
    const label = system === 'under1m' ? 'Dưới 1 triệu' : 'Trên 1 triệu';

    const select = document.getElementById(`${prefix}-decomp-select`);
    if (!select) return;

    // Populate component select
    select.innerHTML = `<option value="total">Tổng ${label}</option>`;
    for (const name of sysData.subNames) {
      const short = name.length > 50 ? name.substring(0, 50) + '...' : name;
      select.innerHTML += `<option value="${name}">${short}</option>`;
    }

    // State for this decomp panel
    if (!this._decompState) this._decompState = {};
    this._decompState[prefix] = { irregularMode: 'ratio', filterRange: null };

    // Populate year filter dropdown
    const yearFilter = document.getElementById(`${prefix}-decomp-year-filter`);
    if (yearFilter) {
      const years = [...new Set(this.data.parsedMonths.map(m => m.year))].sort();
      yearFilter.innerHTML = '<option value="all">Tất cả</option>';
      years.forEach(y => { yearFilter.innerHTML += `<option value="${y}">${y}</option>`; });
    }

    // Set default values for month inputs
    const fromInput = document.getElementById(`${prefix}-decomp-from`);
    const toInput = document.getElementById(`${prefix}-decomp-to`);
    if (fromInput && this.data.parsedMonths.length > 0) {
      const first = this.data.parsedMonths[0];
      fromInput.value = `${first.year}-${String(first.month).padStart(2, '0')}`;
    }
    if (toInput && this.data.parsedMonths.length > 0) {
      const last = this.data.parsedMonths[this.data.parsedMonths.length - 1];
      toInput.value = `${last.year}-${String(last.month).padStart(2, '0')}`;
    }

    // Helper: compute filter indices
    const getFilterRange = () => {
      const state = this._decompState[prefix];
      if (!state.filterRange) return { start: 0, end: this.data.monthLabels.length };
      return state.filterRange;
    };

    // Helper: slice data arrays based on filter
    const sliceDecomp = (d, labels) => {
      const { start, end } = getFilterRange();
      return {
        labels: labels.slice(start, end),
        values: d.values ? d.values.slice(start, end) : null,
        cma: d.cma ? d.cma.slice(start, end) : null,
        si: d.si ? d.si.slice(start, end) : null,
        deseasonalized: d.deseasonalized ? d.deseasonalized.slice(start, end) : null,
        trendValues: d.trendValues ? d.trendValues.slice(start, end) : null,
        irregular: d.irregular ? d.irregular.slice(start, end) : null,
        months: d.months ? d.months.slice(start, end) : null,
        // Full data for seasonal/trend comparison (not filtered)
        seasonalIndices: d.seasonalIndices,
        trend: d.trend,
        trendLinear: d.trendLinear,
        trendQuad: d.trendQuad,
        trendExp: d.trendExp,
        trendHolt: d.trendHolt,
      };
    };

    // Compute kWh irregular: deviation = T(t) × S(t) × (I(t) - 1)
    const computeIrregularKwh = (d) => {
      if (!d.irregular || !d.trendValues || !d.months || !d.seasonalIndices) return null;
      return d.irregular.map((ir, i) => {
        const t = d.trendValues[i];
        const m = d.months[i];
        const s = d.seasonalIndices[m] || 1;
        return t * s * (ir - 1);
      });
    };

    const renderDecompFor = (key) => {
      let result, values, months;
      if (key === 'total') {
        result = sysResult;
        values = sysData.total;
        months = this.data.monthNumbers;
      } else {
        result = subResults[key];
        values = this.data.components[key] || [];
        months = this.data.monthNumbers;
      }

      if (!result || !result.decomposition) {
        document.getElementById(`${prefix}-decomp-content`).querySelector('.card').innerHTML = 
          `<p style="text-align:center;color:var(--text-muted);padding:2rem">Không đủ dữ liệu để phân rã (cần ≥24 tháng)</p>`;
        return;
      }

      const d = result.decomposition;
      const allLabels = this.data.monthLabels;

      // Store full decomp data for toggle
      this._decompState[prefix].fullDecomp = d;
      this._decompState[prefix].fullLabels = allLabels;
      this._decompState[prefix].currentKey = key;

      // Apply filter
      const fd = sliceDecomp(d, allLabels);
      const info = document.getElementById(`${prefix}-decomp-range-info`);
      const { start, end } = getFilterRange();
      if (info) {
        if (start === 0 && end === allLabels.length) {
          info.textContent = `📊 ${allLabels.length} tháng dữ liệu`;
        } else {
          info.textContent = `📊 Hiện thị ${fd.labels.length}/${allLabels.length} tháng (${fd.labels[0]} → ${fd.labels[fd.labels.length - 1]})`;
        }
      }

      // 1) Main decomposition chart (filtered)
      this._renderFilteredDecompChart(prefix, fd, key === 'total' ? `Tổng ${label}` : key);

      // 2) Trend chart (filtered)
      this._renderTrendChart(prefix, fd, fd.labels);

      // 3) Irregular chart (filtered, with mode)
      const mode = this._decompState[prefix].irregularMode;
      this._renderIrregularChart(prefix, fd, fd.labels, mode);

      // 4) Seasonal chart + grid (always full — seasonal indices are global)
      if (d.seasonalIndices) {
        Charts.renderSeasonalChart(`${prefix}-chart-seasonal`, d.seasonalIndices, `Chỉ số mùa vụ`);
        const grid = document.getElementById(`${prefix}-seasonal-grid`);
        if (grid) {
          const monthNames = ['Th1','Th2','Th3','Th4','Th5','Th6','Th7','Th8','Th9','Th10','Th11','Th12'];
          grid.innerHTML = monthNames.map((name, i) => {
            const s = d.seasonalIndices[i + 1] || 1;
            const pct = ((s - 1) * 100).toFixed(1);
            const color = s >= 1 ? 'var(--emerald)' : 'var(--rose)';
            const sign = s >= 1 ? '+' : '';
            return `<div class="seasonal-item">
              <span class="seasonal-month">${name}</span>
              <span class="seasonal-value" style="font-family:'JetBrains Mono',monospace">${s.toFixed(4)}</span>
              <span style="font-size:0.7rem;color:${color}">${sign}${pct}%</span>
            </div>`;
          }).join('');
        }
      }

      // 5) Trend model comparison table
      this._renderTrendComparison(prefix, d);

      // 6) Decomposition data table (filtered)
      this._renderDecompTable(prefix, fd, fd.values, fd.labels);

      // 7) Table search
      const searchInput = document.getElementById(`${prefix}-decomp-table-search`);
      if (searchInput) {
        searchInput.oninput = () => {
          const filter = searchInput.value.toLowerCase();
          document.querySelectorAll(`#${prefix}-decomp-table-body tr`).forEach(row => {
            row.style.display = row.textContent.toLowerCase().includes(filter) ? '' : 'none';
          });
        };
      }
    };

    // Wire up filter controls
    const applyFilter = () => {
      const yearVal = document.getElementById(`${prefix}-decomp-year-filter`)?.value;
      const fromVal = document.getElementById(`${prefix}-decomp-from`)?.value;
      const toVal = document.getElementById(`${prefix}-decomp-to`)?.value;

      if (yearVal && yearVal !== 'all') {
        // Filter by year
        const year = parseInt(yearVal);
        const pm = this.data.parsedMonths;
        let start = pm.findIndex(m => m.year === year);
        let end = pm.length;
        for (let i = start; i < pm.length; i++) {
          if (pm[i].year > year) { end = i; break; }
        }
        if (start >= 0) {
          this._decompState[prefix].filterRange = { start, end };
        }
      } else if (fromVal && toVal) {
        // Filter by custom range
        const [fy, fm] = fromVal.split('-').map(Number);
        const [ty, tm] = toVal.split('-').map(Number);
        const pm = this.data.parsedMonths;
        let start = pm.findIndex(m => (m.year > fy) || (m.year === fy && m.month >= fm));
        let end = pm.length;
        for (let i = 0; i < pm.length; i++) {
          if ((pm[i].year > ty) || (pm[i].year === ty && pm[i].month > tm)) { end = i; break; }
        }
        if (start < 0) start = 0;
        this._decompState[prefix].filterRange = { start, end };
      }

      // Reset the renderedSubTabs flag so it re-renders
      const currentKey = this._decompState[prefix].currentKey || 'total';
      renderDecompFor(currentKey);
    };

    const resetFilter = () => {
      this._decompState[prefix].filterRange = null;
      const yearSel = document.getElementById(`${prefix}-decomp-year-filter`);
      if (yearSel) yearSel.value = 'all';
      const currentKey = this._decompState[prefix].currentKey || 'total';
      renderDecompFor(currentKey);
    };

    // Year filter change
    document.getElementById(`${prefix}-decomp-year-filter`)?.addEventListener('change', (e) => {
      if (e.target.value !== 'all') {
        // Clear custom range inputs
        const fi = document.getElementById(`${prefix}-decomp-from`);
        const ti = document.getElementById(`${prefix}-decomp-to`);
        if (fi) fi.value = '';
        if (ti) ti.value = '';
      }
      applyFilter();
    });

    // Custom range filter button
    document.getElementById(`${prefix}-decomp-filter-btn`)?.addEventListener('click', () => {
      const yearSel = document.getElementById(`${prefix}-decomp-year-filter`);
      if (yearSel) yearSel.value = 'all'; // Clear year dropdown
      applyFilter();
    });

    // Reset button
    document.getElementById(`${prefix}-decomp-reset-btn`)?.addEventListener('click', resetFilter);

    // Irregular mode toggle
    const toggleGroup = document.getElementById(`${prefix}-irregular-mode`);
    if (toggleGroup) {
      toggleGroup.querySelectorAll('.toggle-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          toggleGroup.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this._decompState[prefix].irregularMode = btn.dataset.mode;
          // Re-render just the irregular chart
          const fd = sliceDecomp(this._decompState[prefix].fullDecomp, this._decompState[prefix].fullLabels);
          this._renderIrregularChart(prefix, fd, fd.labels, btn.dataset.mode);
        });
      });
    }

    // Initial render
    renderDecompFor('total');
    // Re-attach component select listener
    const newSelect = select.cloneNode(true);
    select.parentNode.replaceChild(newSelect, select);
    newSelect.addEventListener('change', () => renderDecompFor(newSelect.value));
  },

  // Render main decomp chart with filtered data
  _renderFilteredDecompChart(prefix, fd, componentName) {
    const chartKey = `${prefix}-chart-decomp`;
    if (!document.getElementById(chartKey)) return;

    const datasets = [
      {
        label: 'Thực tế',
        data: [...fd.values],
        borderColor: '#0EA5E9',
        backgroundColor: 'rgba(14, 165, 233, 0.05)',
        borderWidth: 2, fill: false, tension: 0.2,
        pointRadius: 1.5, pointHoverRadius: 5
      }
    ];
    if (fd.cma) {
      datasets.push({
        label: 'Trung bình động 12T (CMA)',
        data: [...fd.cma],
        borderColor: '#F59E0B',
        borderWidth: 2, borderDash: [6, 4],
        fill: false, tension: 0.3, pointRadius: 0, spanGaps: true
      });
    }
    if (fd.trendValues && fd.seasonalIndices && fd.months) {
      datasets.push({
        label: `Xu hướng (${fd.trend?.type || 'linear'})`,
        data: fd.trendValues.map((v, i) => v * (fd.seasonalIndices[fd.months[i]] || 1)),
        borderColor: '#F43F5E',
        borderWidth: 1.5, borderDash: [3, 3],
        fill: false, tension: 0.4, pointRadius: 0
      });
    }

    Charts.createChart(chartKey, {
      type: 'line',
      data: { labels: [...fd.labels], datasets },
      options: Charts.defaultOptions(`Phân rã chuỗi thời gian: ${componentName}`)
    });
  },

  _renderTrendChart(prefix, d, labels) {
    try {
      const chartKey = `${prefix}-chart-trend`;
      if (!document.getElementById(chartKey)) { console.warn('Trend canvas not found:', chartKey); return; }

      const datasets = [];
      if (d.deseasonalized) {
        datasets.push({
          label: 'Đã loại mùa vụ D(t)',
          data: [...d.deseasonalized],
          borderColor: 'rgba(148,163,184,0.5)',
          backgroundColor: 'rgba(148,163,184,0.05)',
          pointRadius: 1.5, borderWidth: 1.5, fill: false, tension: 0.3
        });
      }
      if (d.trendValues) {
        datasets.push({
          label: `Xu hướng T(t) — ${d.trend?.type || 'linear'}`,
          data: [...d.trendValues],
          borderColor: '#F59E0B',
          borderWidth: 2.5, pointRadius: 0, fill: false, tension: 0.4
        });
      }

      if (datasets.length === 0) return;

      Charts.createChart(chartKey, {
        type: 'line',
        data: { labels: [...labels], datasets },
        options: Charts.defaultOptions('Xu hướng (Trend)')
      });
    } catch (e) {
      console.error('Trend chart error:', e);
    }
  },

  _renderIrregularChart(prefix, d, labels, mode = 'ratio') {
    try {
      const chartKey = `${prefix}-chart-irregular`;
      if (!document.getElementById(chartKey)) return;
      if (!d.irregular) return;

      const isKwh = mode === 'kwh';

      // Compute data values based on mode
      let chartData, refLine, titleText, tooltipFn, yTickFn;

      if (isKwh) {
        // kWh mode: deviation = T(t) × S(t) × (I(t) - 1)
        chartData = d.irregular.map((ir, i) => {
          if (ir === null || ir === undefined) return null;
          const t = d.trendValues ? d.trendValues[i] : 0;
          const m = d.months ? d.months[i] : 1;
          const s = d.seasonalIndices ? (d.seasonalIndices[m] || 1) : 1;
          return t * s * (ir - 1);
        });
        refLine = 0;
        titleText = 'Ngẫu nhiên I(t) — Giá trị kWh';
        tooltipFn = (ctx) => {
          const v = ctx.parsed.y;
          const sign = v >= 0 ? '+' : '';
          return ` ΔkWh = ${sign}${Math.round(v).toLocaleString('vi-VN')} kWh`;
        };
        yTickFn = (val) => {
          if (Math.abs(val) >= 1000000) return (val / 1000000).toFixed(1) + 'M';
          if (Math.abs(val) >= 1000) return (val / 1000).toFixed(0) + 'K';
          return Math.round(val).toLocaleString('vi-VN');
        };
      } else {
        // Ratio mode
        chartData = [...d.irregular];
        refLine = 1;
        titleText = 'Thành phần ngẫu nhiên I(t)';
        tooltipFn = (ctx) => {
          const v = ctx.parsed.y;
          const pct = ((v - 1) * 100).toFixed(2);
          const sign = v >= 1 ? '+' : '';
          return ` I(t) = ${v.toFixed(6)} (${sign}${pct}%)`;
        };
        yTickFn = (val) => val.toFixed(2);
      }

      // Color bars based on deviation from reference
      const colors = chartData.map(v => {
        if (v === null || v === undefined) return 'transparent';
        const dev = isKwh ? Math.abs(v) : Math.abs(v - 1);
        const threshold1 = isKwh ? 50000 : 0.03;
        const threshold2 = isKwh ? 150000 : 0.08;
        if (dev < threshold1) return 'rgba(16,185,129,0.6)';
        if (dev < threshold2) return 'rgba(245,158,11,0.6)';
        return 'rgba(244,63,94,0.6)';
      });

      Charts.createChart(chartKey, {
        type: 'bar',
        data: {
          labels: [...labels],
          datasets: [{
            label: isKwh ? 'ΔkWh Ngẫu nhiên' : 'I(t) Ngẫu nhiên',
            data: chartData,
            backgroundColor: colors,
            borderColor: colors.map(c => c.replace('0.6', '0.9')),
            borderWidth: 1, borderRadius: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            title: {
              display: true, text: titleText,
              color: '#F1F5F9', font: { size: 14, weight: '600', family: 'Inter' }
            },
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.95)',
              titleColor: '#F1F5F9', bodyColor: '#94A3B8',
              borderColor: 'rgba(148, 163, 184, 0.2)', borderWidth: 1,
              cornerRadius: 8, padding: 12,
              bodyFont: { size: 11, family: 'JetBrains Mono' },
              callbacks: { label: tooltipFn }
            },
            annotation: {
              annotations: {
                meanLine: {
                  type: 'line', yMin: refLine, yMax: refLine,
                  borderColor: 'rgba(148,163,184,0.6)', borderDash: [6, 3], borderWidth: 1.5,
                  label: {
                    display: true,
                    content: isKwh ? 'Cơ sở = 0 kWh' : 'Cơ sở = 1.0',
                    position: 'start', font: { size: 10 }, color: '#94A3B8',
                    backgroundColor: 'rgba(15, 23, 42, 0.8)'
                  }
                }
              }
            }
          },
          scales: {
            x: {
              ticks: { color: '#64748B', font: { size: 9 }, maxRotation: 45 },
              grid: { display: false }
            },
            y: {
              ticks: {
                color: '#64748B',
                font: { size: 10, family: 'JetBrains Mono' },
                callback: yTickFn
              },
              grid: { color: 'rgba(148,163,184,0.06)' }
            }
          },
          interaction: { intersect: false, mode: 'index' }
        }
      });
    } catch (e) {
      console.error('Irregular chart error:', e);
    }
  },

  _renderTrendComparison(prefix, d) {
    try {
      const container = document.getElementById(`${prefix}-trend-info`);
      if (!container) return;

      const bestType = d.trend?.type || 'linear';

      // Build models list, include d.trend if it's WLS (not already listed)
      const models = [];
      if (d.trendLinear) models.push({ name: 'Linear (OLS)', model: d.trendLinear, icon: '📏' });
      if (d.trend && d.trend.type === 'wls-linear') models.push({ name: 'WLS (Có trọng số)', model: d.trend, icon: '⚖️' });
      if (d.trendQuad) models.push({ name: 'Quadratic', model: d.trendQuad, icon: '📐' });
      if (d.trendExp) models.push({ name: 'Exponential', model: d.trendExp, icon: '📈' });
      if (d.trendHolt) models.push({ name: 'Holt Smoothing', model: d.trendHolt, icon: '🔄' });

      if (models.length === 0) {
        container.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:1rem">Chưa có dữ liệu xu hướng</p>';
        return;
      }

      container.innerHTML = `
        <table>
          <thead><tr>
            <th></th><th>Mô hình</th><th>R²</th><th>Phương trình</th><th>Trạng thái</th>
          </tr></thead>
          <tbody>
            ${models.map(m => {
              const isBest = m.model === d.trend || m.model.type === bestType;
              const r2 = typeof m.model.r2 === 'number' ? m.model.r2 : null;
              const r2Color = r2 !== null ? (r2 > 0.9 ? 'var(--emerald)' : r2 > 0.7 ? 'var(--amber)' : 'var(--rose)') : 'var(--text-muted)';
              const equation = m.model.equation || m.model.type || '—';
              return `<tr style="${isBest ? 'background:rgba(16,185,129,0.08);' : ''}">
                <td>${m.icon}</td>
                <td style="font-weight:${isBest ? '700' : '400'}">${m.name}</td>
                <td style="font-family:'JetBrains Mono',monospace;color:${r2Color};font-weight:600">
                  ${r2 !== null ? r2.toFixed(4) : '—'}
                </td>
                <td style="font-size:0.75rem;color:var(--text-muted);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${equation}">
                  ${equation}
                </td>
                <td>${isBest ? '<span style="color:var(--emerald);font-weight:700">✅ Được chọn</span>' : '<span style="color:var(--text-muted)">—</span>'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>`;
    } catch (e) {
      console.error('Trend comparison error:', e);
    }
  },

  _renderDecompTable(prefix, d, values, labels) {
    const tbody = document.getElementById(`${prefix}-decomp-table-body`);
    if (!tbody) return;

    const fmt = (v) => v !== null && v !== undefined ? Forecaster.formatNumber(Math.round(v)) : '—';
    const fmtRatio = (v) => v !== null && v !== undefined ? v.toFixed(8) : '—';
    const fmtIdx = (v) => v !== null && v !== undefined ? v.toFixed(4) : '—';

    const n = d.values ? d.values.length : values.length;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const y = d.values ? d.values[i] : values[i];
      const cma = d.cma?.[i];
      const si = d.si?.[i];
      const month = d.months?.[i] || ((i % 12) + 1);
      const sIdx = d.seasonalIndices ? (Array.isArray(d.seasonalIndices) ? d.seasonalIndices[month - 1] : d.seasonalIndices[month]) : null;
      const deseas = d.deseasonalized?.[i];
      const trend = d.trendValues?.[i];
      const irreg = d.irregular?.[i];
      const seasonalContrib = cma !== null && cma !== undefined && y !== undefined ? y - cma : null;

      // Color-code irregular values
      let irClass = '';
      if (irreg !== null && irreg !== undefined) {
        const dev = Math.abs(irreg - 1);
        irClass = dev < 0.03 ? 'mape-good' : dev < 0.08 ? 'mape-warning' : 'mape-bad';
      }

      rows.push(`<tr>
        <td style="white-space:nowrap">${labels[i] || ''}</td>
        <td style="font-family:'JetBrains Mono',monospace;font-weight:600">${fmt(y)}</td>
        <td style="font-family:'JetBrains Mono',monospace">${fmt(cma)}</td>
        <td style="font-family:'JetBrains Mono',monospace">${fmtRatio(si)}</td>
        <td style="font-family:'JetBrains Mono',monospace;color:var(--electric)">${fmtIdx(sIdx)}</td>
        <td style="font-family:'JetBrains Mono',monospace">${fmt(deseas)}</td>
        <td style="font-family:'JetBrains Mono',monospace;color:var(--amber)">${fmt(trend)}</td>
        <td class="${irClass}" style="font-family:'JetBrains Mono',monospace">${fmtRatio(irreg)}</td>
        <td style="font-family:'JetBrains Mono',monospace;color:${seasonalContrib !== null && seasonalContrib >= 0 ? 'var(--emerald)' : 'var(--rose)'}">${seasonalContrib !== null ? fmt(seasonalContrib) : '—'}</td>
      </tr>`);
    }

    tbody.innerHTML = rows.join('');
  },

  // ═══════════════════════════════════════════
  // SUBSYSTEM: FORECAST
  // ═══════════════════════════════════════════

  renderSubsystemForecast(system) {
    if (!this.data || !this.analysisResults) return;
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const data = this.data;
    const results = this.analysisResults;
    const sysResult = system === 'under1m' ? results.under1m : results.over1m;
    const subResults = system === 'under1m' ? results.under1mSub : results.over1mSub;
    const label = system === 'under1m' ? 'Dưới 1 triệu' : 'Trên 1 triệu';

    const lastParsed = data.parsedMonths[data.parsedMonths.length - 1];
    const fcMonthNum = (lastParsed.month % 12) + 1;
    const fcYearNum = fcMonthNum === 1 ? lastParsed.year + 1 : lastParsed.year;
    const fcMonthLabel = `T${fcMonthNum}/${fcYearNum}`;
    const fc = sysResult.forecast?.[0]?.forecast || 0;
    const aggFc = system === 'under1m' ? results.under1mAggForecast : results.over1mAggForecast;
    const buMAPE = results.bottomUpMAPE?.[system] || null;
    const tdMAPE = sysResult.mape;

    // ═══ HIGHLIGHTS: Top-down vs Bottom-up ═══
    document.getElementById(`${prefix}-forecast-highlights`).innerHTML = `
      <div class="stats-grid">
        <div class="stat-card electric">
          <div class="stat-label">DỰ BÁO ${fcMonthLabel} (Top-down)</div>
          <div class="stat-value">${this.formatNum(fc)}</div>
          <div class="stat-change">MAPE: ${tdMAPE !== null ? tdMAPE.toFixed(2) + '%' : 'N/A'}</div>
        </div>
        <div class="stat-card emerald">
          <div class="stat-label">DỰ BÁO ${fcMonthLabel} (Bottom-up)</div>
          <div class="stat-value">${this.formatNum(aggFc)}</div>
          <div class="stat-change">MAPE: ${buMAPE !== null ? buMAPE.toFixed(2) + '%' : 'N/A'}</div>
        </div>
        <div class="stat-card ${(tdMAPE != null && buMAPE != null) ? (tdMAPE <= buMAPE ? 'electric' : 'emerald') : 'violet'}">
          <div class="stat-label">KHUYẾN NGHỊ</div>
          <div class="stat-value" style="font-size:1.1rem">${
            (tdMAPE != null && buMAPE != null) 
              ? (tdMAPE <= buMAPE ? '✅ Cách 1 (Top-down)' : '✅ Cách 2 (Bottom-up)')
              : 'Chưa đủ dữ liệu'
          }</div>
          <div class="stat-change">Chênh lệch: ${fc > 0 ? ((aggFc - fc) / fc * 100).toFixed(2) + '%' : 'N/A'}</div>
        </div>
      </div>
    `;

    // ═══ FORECAST CHART ═══
    const sysData = system === 'under1m' ? data.under1m : data.over1m;
    if (sysResult.decomposition) {
      Charts.renderForecastChart(`${prefix}-chart-forecast`, data, sysResult.decomposition, sysResult.forecast, label);
    }

    // ═══ COMPARISON TABLE: Top-down vs Bottom-up (per sub-component) ═══
    const compTableBody = document.getElementById(`${prefix}-comparison-table-body`);
    if (compTableBody) {
      // Build items: total + each sub-component
      const items = [];
      
      // Row 1: Total for this subsystem
      items.push({
        name: `Tổng ${label}`,
        td: fc,
        bu: aggFc,
        tdM: tdMAPE,
        buM: buMAPE,
        isBold: true
      });

      // Row 2+: Each sub-component
      const subNames = system === 'under1m' ? data.under1m.subNames : data.over1m.subNames;
      for (const name of subNames) {
        const subResult = subResults[name];
        if (!subResult) continue;
        let subFc = subResult.forecast?.[0]?.forecast;
        if (subFc == null || !isFinite(subFc)) subFc = subResult.simpleForecast || subResult.lastValue || 0;
        items.push({
          name,
          td: '—', // sub-components don't have individual top-down
          bu: subFc,
          tdM: null,
          buM: subResult.mape,
          isSubItem: true
        });
      }

      let rows = '';
      for (const item of items) {
        const pctDiff = (item.td !== '—' && item.td > 0) ? ((item.bu - item.td) / item.td * 100) : null;
        const diffSign = pctDiff !== null && pctDiff >= 0 ? '+' : '';
        const diffClass = pctDiff === null ? '' : Math.abs(pctDiff) <= 2 ? 'positive' : Math.abs(pctDiff) <= 5 ? '' : 'negative';
        const fmtMAPE = (v) => v != null ? v.toFixed(2) + '%' : 'N/A';
        const mapeClass = (v) => v == null ? '' : v <= 3 ? 'positive' : v <= 5 ? '' : 'negative';
        let recommend = '—', rStyle = 'color:var(--text-muted)';
        if (item.tdM != null && item.buM != null) {
          if (item.tdM < item.buM) { recommend = '✅ Cách 1'; rStyle = 'color:var(--electric);font-weight:700'; }
          else if (item.buM < item.tdM) { recommend = '✅ Cách 2'; rStyle = 'color:var(--emerald);font-weight:700'; }
          else { recommend = '≈'; }
        }
        const nameStyle = item.isBold ? 'font-weight:700' : item.isSubItem ? 'padding-left:1.5rem;font-size:0.85rem' : '';
        rows += `<tr>
          <td style="${nameStyle}">${item.isBold ? '📊 ' : ''}${item.name}</td>
          <td style="color:var(--electric);font-weight:600">${item.td === '—' ? '—' : this.formatNum(item.td)}</td>
          <td class="${mapeClass(item.tdM)}">${fmtMAPE(item.tdM)}</td>
          <td style="color:var(--emerald);font-weight:600">${this.formatNum(item.bu)}</td>
          <td class="${mapeClass(item.buM)}">${fmtMAPE(item.buM)}</td>
          <td class="${diffClass}">${pctDiff !== null ? diffSign + pctDiff.toFixed(2) + '%' : '—'}</td>
          <td style="${rStyle}">${recommend}</td>
        </tr>`;
      }
      compTableBody.innerHTML = rows;

      // ═══ COMPARISON CHART ═══
      const chartItems = items.filter(i => i.isBold); // Only total row for chart
      Charts.createChart(`${prefix}-chart-comparison`, {
        type: 'bar',
        data: {
          labels: [`${label}`],
          datasets: [
            { label: 'Cách 1: Top-down', data: [fc], backgroundColor: 'rgba(14,165,233,0.7)', borderColor: '#0EA5E9', borderWidth: 1, borderRadius: 6, yAxisID: 'y' },
            { label: 'Cách 2: Bottom-up', data: [aggFc], backgroundColor: 'rgba(16,185,129,0.7)', borderColor: '#10B981', borderWidth: 1, borderRadius: 6, yAxisID: 'y' },
            { label: 'MAPE C1 (%)', data: [tdMAPE], type: 'line', borderColor: '#60a5fa', backgroundColor: '#60a5fa', borderWidth: 2, borderDash: [5, 3], pointRadius: 8, pointBackgroundColor: '#60a5fa', pointBorderColor: '#fff', pointBorderWidth: 2, yAxisID: 'y1' },
            { label: 'MAPE C2 (%)', data: [buMAPE], type: 'line', borderColor: '#34d399', backgroundColor: '#34d399', borderWidth: 2, borderDash: [5, 3], pointRadius: 8, pointBackgroundColor: '#34d399', pointBorderColor: '#fff', pointBorderWidth: 2, yAxisID: 'y1' }
          ]
        },
        options: {
          ...Charts.defaultOptions(`So sánh dự báo ${label} — ${fcMonthLabel}`),
          scales: {
            x: Charts.defaultOptions().scales.x,
            y: { ...Charts.defaultOptions().scales.y, position: 'left', title: { display: true, text: 'Sản lượng (kWh)', color: '#94A3B8', font: { size: 10 } } },
            y1: { position: 'right', min: 0, grid: { drawOnChartArea: false }, ticks: { color: '#94A3B8', font: { size: 10, family: 'JetBrains Mono' }, callback: v => v.toFixed(1) + '%' }, title: { display: true, text: 'MAPE (%)', color: '#94A3B8', font: { size: 10 } } }
          },
          plugins: { ...Charts.defaultOptions().plugins, tooltip: { ...Charts.defaultOptions().plugins.tooltip, callbacks: { label: ctx => ctx.dataset.yAxisID === 'y1' ? ` ${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(2)}%` : ` ${ctx.dataset.label}: ${Math.round(ctx.parsed.y).toLocaleString('vi-VN')} kWh` } } }
        }
      });
    }

    // ═══ FORECAST DETAIL TABLE ═══
    let rows = '';
    const sorted = Object.entries(subResults).sort((a, b) => (b[1].lastValue || 0) - (a[1].lastValue || 0));
    for (const [name, result] of sorted) {
      let fcVal = result.forecast?.[0]?.forecast;
      if (fcVal == null || !isFinite(fcVal)) fcVal = result.simpleForecast;
      if (fcVal == null || !isFinite(fcVal)) fcVal = result.lastValue || 0;
      const mape = result.mape;
      const method = result.bestMethod || (result.hasEnoughData ? 'Phân rã chuỗi TG' : 'TB mùa vụ');
      const mapeClass = mape !== null && mape <= 3 ? 'positive' : mape !== null && mape <= 5 ? '' : mape !== null ? 'negative' : '';
      rows += `<tr>
        <td>${name}</td>
        <td class="highlight">${this.formatNum(fcVal)}</td>
        <td>${this.formatNum(result.lastValue)}</td>
        <td class="${mapeClass}">${mape !== null ? mape.toFixed(2) + '%' : 'N/A'}</td>
        <td style="font-size:0.78rem;color:var(--sky)">${method}</td>
      </tr>`;
    }
    document.getElementById(`${prefix}-forecast-table-body`).innerHTML = rows;
  },

  // ═══════════════════════════════════════════
  // SUBSYSTEM: EVALUATION
  // ═══════════════════════════════════════════

  renderSubsystemEval(system) {
    if (!this.data || !this.analysisResults) return;
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const sysResult = system === 'under1m' ? this.analysisResults.under1m : this.analysisResults.over1m;
    const sysData = system === 'under1m' ? this.data.under1m : this.data.over1m;
    const label = system === 'under1m' ? 'Dưới 1 triệu' : 'Trên 1 triệu';

    // Metrics
    const mape = sysResult.mape;
    const mape6 = sysResult.mape6;
    const quality = Forecaster.getQualityLevel(mape);
    const qualityText = { excellent: 'Xuất sắc', good: 'Tốt', acceptable: 'Chấp nhận', fair: 'Trung bình', poor: 'Cần cải thiện', unknown: 'N/A' };

    document.getElementById(`${prefix}-eval-metrics`).innerHTML = `
      <div class="stats-grid">
        <div class="stat-card ${mape <= 1.5 ? 'emerald' : mape <= 3 ? 'amber' : 'rose'}">
          <div class="stat-label">MAPE 12 THÁNG</div>
          <div class="stat-value">${mape !== null ? mape.toFixed(2) + '%' : 'N/A'}</div>
          <div class="stat-change">${qualityText[quality] || 'N/A'}</div>
        </div>
        <div class="stat-card electric">
          <div class="stat-label">MAPE 6 THÁNG</div>
          <div class="stat-value">${mape6 !== null ? mape6.toFixed(2) + '%' : 'N/A'}</div>
        </div>
        <div class="stat-card violet">
          <div class="stat-label">PHƯƠNG PHÁP</div>
          <div class="stat-value" style="font-size:1rem">${sysResult.bestMethod || 'Phân rã chuỗi TG'}</div>
        </div>
      </div>
    `;

    // Backtest chart
    if (sysResult.backtest?.errors?.length) {
      Charts.renderBacktestChart(`${prefix}-chart-backtest`, this.data, sysResult.backtest, label);
      Charts.renderErrorChart(`${prefix}-chart-error`, sysResult.backtest, `Phân bổ sai số — ${label}`);

      // Backtest table
      let tRows = '';
      for (const e of sysResult.backtest.errors) {
        const pctErr = e.actual > 0 ? (Math.abs(e.predicted - e.actual) / e.actual * 100) : 0;
        const cls = pctErr <= 1.5 ? 'positive' : pctErr <= 3 ? '' : 'negative';
        tRows += `<tr>
          <td>${e.month || ''}</td>
          <td>${this.formatNum(e.actual)}</td>
          <td>${this.formatNum(e.predicted)}</td>
          <td>${this.formatNum(Math.abs(e.predicted - e.actual))}</td>
          <td class="${cls}">${pctErr.toFixed(2)}%</td>
        </tr>`;
      }
      document.getElementById(`${prefix}-backtest-table-body`).innerHTML = tRows;
    }
  },

  // ═══════════════════════════════════════════
  // SUBSYSTEM: COMPONENTS DETAIL
  // ═══════════════════════════════════════════

  renderSubsystemComponents(system) {
    if (!this.data || !this.analysisResults) return;
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const data = this.data;
    const sysData = system === 'under1m' ? data.under1m : data.over1m;
    const subResults = system === 'under1m' ? this.analysisResults.under1mSub : this.analysisResults.over1mSub;
    const lastIdx = data.totalValues.length - 1;

    // Component list
    const sortedComps = sysData.subNames
      .filter(n => data.components[n])
      .map(name => ({ name, lastValue: data.components[name][lastIdx] || 0, result: subResults[name] }))
      .sort((a, b) => b.lastValue - a.lastValue);

    let listHTML = '';
    for (const comp of sortedComps) {
      const mape = comp.result?.mape;
      const mapeColor = mape !== null ? (mape <= 3 ? 'var(--emerald)' : mape <= 10 ? 'var(--amber)' : 'var(--rose)') : 'var(--text-muted)';
      const fc = comp.result?.hasEnoughData && comp.result?.forecast ? comp.result.forecast[0].forecast : (comp.result?.simpleForecast || 0);
      listHTML += `
        <div class="component-item" data-comp="${comp.name}" data-system="${system}" style="padding:10px 12px;border-bottom:1px solid var(--border);cursor:pointer;transition:background 0.2s;" onmouseenter="this.style.background='var(--bg-card-hover)'" onmouseleave="this.style.background='transparent'">
          <div style="font-weight:600;font-size:0.85rem;margin-bottom:2px;">${comp.name}</div>
          <div style="display:flex;justify-content:space-between;font-size:0.75rem;color:var(--text-muted);">
            <span>${this.formatNum(comp.lastValue)}</span>
            <span style="color:${mapeColor}">MAPE: ${mape !== null ? mape.toFixed(1) + '%' : 'N/A'}</span>
          </div>
        </div>
      `;
    }
    document.getElementById(`${prefix}-component-list`).innerHTML = listHTML;

    // Click handler
    document.querySelectorAll(`#${prefix}-component-list .component-item`).forEach(el => {
      el.addEventListener('click', () => {
        const name = el.dataset.comp;
        this.renderComponentDetail(system, name);
      });
    });
  },

  renderComponentDetail(system, name) {
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const data = this.data;
    const values = data.components[name];
    const subResults = system === 'under1m' ? this.analysisResults.under1mSub : this.analysisResults.over1mSub;
    const result = subResults[name];
    if (!values || !result) return;

    const lastParsed = data.parsedMonths[data.parsedMonths.length - 1];
    const fcMonthNum = (lastParsed.month % 12) + 1;
    const fcYearNum = fcMonthNum === 1 ? lastParsed.year + 1 : lastParsed.year;
    const fc = result.hasEnoughData && result.forecast ? result.forecast[0].forecast : (result.simpleForecast || 0);
    const canvasId1 = `${prefix}-comp-chart-${name.replace(/\s+/g, '_')}`;
    const canvasId2 = `${prefix}-comp-year-${name.replace(/\s+/g, '_')}`;

    document.getElementById(`${prefix}-component-detail`).innerHTML = `
      <div class="card">
        <div class="card-header"><div class="card-title"><span class="icon">📊</span> ${name}</div></div>
        <div class="stats-grid" style="margin-bottom:1rem">
          <div class="stat-card electric">
            <div class="stat-label">GIÁ TRỊ GẦN NHẤT</div>
            <div class="stat-value">${this.formatNum(result.lastValue)}</div>
          </div>
          <div class="stat-card violet">
            <div class="stat-label">DỰ BÁO T${fcMonthNum}/${fcYearNum}</div>
            <div class="stat-value">${this.formatNum(fc)}</div>
          </div>
          <div class="stat-card ${result.mape <= 5 ? 'emerald' : 'rose'}">
            <div class="stat-label">MAPE</div>
            <div class="stat-value">${result.mape !== null ? result.mape.toFixed(2) + '%' : 'N/A'}</div>
          </div>
        </div>
        <div class="chart-container" style="min-height:300px"><canvas id="${canvasId1}"></canvas></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title"><span class="icon">📅</span> So sánh theo năm</div></div>
        <div class="chart-container"><canvas id="${canvasId2}"></canvas></div>
      </div>
    `;

    // Line chart
    const fcData = new Array(data.monthLabels.length + 1).fill(null);
    fcData[data.monthLabels.length - 1] = values[values.length - 1];
    fcData[data.monthLabels.length] = fc;
    Charts.createChart(canvasId1, {
      type: 'line',
      data: {
        labels: [...data.monthLabels, `T${fcMonthNum}/${fcYearNum}`],
        datasets: [
          { label: name, data: [...values, null], borderColor: '#0EA5E9', borderWidth: 2, tension: 0.3, pointRadius: 1 },
          { label: 'Dự báo', data: fcData, borderColor: '#F43F5E', borderWidth: 2.5, borderDash: [8, 4], tension: 0, pointRadius: fcData.map(v => v !== null ? 6 : 0), pointBackgroundColor: '#F43F5E', pointBorderColor: '#fff', pointBorderWidth: 2, fill: false, spanGaps: true }
        ]
      },
      options: Charts.defaultOptions(name)
    });

    // Year comparison
    const ys = DataParser.getYearlySummary(values, data.parsedMonths);
    Charts.renderYearComparisonChart(canvasId2, ys, `So sánh: ${name}`, { month: fcMonthNum, year: fcYearNum, value: fc });
  },

  // ═══════════════════════════════════════════
  // UTILITIES
  // ═══════════════════════════════════════════

  formatNum(val) {
    if (val === null || val === undefined || isNaN(val)) return '—';
    return Math.round(val).toLocaleString('vi-VN');
  },

  showLoading(text = 'Đang xử lý...') {
    const overlay = document.getElementById('loading-overlay');
    const textEl = document.getElementById('loading-text');
    if (overlay) overlay.style.display = 'flex';
    if (textEl) textEl.textContent = text;
  },

  hideLoading() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.style.display = 'none';
  },

  showNotification(title, message, type = 'info') {
    // Remove old notifications
    document.querySelectorAll('.notification').forEach(n => n.remove());

    const colors = { success: 'var(--emerald)', error: 'var(--rose)', info: 'var(--electric)' };
    const notif = document.createElement('div');
    notif.className = 'notification';
    notif.style.cssText = `position:fixed;top:80px;right:20px;z-index:1000;padding:16px 24px;background:var(--bg-card);border:1px solid ${colors[type]};border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,0.5);max-width:400px;animation:fadeIn 0.3s ease;backdrop-filter:blur(20px);`;
    notif.innerHTML = `<div style="font-weight:700;color:${colors[type]};margin-bottom:4px">${title}</div><div style="font-size:0.85rem;color:var(--text-secondary)">${message}</div>`;
    document.body.appendChild(notif);

    setTimeout(() => {
      notif.style.opacity = '0';
      notif.style.transition = 'opacity 0.3s ease';
      setTimeout(() => notif.remove(), 300);
    }, 5000);
  },

  // ═══════════════════════════════════════════
  // MODEL COMPETITION TAB
  // ═══════════════════════════════════════════

  renderModelCompetition(system) {
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const isUnder = system === 'under1m';
    const subResults = isUnder ? this.analysisResults.under1mSub : this.analysisResults.over1mSub;
    const mainResult = isUnder ? this.analysisResults.under1m : this.analysisResults.over1m;
    const { monthNumbers, components } = this.data;

    // Populate component selector
    const select = document.getElementById(`${prefix}-model-component-select`);
    if (select) {
      const mainKey = isUnder ? 'under1m' : 'over1m';
      select.innerHTML = `<option value="${mainKey}">Tổng ${isUnder ? 'dưới' : 'trên'} 1 triệu</option>`;
      for (const name of Object.keys(subResults)) {
        const short = name.length > 40 ? name.substring(0, 40) + '...' : name;
        select.innerHTML += `<option value="${name}">${short}</option>`;
      }
      select.addEventListener('change', () => {
        this.renderModelRanking(system, select.value);
      });
    }

    // Initial render for main total
    this.renderModelRanking(system, isUnder ? 'under1m' : 'over1m');

    // Setup search
    const searchInput = document.getElementById(`${prefix}-model-search`);
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        const filter = searchInput.value.toLowerCase();
        const rows = document.querySelectorAll(`#${prefix}-model-ranking-body tr`);
        rows.forEach(row => {
          const text = row.textContent.toLowerCase();
          row.style.display = text.includes(filter) ? '' : 'none';
        });
      });
    }
  },

  renderModelRanking(system, componentKey) {
    const prefix = system === 'under1m' ? 'u1m' : 'o1m';
    const isUnder = system === 'under1m';
    const { monthNumbers, components, under1m, over1m } = this.data;

    // Get values for the selected component
    let values, months;
    if (componentKey === 'under1m') {
      values = under1m.total; months = monthNumbers;
    } else if (componentKey === 'over1m') {
      values = over1m.total; months = monthNumbers;
    } else {
      values = components[componentKey] || [];
      months = monthNumbers;
      // Trim leading zeros for over1m customers
      if (!isUnder) {
        let startIdx = 0;
        for (let i = 0; i < values.length - 2; i++) {
          if (values[i] > 0 && values[i + 1] > 0 && values[i + 2] > 0) { startIdx = i; break; }
        }
        values = values.slice(startIdx);
        months = months.slice(startIdx);
      }
    }

    if (!values || values.length < 12) {
      document.getElementById(`${prefix}-model-ranking-body`).innerHTML =
        '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">Không đủ dữ liệu</td></tr>';
      return;
    }

    const holdout = Math.min(12, Math.floor(values.length * 0.3));
    const lastMonth = months[months.length - 1];
    const targetMonth = ((lastMonth) % 12) + 1;

    // Run all 15 methods
    const methodEntries = Forecaster._getMethodEntries();
    const results = [];

    for (const entry of methodEntries) {
      const bt = Forecaster.backtestMethod(entry.fn, values, months, holdout);
      let forecast = null;
      try {
        const pred = entry.fn(values, months, targetMonth, 1);
        forecast = pred[0];
      } catch (e) { forecast = null; }

      results.push({
        name: entry.name, key: entry.key,
        mape: bt.mape, rmse: bt.rmse, smape: bt.smape,
        forecast: forecast
      });
    }

    // Compute weighted scores
    const maxMAPE = Math.max(...results.filter(r => r.mape !== null).map(r => r.mape), 1);
    const maxRMSE = Math.max(...results.filter(r => r.rmse !== null).map(r => r.rmse), 1);
    results.forEach(r => {
      if (r.mape === null) { r.score = Infinity; return; }
      r.score = 0.5 * (r.mape / maxMAPE) + 0.3 * ((r.rmse || 0) / maxRMSE) + 0.2 * ((r.smape || 0) / 100);
    });
    results.sort((a, b) => (a.score === Infinity ? 999 : a.score) - (b.score === Infinity ? 999 : b.score));

    // Render table
    const tbody = document.getElementById(`${prefix}-model-ranking-body`);
    tbody.innerHTML = results.map((r, i) => {
      const rank = i + 1;
      const rankClass = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : 'other';
      const mapeClass = r.mape !== null ? (r.mape <= 3 ? 'mape-good' : r.mape <= 10 ? 'mape-warning' : 'mape-bad') : '';
      const scorePct = r.score !== Infinity ? Math.max(5, 100 - r.score * 100) : 0;
      const scoreColor = rank <= 3 ? 'var(--emerald)' : rank <= 8 ? 'var(--amber)' : 'var(--rose)';

      return `<tr class="${rank <= 3 ? 'mape-gradient-good' : ''}">
        <td><span class="model-rank ${rankClass}">${rank}</span></td>
        <td style="font-weight:${rank <= 3 ? '700' : '400'}">${r.name}</td>
        <td class="${mapeClass}" style="font-family:'JetBrains Mono',monospace;font-weight:600">${r.mape !== null ? r.mape.toFixed(2) + '%' : '—'}</td>
        <td style="font-family:'JetBrains Mono',monospace">${r.rmse !== null ? Forecaster.formatNumber(Math.round(r.rmse)) : '—'}</td>
        <td style="font-family:'JetBrains Mono',monospace">${r.smape !== null ? r.smape.toFixed(2) + '%' : '—'}</td>
        <td>
          <div class="model-score-bar"><div class="model-score-fill" style="width:${scorePct}%;background:${scoreColor}"></div></div>
        </td>
        <td style="font-family:'JetBrains Mono',monospace;font-weight:600;color:var(--electric)">${r.forecast !== null ? Forecaster.formatNumber(r.forecast) : '—'}</td>
      </tr>`;
    }).join('');

    // Render comparison chart
    const chartData = results.filter(r => r.mape !== null).slice(0, 15);
    this.renderModelCompareChart(prefix, chartData);

    // Render confidence intervals
    const mainResult = (componentKey === 'under1m' || componentKey === 'over1m')
      ? (isUnder ? this.analysisResults.under1m : this.analysisResults.over1m)
      : (isUnder ? this.analysisResults.under1mSub : this.analysisResults.over1mSub)[componentKey];

    this.renderConfidenceInfo(prefix, mainResult, results[0]);
  },

  renderModelCompareChart(prefix, chartData) {
    const ctx = document.getElementById(`${prefix}-chart-model-compare`);
    if (!ctx) return;

    const chartKey = `${prefix}-model-compare`;
    if (Charts.instances[chartKey]) Charts.instances[chartKey].destroy();

    const colors = chartData.map((_, i) =>
      i === 0 ? '#10B981' : i === 1 ? '#22d3ee' : i === 2 ? '#38BDF8' :
      i < 8 ? '#F59E0B' : '#F43F5E'
    );

    Charts.instances[chartKey] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: chartData.map(r => r.name),
        datasets: [{
          label: 'MAPE (%)',
          data: chartData.map(r => r.mape),
          backgroundColor: colors.map(c => c + '40'),
          borderColor: colors,
          borderWidth: 2,
          borderRadius: 6
        }]
      },
      options: {
        ...Charts.defaultOptions('MAPE so sánh 15 mô hình'),
        indexAxis: 'y',
        scales: {
          x: {
            title: { display: true, text: 'MAPE (%)', color: '#94A3B8' },
            ticks: { color: '#94A3B8' },
            grid: { color: 'rgba(148,163,184,0.1)' }
          },
          y: {
            ticks: { color: '#94A3B8', font: { size: 10 } },
            grid: { display: false }
          }
        }
      }
    });
  },

  renderConfidenceInfo(prefix, result, bestModel) {
    const container = document.getElementById(`${prefix}-confidence-info`);
    if (!container) return;

    const ci = result?.confidenceInterval;
    if (!ci) {
      container.innerHTML = `
        <div style="text-align:center; padding:1rem;">
          <div style="font-size:2rem;margin-bottom:0.5rem;">🎯</div>
          <div style="font-weight:700;color:var(--text-primary);margin-bottom:0.5rem;">
            Dự báo: ${Forecaster.formatNumber(result?.forecast?.[0]?.forecast)} kWh
          </div>
          <div style="color:var(--text-muted);font-size:0.85rem;">
            Phương pháp: ${result?.bestMethod || bestModel?.name || 'N/A'}
          </div>
          <div style="color:var(--text-muted);font-size:0.8rem;margin-top:0.5rem;">
            Khoảng tin cậy chưa khả dụng (cần ≥24 tháng dữ liệu)
          </div>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div style="text-align:center;">
        <div style="font-size:2rem;margin-bottom:0.5rem;">🎯</div>
        <div style="font-weight:700;color:var(--text-primary);font-size:1.3rem;margin-bottom:0.5rem;font-family:'JetBrains Mono',monospace;">
          ${Forecaster.formatNumber(ci.point)} kWh
        </div>
        <div style="color:var(--text-muted);font-size:0.85rem;margin-bottom:1rem;">
          ${result?.bestMethod || 'Best Model'} • σ = ${Forecaster.formatNumber(Math.round(ci.residualStd))}
        </div>
        <div style="display:flex;flex-direction:column;gap:0.5rem;max-width:320px;margin:0 auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="ci-badge ci-50">50% CI</span>
            <span style="font-family:'JetBrains Mono',monospace;font-size:0.8rem;color:var(--text-secondary);">
              ${Forecaster.formatNumber(ci.ci50[0])} — ${Forecaster.formatNumber(ci.ci50[1])}
            </span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="ci-badge ci-80">80% CI</span>
            <span style="font-family:'JetBrains Mono',monospace;font-size:0.8rem;color:var(--text-secondary);">
              ${Forecaster.formatNumber(ci.ci80[0])} — ${Forecaster.formatNumber(ci.ci80[1])}
            </span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="ci-badge ci-95">95% CI</span>
            <span style="font-family:'JetBrains Mono',monospace;font-size:0.8rem;color:var(--text-secondary);">
              ${Forecaster.formatNumber(ci.ci95[0])} — ${Forecaster.formatNumber(ci.ci95[1])}
            </span>
          </div>
        </div>
        <div style="color:var(--text-muted);font-size:0.75rem;margin-top:0.75rem;">
          Bootstrap ${ci.nBoot} replications
        </div>
      </div>`;
  }
};

// Boot
document.addEventListener('DOMContentLoaded', () => App.init());

