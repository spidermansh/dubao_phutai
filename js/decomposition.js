/**
 * decomposition.js
 * Multiplicative Time Series Decomposition Engine
 * Y(t) = T(t) × S(t) × I(t)
 */

const Decomposition = {

  /**
   * Centered Moving Average (CMA) for even period.
   * For period=12: CMA[t] = (0.5*Y[t-6] + Y[t-5] + ... + Y[t+5] + 0.5*Y[t+6]) / 12
   */
  centeredMovingAverage(values, period = 12) {
    const n = values.length;
    const half = period / 2;
    const cma = new Array(n).fill(null);

    for (let i = half; i < n - half; i++) {
      let sum = 0;
      for (let j = -half; j <= half; j++) {
        const weight = (j === -half || j === half) ? 0.5 : 1.0;
        sum += values[i + j] * weight;
      }
      cma[i] = sum / period;
    }
    return cma;
  },

  /**
   * Compute Seasonal-Irregular ratio: SI = Y / CMA
   */
  computeSI(values, cma) {
    return values.map((v, i) => {
      if (cma[i] !== null && cma[i] > 0 && v > 0) {
        return v / cma[i];
      }
      return null;
    });
  },

  /**
   * Compute Seasonal Indices from SI ratios.
   * Groups by month, computes (optionally weighted) average, normalizes sum=12.
   * 
   * Options:
   *   weightedYears: number of recent years to weight (default: 0 = equal weight)
   *   removeOutliers: boolean (default: true) - remove extreme SI values
   */
  computeSeasonalIndices(si, months, options = {}) {
    const { weightedYears = 0, removeOutliers = true } = options;

    // Group SI values by month
    const siByMonth = {};
    for (let m = 1; m <= 12; m++) siByMonth[m] = [];

    for (let i = 0; i < si.length; i++) {
      if (si[i] !== null) {
        siByMonth[months[i]].push({ value: si[i], index: i });
      }
    }

    const indices = {};
    for (let m = 1; m <= 12; m++) {
      let entries = siByMonth[m];
      
      if (entries.length === 0) {
        indices[m] = 1;
        continue;
      }

      // Remove outliers using IQR method
      if (removeOutliers && entries.length >= 4) {
        const sorted = [...entries].sort((a, b) => a.value - b.value);
        const q1Idx = Math.floor(sorted.length * 0.25);
        const q3Idx = Math.floor(sorted.length * 0.75);
        const q1 = sorted[q1Idx].value;
        const q3 = sorted[q3Idx].value;
        const iqr = q3 - q1;
        const lower = q1 - 1.5 * iqr;
        const upper = q3 + 1.5 * iqr;
        entries = entries.filter(e => e.value >= lower && e.value <= upper);
      }

      if (entries.length === 0) {
        indices[m] = 1;
        continue;
      }

      // Apply recency weighting
      if (weightedYears > 0 && entries.length >= weightedYears) {
        // Sort by index (time order)
        entries.sort((a, b) => a.index - b.index);
        const totalEntries = entries.length;
        
        // Assign exponential weights: most recent gets exponentially more weight
        // This is critical for rapidly changing series
        let totalWeight = 0;
        let weightedSum = 0;
        const decayFactor = 0.5; // Each older observation gets 50% less weight
        
        for (let i = 0; i < totalEntries; i++) {
          // Weight = decayFactor^(distance from most recent)
          const distFromRecent = totalEntries - 1 - i;
          const weight = Math.pow(decayFactor, distFromRecent);
          weightedSum += entries[i].value * weight;
          totalWeight += weight;
        }
        
        indices[m] = weightedSum / totalWeight;
      } else {
        // Simple average
        const sum = entries.reduce((acc, e) => acc + e.value, 0);
        indices[m] = sum / entries.length;
      }
    }

    // Normalize so sum = 12
    const sumIndices = Object.values(indices).reduce((a, b) => a + b, 0);
    const factor = 12 / sumIndices;
    for (let m = 1; m <= 12; m++) {
      indices[m] *= factor;
    }

    return indices;
  },

  /**
   * Deseasonalize: D = Y / S
   */
  deseasonalize(values, seasonalIndices, months) {
    return values.map((v, i) => {
      const s = seasonalIndices[months[i]];
      return s !== 0 ? v / s : v;
    });
  },

  /**
   * Fit trend regression on deseasonalized data.
   * degree=1: linear, degree=2: quadratic, 'exp': exponential
   * Returns { coefficients, predict(t), r2, type }
   */
  fitTrend(deseasonalized, degree = 1) {
    // Filter out null/zero values, use indices as time variable
    const data = [];
    for (let i = 0; i < deseasonalized.length; i++) {
      if (deseasonalized[i] !== null && deseasonalized[i] > 0) {
        data.push({ t: i, y: deseasonalized[i] });
      }
    }

    if (data.length < 3) {
      return { coefficients: [0], predict: () => 0, r2: 0, type: 'constant' };
    }

    if (degree === 'exp') {
      return this._exponentialRegression(data);
    } else if (degree === 1) {
      return this._linearRegression(data);
    } else {
      return this._polynomialRegression(data, degree);
    }
  },

  /**
   * Exponential regression: y = a * e^(b*t)
   * Fit by linearizing: ln(y) = ln(a) + b*t
   */
  _exponentialRegression(data) {
    const logData = data.filter(d => d.y > 0).map(d => ({ t: d.t, y: Math.log(d.y) }));
    if (logData.length < 2) return this._linearRegression(data);
    
    const logFit = this._linearRegression(logData);
    const a = Math.exp(logFit.coefficients[0]);
    const b = logFit.coefficients[1];
    
    const predict = (t) => a * Math.exp(b * t);
    
    // R² on original scale
    const n = data.length;
    const yMean = data.reduce((s, d) => s + d.y, 0) / n;
    let ssTot = 0, ssRes = 0;
    for (const { t, y } of data) {
      ssTot += (y - yMean) ** 2;
      ssRes += (y - predict(t)) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
    
    return { coefficients: [a, b], predict, r2, type: 'exponential', equation: `Y = ${a.toFixed(2)} × e^(${b.toFixed(6)} × t)` };
  },

  /**
   * Double Exponential Smoothing (Holt's method)
   * Good for trending data. Returns predict function.
   */
  holtSmoothing(values, alpha = 0.3, beta = 0.1) {
    const n = values.length;
    if (n < 2) return { predict: () => values[0] || 0 };
    
    // Initialize
    let level = values[0];
    let trend = values[1] - values[0];
    
    const levels = [level];
    const trends = [trend];
    const fitted = [level];
    
    for (let i = 1; i < n; i++) {
      const prevLevel = level;
      level = alpha * values[i] + (1 - alpha) * (prevLevel + trend);
      trend = beta * (level - prevLevel) + (1 - beta) * trend;
      levels.push(level);
      trends.push(trend);
      fitted.push(prevLevel + trend);
    }
    
    const lastLevel = levels[n - 1];
    const lastTrend = trends[n - 1];
    
    // R²
    const yMean = values.reduce((a, b) => a + b, 0) / n;
    let ssTot = 0, ssRes = 0;
    for (let i = 0; i < n; i++) {
      ssTot += (values[i] - yMean) ** 2;
      ssRes += (values[i] - fitted[i]) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
    
    return {
      predict: (t) => lastLevel + (t - (n - 1)) * lastTrend,
      lastLevel,
      lastTrend,
      fitted,
      r2,
      type: 'holt'
    };
  },

  /**
   * Optimize Holt parameters using grid search on MAPE
   */
  optimizeHolt(values) {
    let bestAlpha = 0.3, bestBeta = 0.1, bestMAPE = Infinity;
    
    for (let a = 0.1; a <= 0.9; a += 0.1) {
      for (let b = 0.01; b <= 0.5; b += 0.05) {
        const result = this.holtSmoothing(values, a, b);
        // Compute MAPE on last 12 fitted values
        const start = Math.max(0, values.length - 12);
        let mape = 0;
        let count = 0;
        for (let i = start; i < values.length; i++) {
          if (values[i] > 0 && result.fitted[i] > 0) {
            mape += Math.abs(values[i] - result.fitted[i]) / values[i];
            count++;
          }
        }
        mape = count > 0 ? (mape / count) * 100 : Infinity;
        if (mape < bestMAPE) {
          bestMAPE = mape;
          bestAlpha = a;
          bestBeta = b;
        }
      }
    }
    
    return { alpha: bestAlpha, beta: bestBeta, mape: bestMAPE };
  },

  /**
   * Linear regression: y = a + b*t
   */
  _linearRegression(data) {
    const n = data.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    
    for (const { t, y } of data) {
      sumX += t;
      sumY += y;
      sumXY += t * y;
      sumX2 += t * t;
    }

    const denom = n * sumX2 - sumX * sumX;
    const b = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
    const a = (sumY - b * sumX) / n;

    const predict = (t) => a + b * t;
    
    // R² calculation
    const yMean = sumY / n;
    let ssTot = 0, ssRes = 0;
    for (const { t, y } of data) {
      ssTot += (y - yMean) ** 2;
      ssRes += (y - predict(t)) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;

    return {
      coefficients: [a, b],
      predict,
      r2,
      type: 'linear',
      equation: `Y = ${a.toFixed(2)} + ${b.toFixed(2)} × t`
    };
  },

  /**
   * Weighted Linear Regression (WLS): y = a + b*t
   * Recent data points get exponentially higher weight.
   * Critical for series with rapidly changing trends.
   */
  _weightedLinearRegression(data, decayHalfLife = 24) {
    const n = data.length;
    if (n < 2) return this._linearRegression(data);
    
    const maxT = Math.max(...data.map(d => d.t));
    
    // Compute weights: w(t) = exp(-lambda * (maxT - t))
    const lambda = Math.log(2) / decayHalfLife;
    
    let sumW = 0, sumWX = 0, sumWY = 0, sumWXY = 0, sumWX2 = 0;
    
    for (const { t, y } of data) {
      const w = Math.exp(-lambda * (maxT - t));
      sumW += w;
      sumWX += w * t;
      sumWY += w * y;
      sumWXY += w * t * y;
      sumWX2 += w * t * t;
    }

    const denom = sumW * sumWX2 - sumWX * sumWX;
    const b = denom !== 0 ? (sumW * sumWXY - sumWX * sumWY) / denom : 0;
    const a = (sumWY - b * sumWX) / sumW;

    const predict = (t) => a + b * t;
    
    // Weighted R²
    const yMean = sumWY / sumW;
    let ssTot = 0, ssRes = 0;
    for (const { t, y } of data) {
      const w = Math.exp(-lambda * (maxT - t));
      ssTot += w * (y - yMean) ** 2;
      ssRes += w * (y - predict(t)) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;

    return {
      coefficients: [a, b],
      predict,
      r2,
      type: 'wls-linear',
      equation: `WLS: Y = ${a.toFixed(2)} + ${b.toFixed(2)} × t`
    };
  },

  /**
   * Polynomial regression using normal equations
   */
  _polynomialRegression(data, degree) {
    const n = data.length;
    
    // Normalize t to prevent numerical issues
    const tValues = data.map(d => d.t);
    const tMin = Math.min(...tValues);
    const tMax = Math.max(...tValues);
    const tRange = tMax - tMin || 1;
    
    const normalizedData = data.map(d => ({
      t: (d.t - tMin) / tRange,
      y: d.y
    }));

    // Build normal equation matrices: (X'X) * β = X'y
    const size = degree + 1;
    const XtX = Array.from({ length: size }, () => new Array(size).fill(0));
    const Xty = new Array(size).fill(0);

    for (const { t, y } of normalizedData) {
      for (let i = 0; i <= degree; i++) {
        Xty[i] += y * Math.pow(t, i);
        for (let j = 0; j <= degree; j++) {
          XtX[i][j] += Math.pow(t, i + j);
        }
      }
    }

    // Solve using Gaussian elimination
    const coeffs = this._solveLinearSystem(XtX, Xty);

    const predict = (t) => {
      const tn = (t - tMin) / tRange;
      let result = 0;
      for (let i = 0; i <= degree; i++) {
        result += coeffs[i] * Math.pow(tn, i);
      }
      return result;
    };

    // R² calculation
    const yMean = data.reduce((s, d) => s + d.y, 0) / n;
    let ssTot = 0, ssRes = 0;
    for (const { t, y } of data) {
      ssTot += (y - yMean) ** 2;
      ssRes += (y - predict(t)) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;

    return {
      coefficients: coeffs,
      predict,
      r2,
      type: degree === 2 ? 'quadratic' : `polynomial(${degree})`,
      equation: `Polynomial degree ${degree}`
    };
  },

  /**
   * Gaussian elimination to solve Ax = b
   */
  _solveLinearSystem(A, b) {
    const n = A.length;
    const augmented = A.map((row, i) => [...row, b[i]]);

    for (let col = 0; col < n; col++) {
      // Partial pivoting
      let maxRow = col;
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(augmented[row][col]) > Math.abs(augmented[maxRow][col])) {
          maxRow = row;
        }
      }
      [augmented[col], augmented[maxRow]] = [augmented[maxRow], augmented[col]];

      if (Math.abs(augmented[col][col]) < 1e-12) continue;

      // Eliminate below
      for (let row = col + 1; row < n; row++) {
        const factor = augmented[row][col] / augmented[col][col];
        for (let j = col; j <= n; j++) {
          augmented[row][j] -= factor * augmented[col][j];
        }
      }
    }

    // Back substitution
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      x[i] = augmented[i][n];
      for (let j = i + 1; j < n; j++) {
        x[i] -= augmented[i][j] * x[j];
      }
      if (Math.abs(augmented[i][i]) > 1e-12) {
        x[i] /= augmented[i][i];
      }
    }
    return x;
  },

  /**
   * Full decomposition pipeline with adaptive method selection.
   * Returns { cma, si, seasonalIndices, deseasonalized, trend, trendValues, irregular }
   */
  decompose(values, months, options = {}) {
    const { period = 12, trendDegree = 1, weightedYears = 3, removeOutliers = true } = options;

    // Step 1: Centered Moving Average
    const cma = this.centeredMovingAverage(values, period);

    // Step 2: Seasonal-Irregular ratio
    const si = this.computeSI(values, cma);

    // Step 3: Seasonal Indices
    const seasonalIndices = this.computeSeasonalIndices(si, months, {
      weightedYears,
      removeOutliers
    });

    // Step 4: Deseasonalize
    const deseasonalized = this.deseasonalize(values, seasonalIndices, months);

    // Step 5: Fit multiple trend methods on deseasonalized data
    const trendLinear = this.fitTrend(deseasonalized, 1);
    const trendQuad = this.fitTrend(deseasonalized, 2);
    const trendExp = this.fitTrend(deseasonalized, 'exp');
    
    // Step 5b: Weighted Linear Regression (recent data gets more weight)
    const deseasData = [];
    for (let i = 0; i < deseasonalized.length; i++) {
      if (deseasonalized[i] !== null && deseasonalized[i] > 0) {
        deseasData.push({ t: i, y: deseasonalized[i] });
      }
    }
    const trendWLS = deseasData.length >= 2 ? this._weightedLinearRegression(deseasData, 24) : trendLinear;
    
    // Step 5c: Also try Holt's smoothing on deseasonalized
    const holtParams = this.optimizeHolt(deseasonalized);
    const trendHolt = this.holtSmoothing(deseasonalized, holtParams.alpha, holtParams.beta);
    trendHolt.type = 'holt';
    
    // Choose best method: compare backtesting MAPE on last 12 months
    let trend;
    if (trendDegree === 'auto') {
      const candidates = [
        { name: 'linear', model: trendLinear },
        { name: 'wls-linear', model: trendWLS },
        { name: 'quadratic', model: trendQuad },
        { name: 'exponential', model: trendExp },
        { name: 'holt', model: trendHolt }
      ];
      
      let bestMAPE = Infinity;
      let bestModel = trendLinear;
      
      for (const cand of candidates) {
        if (!cand.model || !cand.model.predict) continue;
        // Compute MAPE on last 12 fitted values
        let mape = 0, count = 0;
        const startIdx = Math.max(0, values.length - 12);
        for (let i = startIdx; i < values.length; i++) {
          const predicted = cand.model.predict(i) * seasonalIndices[months[i]];
          if (values[i] > 0 && predicted > 0) {
            mape += Math.abs(values[i] - predicted) / values[i];
            count++;
          }
        }
        mape = count > 0 ? (mape / count) * 100 : Infinity;
        if (mape < bestMAPE) {
          bestMAPE = mape;
          bestModel = cand.model;
        }
      }
      trend = bestModel;
    } else {
      trend = trendDegree === 2 ? trendQuad : trendLinear;
    }

    // Compute trend values for each time point
    const trendValues = values.map((_, i) => trend.predict(i));

    // Step 6: Irregular component: I = Y / (T × S)
    const irregular = values.map((v, i) => {
      const t = trendValues[i];
      const s = seasonalIndices[months[i]];
      const ts = t * s;
      return ts > 0 ? v / ts : 1;
    });

    // Step 7: Compute adaptive correction factor from recent irregulars
    // Average of last 3 same-month irregular values
    const irregularCorrection = {};
    for (let m = 1; m <= 12; m++) {
      const sameMonthIrr = [];
      for (let i = values.length - 1; i >= 0 && sameMonthIrr.length < 3; i--) {
        if (months[i] === m && irregular[i] > 0.5 && irregular[i] < 2.0) {
          sameMonthIrr.push(irregular[i]);
        }
      }
      if (sameMonthIrr.length > 0) {
        // Weighted average: most recent gets highest weight
        const weights = [0.5, 0.3, 0.2];
        let wSum = 0, wTotal = 0;
        for (let j = 0; j < sameMonthIrr.length; j++) {
          const w = weights[j] || 0.1;
          wSum += sameMonthIrr[j] * w;
          wTotal += w;
        }
        irregularCorrection[m] = wSum / wTotal;
      } else {
        irregularCorrection[m] = 1;
      }
    }

    return {
      cma,
      si,
      seasonalIndices,
      deseasonalized,
      trend,
      trendLinear,
      trendQuad,
      trendExp,
      trendHolt,
      trendValues,
      irregular,
      irregularCorrection,
      values,
      months
    };
  }
};
