/**
 * charts.js
 * Chart rendering using Chart.js with premium dark theme styling
 */

const Charts = {
  instances: {},

  // Color palette for components
  COLORS: [
    '#0EA5E9', '#F59E0B', '#10B981', '#F43F5E', '#8B5CF6',
    '#22d3ee', '#f97316', '#34d399', '#fb7185', '#a78bfa',
    '#06b6d4', '#eab308', '#14b8a6', '#e11d48', '#7c3aed',
    '#38bdf8', '#fbbf24', '#6ee7b7', '#f87171', '#c084fc'
  ],

  /**
   * Default chart options with dark theme
   */
  defaultOptions(title = '') {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: !!title,
          text: title,
          color: '#F1F5F9',
          font: { size: 14, weight: '600', family: 'Inter' },
          padding: { bottom: 16 }
        },
        legend: {
          position: 'bottom',
          labels: {
            color: '#94A3B8',
            font: { size: 11, family: 'Inter' },
            padding: 16,
            usePointStyle: true,
            pointStyleWidth: 10
          }
        },
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.95)',
          titleColor: '#F1F5F9',
          bodyColor: '#94A3B8',
          borderColor: 'rgba(148, 163, 184, 0.2)',
          borderWidth: 1,
          cornerRadius: 8,
          padding: 12,
          titleFont: { size: 12, weight: '600', family: 'Inter' },
          bodyFont: { size: 11, family: 'JetBrains Mono' },
          callbacks: {
            label: (ctx) => {
              const val = ctx.parsed.y;
              return ` ${ctx.dataset.label}: ${Math.round(val).toLocaleString('vi-VN')} kWh`;
            }
          }
        }
      },
      scales: {
        x: {
          ticks: { color: '#64748B', font: { size: 10, family: 'Inter' }, maxRotation: 45 },
          grid: { color: 'rgba(148, 163, 184, 0.06)', drawBorder: false }
        },
        y: {
          ticks: {
            color: '#64748B',
            font: { size: 10, family: 'JetBrains Mono' },
            callback: (val) => (val / 1000000).toFixed(1) + 'M'
          },
          grid: { color: 'rgba(148, 163, 184, 0.06)', drawBorder: false }
        }
      },
      interaction: {
        intersect: false,
        mode: 'index'
      }
    };
  },

  /**
   * Create or update a chart instance
   */
  createChart(canvasId, config) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;

    // Destroy existing instance
    if (this.instances[canvasId]) {
      this.instances[canvasId].destroy();
    }

    const ctx = canvas.getContext('2d');
    this.instances[canvasId] = new Chart(ctx, config);
    return this.instances[canvasId];
  },

  /**
   * Overview chart: Total production over time with under/over 1M stacked
   */
  renderOverviewChart(canvasId, data, forecastInfo) {
    const labels = [...data.monthLabels];
    const totalData = [...data.totalValues];
    const underData = [...data.under1m.total];
    const overData = [...data.over1m.total];

    // Forecast dashed datasets
    const totalFcData = new Array(totalData.length).fill(null);
    const underFcData = new Array(underData.length).fill(null);
    const overFcData = new Array(overData.length).fill(null);

    // Add forecast point if available
    if (forecastInfo) {
      const fcLabel = forecastInfo.monthLabel || 'Dự báo';
      labels.push(fcLabel);

      // Connect last actual to forecast (bridge point)
      totalFcData[totalData.length - 1] = totalData[totalData.length - 1];
      underFcData[underData.length - 1] = underData[underData.length - 1];
      overFcData[overData.length - 1] = overData[overData.length - 1];

      totalFcData.push(forecastInfo.total);
      underFcData.push(forecastInfo.under1m);
      overFcData.push(forecastInfo.over1m);

      totalData.push(null);
      underData.push(null);
      overData.push(null);
    }

    const datasets = [
      {
        label: 'Tổng sản lượng',
        data: totalData,
        borderColor: '#0EA5E9',
        backgroundColor: 'rgba(14, 165, 233, 0.1)',
        borderWidth: 2,
        fill: false,
        tension: 0.3,
        pointRadius: 0,
        pointHoverRadius: 5
      },
      {
        label: 'Dưới 1 triệu',
        data: underData,
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 1.5,
        fill: false,
        tension: 0.3,
        pointRadius: 0,
        pointHoverRadius: 4
      },
      {
        label: 'Trên 1 triệu',
        data: overData,
        borderColor: '#F59E0B',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        borderWidth: 1.5,
        fill: false,
        tension: 0.3,
        pointRadius: 0,
        pointHoverRadius: 4
      }
    ];

    // Add forecast dashed lines if forecast exists
    if (forecastInfo) {
      datasets.push(
        {
          label: 'DB: Tổng',
          data: totalFcData,
          borderColor: '#0EA5E9',
          borderWidth: 2.5,
          borderDash: [8, 4],
          fill: false,
          tension: 0,
          pointRadius: totalFcData.map(v => v !== null ? 7 : 0),
          pointBackgroundColor: '#0EA5E9',
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          spanGaps: true
        },
        {
          label: 'DB: Dưới 1tr',
          data: underFcData,
          borderColor: '#10B981',
          borderWidth: 2,
          borderDash: [8, 4],
          fill: false,
          tension: 0,
          pointRadius: underFcData.map(v => v !== null ? 6 : 0),
          pointBackgroundColor: '#10B981',
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          spanGaps: true
        },
        {
          label: 'DB: Trên 1tr',
          data: overFcData,
          borderColor: '#F59E0B',
          borderWidth: 2,
          borderDash: [8, 4],
          fill: false,
          tension: 0,
          pointRadius: overFcData.map(v => v !== null ? 6 : 0),
          pointBackgroundColor: '#F59E0B',
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          spanGaps: true
        }
      );
    }
    
    const config = {
      type: 'line',
      data: { labels, datasets },
      options: this.defaultOptions('Sản lượng điện thương phẩm theo tháng')
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Stacked area chart for composition
   */
  renderCompositionChart(canvasId, data) {
    const labels = data.monthLabels;
    
    const config = {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Dưới 1 triệu',
            data: data.under1m.total,
            backgroundColor: 'rgba(16, 185, 129, 0.7)',
            borderColor: '#10B981',
            borderWidth: 1
          },
          {
            label: 'Trên 1 triệu',
            data: data.over1m.total,
            backgroundColor: 'rgba(245, 158, 11, 0.7)',
            borderColor: '#F59E0B',
            borderWidth: 1
          }
        ]
      },
      options: {
        ...this.defaultOptions('Cơ cấu sản lượng: Dưới 1 triệu vs Trên 1 triệu'),
        scales: {
          ...this.defaultOptions().scales,
          x: {
            ...this.defaultOptions().scales.x,
            stacked: true
          },
          y: {
            ...this.defaultOptions().scales.y,
            stacked: true
          }
        }
      }
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Decomposition chart: Actual, CMA/Trend, and Deseasonalized
   */
  renderDecompositionChart(canvasId, data, decomp, componentName) {
    const labels = data.monthLabels;
    
    const datasets = [
      {
        label: 'Thực tế',
        data: decomp.values,
        borderColor: '#0EA5E9',
        backgroundColor: 'rgba(14, 165, 233, 0.05)',
        borderWidth: 2,
        fill: false,
        tension: 0.2,
        pointRadius: 1.5,
        pointHoverRadius: 5
      },
      {
        label: 'Trung bình động 12T (CMA)',
        data: decomp.cma,
        borderColor: '#F59E0B',
        borderWidth: 2,
        borderDash: [6, 4],
        fill: false,
        tension: 0.3,
        pointRadius: 0,
        spanGaps: true
      },
      {
        label: `Xu hướng (${decomp.trend.type})`,
        data: decomp.trendValues.map((v, i) => v * decomp.seasonalIndices[data.monthNumbers[i]]),
        borderColor: '#F43F5E',
        borderWidth: 1.5,
        borderDash: [3, 3],
        fill: false,
        tension: 0.4,
        pointRadius: 0
      }
    ];

    const config = {
      type: 'line',
      data: { labels, datasets },
      options: this.defaultOptions(`Phân rã chuỗi thời gian: ${componentName}`)
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Seasonal indices bar chart
   */
  renderSeasonalChart(canvasId, seasonalIndices, title = 'Chỉ số mùa vụ theo tháng') {
    const months = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
    const values = months.map((_, i) => seasonalIndices[i + 1] || 1);
    const colors = values.map(v => {
      if (v > 1.05) return 'rgba(244, 63, 94, 0.7)';
      if (v < 0.95) return 'rgba(14, 165, 233, 0.7)';
      return 'rgba(148, 163, 184, 0.5)';
    });
    const borderColors = values.map(v => {
      if (v > 1.05) return '#F43F5E';
      if (v < 0.95) return '#0EA5E9';
      return '#94A3B8';
    });

    const config = {
      type: 'bar',
      data: {
        labels: months,
        datasets: [{
          label: 'Chỉ số mùa vụ',
          data: values,
          backgroundColor: colors,
          borderColor: borderColors,
          borderWidth: 1,
          borderRadius: 6
        }]
      },
      options: {
        ...this.defaultOptions(title),
        plugins: {
          ...this.defaultOptions(title).plugins,
          tooltip: {
            ...this.defaultOptions().plugins.tooltip,
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(4)}`
            }
          },
          annotation: {
            annotations: {
              baseline: {
                type: 'line',
                yMin: 1,
                yMax: 1,
                borderColor: 'rgba(148, 163, 184, 0.3)',
                borderWidth: 1,
                borderDash: [5, 5]
              }
            }
          }
        },
        scales: {
          ...this.defaultOptions().scales,
          y: {
            ...this.defaultOptions().scales.y,
            min: Math.min(...values) * 0.9,
            max: Math.max(...values) * 1.05,
            ticks: {
              color: '#64748B',
              font: { size: 10, family: 'JetBrains Mono' },
              callback: (val) => val.toFixed(2)
            }
          }
        }
      }
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Forecast chart: historical + predicted with confidence indication
   */
  renderForecastChart(canvasId, data, decomp, forecasts, componentName) {
    const labels = [...data.monthLabels];
    const actualData = [...decomp.values];
    const forecastData = new Array(actualData.length).fill(null);
    const trendData = decomp.trendValues.map((v, i) => v * decomp.seasonalIndices[data.monthNumbers[i]]);

    // Add forecast points
    for (const fc of forecasts) {
      labels.push(fc.monthLabel);
      actualData.push(null);
      forecastData.push(fc.forecast);
      trendData.push(fc.trend * fc.seasonal);
    }

    // Connect last actual to forecast
    if (forecasts.length > 0) {
      forecastData[actualData.length - forecasts.length - 1] = actualData[actualData.length - forecasts.length - 1];
    }

    const config = {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Thực tế',
            data: actualData,
            borderColor: '#0EA5E9',
            backgroundColor: 'rgba(14, 165, 233, 0.1)',
            borderWidth: 2,
            fill: false,
            tension: 0.2,
            pointRadius: 1,
            spanGaps: false
          },
          {
            label: 'Dự báo',
            data: forecastData,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            borderWidth: 2.5,
            borderDash: [6, 4],
            fill: false,
            tension: 0.2,
            pointRadius: 6,
            pointBackgroundColor: '#10B981',
            pointBorderColor: '#fff',
            pointBorderWidth: 2,
            pointHoverRadius: 10,
            spanGaps: true
          }
        ]
      },
      options: this.defaultOptions(`Dự báo: ${componentName}`)
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Backtest chart: actual vs predicted for holdout period
   */
  renderBacktestChart(canvasId, backtestResult, title = 'Backtesting') {
    if (!backtestResult || !backtestResult.errors || backtestResult.errors.length === 0) return null;

    const labels = backtestResult.errors.map(e => e.monthLabel);
    const actuals = backtestResult.errors.map(e => e.actual);
    const predicted = backtestResult.errors.map(e => e.predicted);

    const config = {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Thực tế',
            data: actuals,
            borderColor: '#0EA5E9',
            borderWidth: 2,
            tension: 0.2,
            pointRadius: 4,
            pointBackgroundColor: '#0EA5E9',
            fill: false
          },
          {
            label: 'Dự báo (Backtest)',
            data: predicted,
            borderColor: '#F59E0B',
            borderWidth: 2,
            borderDash: [5, 3],
            tension: 0.2,
            pointRadius: 4,
            pointBackgroundColor: '#F59E0B',
            fill: false
          }
        ]
      },
      options: {
        ...this.defaultOptions(title),
        plugins: {
          ...this.defaultOptions(title).plugins,
          tooltip: {
            ...this.defaultOptions().plugins.tooltip,
            callbacks: {
              afterBody: (ctx) => {
                const idx = ctx[0].dataIndex;
                const err = backtestResult.errors[idx];
                return [`Sai số: ${err.pctError.toFixed(2)}%`];
              }
            }
          }
        }
      }
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Error distribution chart
   */
  renderErrorChart(canvasId, backtestResult) {
    if (!backtestResult || !backtestResult.errors) return null;

    const labels = backtestResult.errors.map(e => e.monthLabel);
    const pctErrors = backtestResult.errors.map(e => e.pctError);
    const colors = pctErrors.map(e => {
      if (e <= 1.5) return 'rgba(16, 185, 129, 0.7)';
      if (e <= 3) return 'rgba(245, 158, 11, 0.7)';
      return 'rgba(244, 63, 94, 0.7)';
    });

    const config = {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Sai số (%)',
          data: pctErrors,
          backgroundColor: colors,
          borderRadius: 4,
          borderWidth: 0
        }]
      },
      options: {
        ...this.defaultOptions('Sai số theo tháng (%)'),
        plugins: {
          ...this.defaultOptions().plugins,
          tooltip: {
            ...this.defaultOptions().plugins.tooltip,
            callbacks: {
              label: (ctx) => ` Sai số: ${ctx.parsed.y.toFixed(2)}%`
            }
          },
          annotation: {
            annotations: {
              target: {
                type: 'line',
                yMin: 1.5,
                yMax: 1.5,
                borderColor: 'rgba(244, 63, 94, 0.5)',
                borderWidth: 2,
                borderDash: [5, 5],
                label: {
                  display: true,
                  content: 'Mục tiêu: 1.5%',
                  position: 'end',
                  font: { size: 10 },
                  color: '#F43F5E'
                }
              }
            }
          }
        },
        scales: {
          ...this.defaultOptions().scales,
          y: {
            ...this.defaultOptions().scales.y,
            min: 0,
            ticks: {
              color: '#64748B',
              font: { size: 10, family: 'JetBrains Mono' },
              callback: (val) => val.toFixed(1) + '%'
            }
          }
        }
      }
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Year-over-year comparison chart (3 years)
   */
  renderYearComparisonChart(canvasId, yearlySummary, title = 'So sánh theo năm', forecastInfo = null) {
    const years = Object.keys(yearlySummary).sort().slice(-4);
    const months = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
    const colorSet = ['#64748B', '#F59E0B', '#0EA5E9', '#10B981', '#8B5CF6'];

    const datasets = years.map((year, idx) => ({
      label: `Năm ${year}`,
      data: months.map((_, m) => yearlySummary[year]?.[m + 1] || null),
      borderColor: colorSet[idx % colorSet.length],
      borderWidth: idx === years.length - 1 ? 2.5 : 1.5,
      tension: 0.3,
      pointRadius: idx === years.length - 1 ? 3 : 1,
      fill: false,
      spanGaps: true
    }));

    // Add forecast dashed point for the current year
    if (forecastInfo && forecastInfo.value > 0) {
      const fcMonth = forecastInfo.month; // 1-12
      const fcYear = forecastInfo.year;
      const latestYear = years[years.length - 1];

      // Build dashed forecast line: connects from last actual of current year to forecast point
      const fcData = new Array(12).fill(null);

      if (String(fcYear) === latestYear) {
        // Forecast month is in the same year as latest
        // Find last actual month
        for (let m = fcMonth - 2; m >= 0; m--) {
          if (yearlySummary[latestYear]?.[m + 1]) {
            fcData[m] = yearlySummary[latestYear][m + 1]; // bridge point
            break;
          }
        }
        fcData[fcMonth - 1] = forecastInfo.value;
      } else {
        // Forecast is in next year - extend from last month of current year
        // Connect Dec of current year to forecast month label
        const lastData = yearlySummary[latestYear]?.[12];
        if (lastData) fcData[11] = lastData;
        // Can't show in next year on same x-axis without extra label
        // Instead, show as annotation
      }

      datasets.push({
        label: `Dự báo T${fcMonth}/${fcYear}`,
        data: fcData,
        borderColor: '#F43F5E',
        borderWidth: 2.5,
        borderDash: [8, 4],
        tension: 0,
        pointRadius: fcData.map(v => v !== null ? 8 : 0),
        pointBackgroundColor: '#F43F5E',
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        fill: false,
        spanGaps: true
      });
    }

    const config = {
      type: 'line',
      data: { labels: months, datasets },
      options: this.defaultOptions(title)
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Component breakdown pie chart
   */
  renderPieChart(canvasId, componentValues, componentNames, title = '') {
    // Sort by value descending, take top 10 + "Others"
    const items = componentNames.map((name, i) => ({ name, value: componentValues[i] || 0 }))
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value);

    const topN = 10;
    const top = items.slice(0, topN);
    const otherSum = items.slice(topN).reduce((s, item) => s + item.value, 0);
    if (otherSum > 0) {
      top.push({ name: 'Khác', value: otherSum });
    }

    const config = {
      type: 'doughnut',
      data: {
        labels: top.map(t => t.name),
        datasets: [{
          data: top.map(t => t.value),
          backgroundColor: this.COLORS.slice(0, top.length),
          borderColor: 'rgba(10, 14, 26, 0.8)',
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: {
            display: !!title,
            text: title,
            color: '#F1F5F9',
            font: { size: 14, weight: '600', family: 'Inter' }
          },
          legend: {
            position: 'right',
            labels: {
              color: '#94A3B8',
              font: { size: 10, family: 'Inter' },
              padding: 8,
              usePointStyle: true
            }
          },
          tooltip: {
            ...this.defaultOptions().plugins.tooltip,
            callbacks: {
              label: (ctx) => {
                const val = ctx.parsed;
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
                return ` ${ctx.label}: ${Math.round(val).toLocaleString('vi-VN')} kWh (${pct}%)`;
              }
            }
          }
        }
      }
    };

    return this.createChart(canvasId, config);
  },

  /**
   * Destroy all chart instances
   */
  destroyAll() {
    for (const [id, instance] of Object.entries(this.instances)) {
      instance.destroy();
    }
    this.instances = {};
  }
};
