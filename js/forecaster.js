/**
 * forecaster.js
 * Advanced Multi-Method Forecasting Engine v2.0
 * 
 * 15 forecasting methods with model competition framework,
 * confidence intervals, and ensemble strategies.
 */

const Forecaster = {

  // ═══════════════════════════════════════════════════════════════
  // INDIVIDUAL FORECASTING METHODS (M1–M15)
  // Each method: fn(values, months, targetMonth, stepsAhead) → number[]
  // ═══════════════════════════════════════════════════════════════

  methods: {

    /** M1: Seasonal Naive — Same month last year */
    seasonalNaive(values, months, targetMonth, stepsAhead) {
      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        let found = false;
        for (let i = values.length - 1; i >= 0; i--) {
          if (months[i] === m) { results.push(values[i]); found = true; break; }
        }
        if (!found) results.push(values[values.length - 1]);
      }
      return results;
    },

    /** M2: Seasonal Naive with YoY Growth */
    seasonalNaiveGrowth(values, months, targetMonth, stepsAhead) {
      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        const sameMonthVals = [];
        for (let i = values.length - 1; i >= 0 && sameMonthVals.length < 3; i--) {
          if (months[i] === m && values[i] > 0) sameMonthVals.push(values[i]);
        }
        if (sameMonthVals.length >= 2) {
          const g = (sameMonthVals[0] - sameMonthVals[1]) / sameMonthVals[1];
          results.push(Math.round(sameMonthVals[0] * (1 + g)));
        } else if (sameMonthVals.length >= 1) results.push(sameMonthVals[0]);
        else results.push(values[values.length - 1]);
      }
      return results;
    },

    /** M3: Weighted Seasonal Average — Last 3 same-month values */
    weightedSeasonalAvg(values, months, targetMonth, stepsAhead) {
      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        const sameMonthVals = [];
        for (let i = values.length - 1; i >= 0 && sameMonthVals.length < 3; i--) {
          if (months[i] === m && values[i] > 0) sameMonthVals.push(values[i]);
        }
        if (sameMonthVals.length === 0) { results.push(values[values.length - 1] || 0); continue; }
        const weights = [0.5, 0.3, 0.2];
        let wSum = 0, wTotal = 0;
        for (let j = 0; j < sameMonthVals.length; j++) {
          const w = weights[j] || 0.1;
          wSum += sameMonthVals[j] * w; wTotal += w;
        }
        results.push(Math.round(wSum / wTotal));
      }
      return results;
    },

    /** M4: Seasonal Ratio — MA12 × seasonal ratio */
    seasonalRatio(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      let ma12 = 0;
      const count = Math.min(12, n);
      for (let i = n - count; i < n; i++) ma12 += values[i];
      ma12 /= count;

      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        const ratios = [];
        for (let yr = 0; yr < 3; yr++) {
          const yIdx = n - 12 * (yr + 1);
          if (yIdx < 0 || yIdx >= n) continue;
          let yearMA = 0, cnt = 0;
          for (let j = Math.max(0, yIdx - 11); j <= yIdx; j++) {
            yearMA += values[j]; cnt++;
          }
          yearMA /= (cnt || 1);
          for (let j = Math.max(0, yIdx - 11); j <= yIdx; j++) {
            if (months[j] === m && yearMA > 0) {
              ratios.push(values[j] / yearMA);
            }
          }
        }
        const avgRatio = ratios.length > 0 ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 1;
        results.push(Math.round(ma12 * avgRatio));
      }
      return results;
    },

    /** M5: Simple Exponential Smoothing + Seasonal */
    expSmoothingSeasonal(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      const seasonalIdx = {};
      for (let m = 1; m <= 12; m++) {
        const mVals = [];
        for (let i = 0; i < n; i++) { if (months[i] === m && values[i] > 0) mVals.push(values[i]); }
        seasonalIdx[m] = mVals.length > 0 ? mVals.reduce((a, b) => a + b, 0) / mVals.length : 1;
      }
      const overallMean = values.filter(v => v > 0).reduce((a, b) => a + b, 0) / Math.max(1, values.filter(v => v > 0).length);
      for (let m = 1; m <= 12; m++) seasonalIdx[m] = overallMean > 0 ? seasonalIdx[m] / overallMean : 1;

      // Deseasonalize
      const deseas = values.map((v, i) => seasonalIdx[months[i]] > 0 ? v / seasonalIdx[months[i]] : v);

      // SES with optimal alpha via grid search
      let bestAlpha = 0.3, bestSSE = Infinity;
      for (let a = 0.05; a <= 0.95; a += 0.05) {
        let level = deseas[0], sse = 0;
        for (let i = 1; i < n; i++) {
          const err = deseas[i] - level;
          sse += err * err;
          level = a * deseas[i] + (1 - a) * level;
        }
        if (sse < bestSSE) { bestSSE = sse; bestAlpha = a; }
      }

      let level = deseas[0];
      for (let i = 1; i < n; i++) level = bestAlpha * deseas[i] + (1 - bestAlpha) * level;

      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        results.push(Math.round(level * seasonalIdx[m]));
      }
      return results;
    },

    /** M6: Holt-Winters Multiplicative */
    holtWintersMult(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      if (n < 24) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      const period = 12;
      let bestAlpha = 0.3, bestBeta = 0.1, bestGamma = 0.3, bestSSE = Infinity;

      for (let a = 0.1; a <= 0.9; a += 0.2) {
        for (let b = 0.01; b <= 0.3; b += 0.1) {
          for (let g = 0.1; g <= 0.5; g += 0.2) {
            const firstYear = values.slice(0, period);
            const yearAvg = firstYear.reduce((s, v) => s + v, 0) / period;
            if (yearAvg <= 0) continue;

            let level = yearAvg, trend = 0;
            const seasonal = new Array(period);
            for (let i = 0; i < period; i++) seasonal[i] = yearAvg > 0 ? values[i] / yearAvg : 1;

            let sse = 0;
            for (let t = period; t < n; t++) {
              const sIdx = t % period;
              const predicted = (level + trend) * seasonal[sIdx];
              const err = values[t] - predicted;
              sse += err * err;

              const sPrev = seasonal[sIdx];
              const newLevel = a * (values[t] / (sPrev || 1)) + (1 - a) * (level + trend);
              const newTrend = b * (newLevel - level) + (1 - b) * trend;
              seasonal[sIdx] = g * (values[t] / (newLevel || 1)) + (1 - g) * sPrev;
              level = newLevel; trend = newTrend;
            }
            if (sse < bestSSE) { bestSSE = sse; bestAlpha = a; bestBeta = b; bestGamma = g; }
          }
        }
      }

      // Final run with best params
      const firstYear = values.slice(0, period);
      const yearAvg = firstYear.reduce((s, v) => s + v, 0) / period;
      let level = yearAvg, trend = 0;
      const seasonal = new Array(period);
      for (let i = 0; i < period; i++) seasonal[i] = yearAvg > 0 ? values[i] / yearAvg : 1;

      for (let t = period; t < n; t++) {
        const sIdx = t % period;
        const sPrev = seasonal[sIdx];
        const newLevel = bestAlpha * (values[t] / (sPrev || 1)) + (1 - bestAlpha) * (level + trend);
        const newTrend = bestBeta * (newLevel - level) + (1 - bestBeta) * trend;
        seasonal[sIdx] = bestGamma * (values[t] / (newLevel || 1)) + (1 - bestGamma) * sPrev;
        level = newLevel; trend = newTrend;
      }

      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const sIdx = (n + s) % period;
        results.push(Math.max(0, Math.round((level + (s + 1) * trend) * seasonal[sIdx])));
      }
      return results;
    },

    /** M7: Recent Window Seasonal — Only last 2 years */
    recentWindowSeasonal(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      const windowSize = Math.min(24, n);
      const wValues = values.slice(n - windowSize);
      const wMonths = months.slice(n - windowSize);

      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        const mVals = [];
        for (let i = 0; i < wValues.length; i++) {
          if (wMonths[i] === m && wValues[i] > 0) mVals.push(wValues[i]);
        }
        if (mVals.length >= 2) {
          const w1 = 0.7, w2 = 0.3;
          results.push(Math.round(mVals[mVals.length - 1] * w1 + mVals[mVals.length - 2] * w2));
        } else if (mVals.length === 1) results.push(mVals[0]);
        else results.push(wValues[wValues.length - 1] || 0);
      }
      return results;
    },

    /** M8: Decomposition-based (T×S×I) */
    decomposition(values, months, targetMonth, stepsAhead) {
      const nonZero = values.filter(v => v > 0);
      if (nonZero.length < 24) {
        return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);
      }
      try {
        const decomp = Decomposition.decompose(values, months, { trendDegree: 'auto', weightedYears: 3 });
        const n = values.length;
        const lastMonth = months[n - 1];
        const results = [];
        for (let s = 0; s < stepsAhead; s++) {
          const futureT = n + s;
          const m = ((lastMonth + s) % 12) + 1;
          const trendVal = decomp.trend.predict(futureT);
          const seasonalVal = decomp.seasonalIndices[m];
          const irrCorr = (decomp.irregularCorrection && decomp.irregularCorrection[m]) || 1;
          results.push(Math.round(trendVal * seasonalVal * irrCorr));
        }
        return results;
      } catch (e) {
        return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);
      }
    },

    // ═══════════════════════════════════════════
    // NEW METHODS M9–M15
    // ═══════════════════════════════════════════

    /** M9: Double Exponential Smoothing (Brown's method) */
    doubleExpSmoothing(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      if (n < 6) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      // Seasonal adjustment first
      const seasonIdx = Forecaster._computeSeasonalIdx(values, months);
      const deseas = values.map((v, i) => seasonIdx[months[i]] > 0 ? v / seasonIdx[months[i]] : v);

      // Grid search alpha, beta
      let bestA = 0.3, bestB = 0.1, bestSSE = Infinity;
      for (let a = 0.05; a <= 0.95; a += 0.05) {
        for (let b = 0.01; b <= 0.3; b += 0.05) {
          let L = deseas[0], T = deseas.length > 1 ? deseas[1] - deseas[0] : 0;
          let sse = 0;
          for (let t = 1; t < n; t++) {
            const pred = L + T;
            const err = deseas[t] - pred;
            sse += err * err;
            const newL = a * deseas[t] + (1 - a) * (L + T);
            T = b * (newL - L) + (1 - b) * T;
            L = newL;
          }
          if (sse < bestSSE) { bestSSE = sse; bestA = a; bestB = b; }
        }
      }

      // Final pass
      let L = deseas[0], T = deseas.length > 1 ? deseas[1] - deseas[0] : 0;
      for (let t = 1; t < n; t++) {
        const newL = bestA * deseas[t] + (1 - bestA) * (L + T);
        T = bestB * (newL - L) + (1 - bestB) * T;
        L = newL;
      }

      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        results.push(Math.max(0, Math.round((L + (s + 1) * T) * seasonIdx[m])));
      }
      return results;
    },

    /** M10: Holt-Winters Additive */
    holtWintersAdd(values, months, targetMonth, stepsAhead) {
      const n = values.length, period = 12;
      if (n < 24) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      let bestA = 0.3, bestB = 0.1, bestG = 0.3, bestSSE = Infinity;

      for (let a = 0.1; a <= 0.9; a += 0.2) {
        for (let b = 0.01; b <= 0.3; b += 0.1) {
          for (let g = 0.1; g <= 0.5; g += 0.2) {
            const firstYear = values.slice(0, period);
            const yearAvg = firstYear.reduce((s, v) => s + v, 0) / period;
            let level = yearAvg, trend = 0;
            const seasonal = new Array(period);
            for (let i = 0; i < period; i++) seasonal[i] = values[i] - yearAvg;

            let sse = 0;
            for (let t = period; t < n; t++) {
              const sIdx = t % period;
              const pred = level + trend + seasonal[sIdx];
              sse += (values[t] - pred) ** 2;
              const sPrev = seasonal[sIdx];
              const newL = a * (values[t] - sPrev) + (1 - a) * (level + trend);
              const newT = b * (newL - level) + (1 - b) * trend;
              seasonal[sIdx] = g * (values[t] - newL) + (1 - g) * sPrev;
              level = newL; trend = newT;
            }
            if (sse < bestSSE) { bestSSE = sse; bestA = a; bestB = b; bestG = g; }
          }
        }
      }

      // Final pass
      const firstYear = values.slice(0, period);
      const yearAvg = firstYear.reduce((s, v) => s + v, 0) / period;
      let level = yearAvg, trend = 0;
      const seasonal = new Array(period);
      for (let i = 0; i < period; i++) seasonal[i] = values[i] - yearAvg;

      for (let t = period; t < n; t++) {
        const sIdx = t % period;
        const sPrev = seasonal[sIdx];
        const newL = bestA * (values[t] - sPrev) + (1 - bestA) * (level + trend);
        const newT = bestB * (newL - level) + (1 - bestB) * trend;
        seasonal[sIdx] = bestG * (values[t] - newL) + (1 - bestG) * sPrev;
        level = newL; trend = newT;
      }

      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const sIdx = (n + s) % period;
        results.push(Math.max(0, Math.round(level + (s + 1) * trend + seasonal[sIdx])));
      }
      return results;
    },

    /** M11: ARIMA-like (Seasonal Differencing + Auto-Regressive) */
    arimaLike(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      if (n < 26) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      // Seasonal differencing: Z(t) = Y(t) - Y(t-12)
      const Z = [];
      for (let i = 12; i < n; i++) Z.push(values[i] - values[i - 12]);

      // Select best AR order p ∈ {1,2,3,4} by AIC-like criterion
      let bestP = 1, bestAIC = Infinity, bestCoeffs = [0];

      for (let p = 1; p <= Math.min(4, Z.length - 2); p++) {
        // Fit AR(p) by OLS
        const coeffs = Forecaster._fitAR(Z, p);
        if (!coeffs) continue;

        // Compute SSE
        let sse = 0, cnt = 0;
        for (let t = p; t < Z.length; t++) {
          let pred = coeffs[0]; // intercept
          for (let j = 1; j <= p; j++) pred += coeffs[j] * Z[t - j];
          sse += (Z[t] - pred) ** 2;
          cnt++;
        }
        const aic = cnt * Math.log(sse / cnt + 1e-10) + 2 * (p + 1);
        if (aic < bestAIC) { bestAIC = aic; bestP = p; bestCoeffs = coeffs; }
      }

      // Forecast: predict Z(n+s), then Y(n+s) = Z(n+s) + Y(n+s-12)
      const zExt = [...Z];
      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        let pred = bestCoeffs[0];
        for (let j = 1; j <= bestP; j++) {
          pred += bestCoeffs[j] * (zExt[zExt.length - j] || 0);
        }
        zExt.push(pred);
        const yIdx = n - 12 + s;
        const yPrev = yIdx >= 0 && yIdx < n ? values[yIdx] : values[n - 1];
        results.push(Math.max(0, Math.round(pred + yPrev)));
      }
      return results;
    },

    /** M12: Prophet-like (Piecewise Linear Trend + Fourier Seasonal) */
    prophetLike(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      if (n < 24) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      // 1. Detect changepoints (simplified)
      const nChangepoints = Math.min(5, Math.floor(n / 12));
      const cpSpacing = Math.floor(n * 0.8 / (nChangepoints + 1));
      const changepoints = [];
      for (let i = 1; i <= nChangepoints; i++) changepoints.push(i * cpSpacing);

      // 2. Build design matrix: intercept + t + changepoint ramps + Fourier(order 3)
      const X = [];
      const fourierOrder = 3;
      for (let t = 0; t < n; t++) {
        const row = [1, t]; // intercept + linear trend
        for (const cp of changepoints) {
          row.push(Math.max(0, t - cp)); // piecewise ramps
        }
        for (let k = 1; k <= fourierOrder; k++) {
          row.push(Math.cos(2 * Math.PI * k * months[t] / 12));
          row.push(Math.sin(2 * Math.PI * k * months[t] / 12));
        }
        X.push(row);
      }

      // 3. OLS fit with Ridge regularization
      const coeffs = Forecaster._ridgeRegression(X, values, 1.0);
      if (!coeffs) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      // 4. Generate forecasts
      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const t = n + s;
        const m = ((targetMonth - 1 + s) % 12) + 1;
        const row = [1, t];
        for (const cp of changepoints) row.push(Math.max(0, t - cp));
        for (let k = 1; k <= fourierOrder; k++) {
          row.push(Math.cos(2 * Math.PI * k * m / 12));
          row.push(Math.sin(2 * Math.PI * k * m / 12));
        }
        let pred = 0;
        for (let j = 0; j < coeffs.length; j++) pred += coeffs[j] * row[j];
        results.push(Math.max(0, Math.round(pred)));
      }
      return results;
    },

    /** M13: Theta Method (winner of M3 Competition) */
    thetaMethod(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      if (n < 24) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      // 1. Compute seasonal indices
      const seasonIdx = Forecaster._computeSeasonalIdx(values, months);
      // 2. Deseasonalize
      const deseas = values.map((v, i) => seasonIdx[months[i]] > 0 ? v / seasonIdx[months[i]] : v);

      // 3. θ₀-line: Linear regression on deseasonalized series
      let sumT = 0, sumY = 0, sumTY = 0, sumT2 = 0;
      for (let t = 0; t < n; t++) {
        sumT += t; sumY += deseas[t]; sumTY += t * deseas[t]; sumT2 += t * t;
      }
      const slope = (n * sumTY - sumT * sumY) / (n * sumT2 - sumT * sumT);
      const intercept = (sumY - slope * sumT) / n;

      // θ₀ forecast = linear extrapolation
      const theta0Forecast = (s) => intercept + slope * (n + s);

      // 4. θ₂-line: SES on deseasonalized data
      let bestAlpha = 0.3, bestSSE = Infinity;
      for (let a = 0.05; a <= 0.95; a += 0.05) {
        let level = deseas[0], sse = 0;
        for (let t = 1; t < n; t++) {
          sse += (deseas[t] - level) ** 2;
          level = a * deseas[t] + (1 - a) * level;
        }
        if (sse < bestSSE) { bestSSE = sse; bestAlpha = a; }
      }
      let sesLevel = deseas[0];
      for (let t = 1; t < n; t++) sesLevel = bestAlpha * deseas[t] + (1 - bestAlpha) * sesLevel;

      // 5. Combine: F = (θ₀ + θ₂) / 2, reseasonalize
      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        const combined = (theta0Forecast(s) + sesLevel) / 2;
        results.push(Math.max(0, Math.round(combined * seasonIdx[m])));
      }
      return results;
    },

    /** M14: Regression + Seasonal Dummy Variables */
    regressionSeasonal(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      if (n < 24) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      // Build design matrix: intercept + t + t² + 11 month dummies
      const X = [];
      for (let t = 0; t < n; t++) {
        const row = [1, t, t * t];
        for (let m = 2; m <= 12; m++) row.push(months[t] === m ? 1 : 0);
        X.push(row);
      }

      // Try degree 1 and 2, pick better by cross-validation
      const X1 = X.map(r => [r[0], r[1], ...r.slice(3)]); // linear
      const X2 = X; // quadratic

      const coeffs1 = Forecaster._ridgeRegression(X1, values, 0.1);
      const coeffs2 = Forecaster._ridgeRegression(X2, values, 0.1);

      // Pick better one by last 12 month holdout error
      const pick = (coeffs, Xm) => {
        if (!coeffs) return Infinity;
        let sse = 0;
        for (let i = Math.max(0, n - 12); i < n; i++) {
          let pred = 0;
          for (let j = 0; j < coeffs.length; j++) pred += coeffs[j] * Xm[i][j];
          sse += (values[i] - pred) ** 2;
        }
        return sse;
      };

      const sse1 = pick(coeffs1, X1);
      const sse2 = pick(coeffs2, X2);
      const useQuad = sse2 < sse1;
      const bestCoeffs = useQuad ? coeffs2 : coeffs1;
      if (!bestCoeffs) return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);

      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const t = n + s;
        const m = ((targetMonth - 1 + s) % 12) + 1;
        let row;
        if (useQuad) {
          row = [1, t, t * t];
          for (let mm = 2; mm <= 12; mm++) row.push(m === mm ? 1 : 0);
        } else {
          row = [1, t];
          for (let mm = 2; mm <= 12; mm++) row.push(m === mm ? 1 : 0);
        }
        let pred = 0;
        for (let j = 0; j < bestCoeffs.length; j++) pred += bestCoeffs[j] * row[j];
        results.push(Math.max(0, Math.round(pred)));
      }
      return results;
    },

    /** M15: Croston's Method — For intermittent demand */
    crostonsMethod(values, months, targetMonth, stepsAhead) {
      const n = values.length;
      const alpha = 0.15;

      // Split into non-zero demand sizes and inter-arrival intervals
      const demands = [], intervals = [];
      let lastNonZero = -1;
      for (let i = 0; i < n; i++) {
        if (values[i] > 0) {
          demands.push(values[i]);
          if (lastNonZero >= 0) intervals.push(i - lastNonZero);
          lastNonZero = i;
        }
      }

      // If mostly non-zero, this method is not ideal — fallback
      const zeroRate = 1 - demands.length / n;
      if (zeroRate < 0.15 || demands.length < 3) {
        return Forecaster.methods.weightedSeasonalAvg(values, months, targetMonth, stepsAhead);
      }

      // SES on demands and intervals
      let dLevel = demands[0], iLevel = intervals.length > 0 ? intervals[0] : 1;
      for (let j = 1; j < demands.length; j++) {
        dLevel = alpha * demands[j] + (1 - alpha) * dLevel;
        if (j - 1 < intervals.length) {
          iLevel = alpha * intervals[j - 1] + (1 - alpha) * iLevel;
        }
      }

      // Croston's forecast: E[demand] / E[interval]
      const forecastPerPeriod = iLevel > 0 ? dLevel / iLevel : dLevel;

      // Apply seasonal pattern if possible
      const seasonIdx = Forecaster._computeSeasonalIdx(values, months);
      const results = [];
      for (let s = 0; s < stepsAhead; s++) {
        const m = ((targetMonth - 1 + s) % 12) + 1;
        results.push(Math.max(0, Math.round(forecastPerPeriod * seasonIdx[m])));
      }
      return results;
    }
  },

  // ═══════════════════════════════════════════════════════════════
  // HELPER: Compute seasonal indices
  // ═══════════════════════════════════════════════════════════════

  _computeSeasonalIdx(values, months) {
    const idx = {};
    const counts = {};
    for (let m = 1; m <= 12; m++) { idx[m] = 0; counts[m] = 0; }
    for (let i = 0; i < values.length; i++) {
      if (values[i] > 0) { idx[months[i]] += values[i]; counts[months[i]]++; }
    }
    const overall = values.filter(v => v > 0);
    const overallMean = overall.length > 0 ? overall.reduce((a, b) => a + b, 0) / overall.length : 1;
    for (let m = 1; m <= 12; m++) {
      idx[m] = counts[m] > 0 && overallMean > 0 ? (idx[m] / counts[m]) / overallMean : 1;
    }
    return idx;
  },

  // ═══════════════════════════════════════════════════════════════
  // HELPER: Fit AR(p) model by OLS
  // ═══════════════════════════════════════════════════════════════

  _fitAR(series, p) {
    const n = series.length;
    if (n <= p + 1) return null;

    // Build X matrix and Y vector
    const X = [], Y = [];
    for (let t = p; t < n; t++) {
      const row = [1]; // intercept
      for (let j = 1; j <= p; j++) row.push(series[t - j]);
      X.push(row);
      Y.push(series[t]);
    }
    return this._ridgeRegression(X, Y, 0.01);
  },

  // ═══════════════════════════════════════════════════════════════
  // HELPER: Ridge Regression (OLS with L2 regularization)
  // Solves: β = (XᵀX + λI)⁻¹ XᵀY
  // ═══════════════════════════════════════════════════════════════

  _ridgeRegression(X, Y, lambda = 0.1) {
    const n = X.length, p = X[0].length;
    if (n < p) return null;

    // XᵀX
    const XtX = Array.from({ length: p }, () => new Array(p).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < p; j++) {
        for (let k = 0; k < p; k++) {
          XtX[j][k] += X[i][j] * X[i][k];
        }
      }
    }
    // Add ridge penalty (skip intercept)
    for (let j = 1; j < p; j++) XtX[j][j] += lambda;

    // XᵀY
    const XtY = new Array(p).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < p; j++) XtY[j] += X[i][j] * Y[i];
    }

    // Solve via Gaussian elimination
    return this._solveLinearSystem(XtX, XtY);
  },

  _solveLinearSystem(A, b) {
    const n = A.length;
    const aug = A.map((row, i) => [...row, b[i]]);

    for (let col = 0; col < n; col++) {
      // Partial pivoting
      let maxRow = col, maxVal = Math.abs(aug[col][col]);
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(aug[row][col]) > maxVal) { maxVal = Math.abs(aug[row][col]); maxRow = row; }
      }
      if (maxVal < 1e-12) return null;
      [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];

      // Eliminate below
      for (let row = col + 1; row < n; row++) {
        const factor = aug[row][col] / aug[col][col];
        for (let k = col; k <= n; k++) aug[row][k] -= factor * aug[col][k];
      }
    }

    // Back substitution
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = aug[i][n];
      for (let j = i + 1; j < n; j++) sum -= aug[i][j] * x[j];
      x[i] = aug[i][i] !== 0 ? sum / aug[i][i] : 0;
    }
    return x;
  },

  // ═══════════════════════════════════════════════════════════════
  // MULTI-METHOD BACKTEST & SELECTION
  // ═══════════════════════════════════════════════════════════════

  /** All 15 method entries */
  _getMethodEntries() {
    return [
      { name: 'Seasonal Naive', key: 'seasonalNaive', fn: this.methods.seasonalNaive },
      { name: 'Seasonal Naive + Growth', key: 'seasonalNaiveGrowth', fn: this.methods.seasonalNaiveGrowth },
      { name: 'TB mùa vụ có trọng số', key: 'weightedSeasonalAvg', fn: this.methods.weightedSeasonalAvg },
      { name: 'Tỷ số mùa vụ', key: 'seasonalRatio', fn: this.methods.seasonalRatio },
      { name: 'ES + Seasonal', key: 'expSmoothingSeasonal', fn: this.methods.expSmoothingSeasonal },
      { name: 'Holt-Winters nhân', key: 'holtWintersMult', fn: this.methods.holtWintersMult },
      { name: 'Cửa sổ gần nhất', key: 'recentWindowSeasonal', fn: this.methods.recentWindowSeasonal },
      { name: 'Phân rã chuỗi TG', key: 'decomposition', fn: this.methods.decomposition },
      { name: 'Double ES (Brown)', key: 'doubleExpSmoothing', fn: this.methods.doubleExpSmoothing },
      { name: 'Holt-Winters cộng', key: 'holtWintersAdd', fn: this.methods.holtWintersAdd },
      { name: 'ARIMA-like', key: 'arimaLike', fn: this.methods.arimaLike },
      { name: 'Prophet-like', key: 'prophetLike', fn: this.methods.prophetLike },
      { name: 'Theta Method', key: 'thetaMethod', fn: this.methods.thetaMethod },
      { name: 'Regression + Seasonal', key: 'regressionSeasonal', fn: this.methods.regressionSeasonal },
      { name: "Croston's Method", key: 'crostonsMethod', fn: this.methods.crostonsMethod }
    ];
  },

  /**
   * Backtest a single method over holdout period.
   */
  backtestMethod(methodFn, values, months, holdout = 12) {
    const n = values.length;
    if (n <= holdout + 12) return { mape: null, predictions: [], errors: [] };

    const predictions = [], errors = [];

    for (let i = 0; i < holdout; i++) {
      const trainEnd = n - holdout + i;
      const trainValues = values.slice(0, trainEnd);
      const trainMonths = months.slice(0, trainEnd);
      const actual = values[trainEnd];
      const targetMonth = months[trainEnd];

      try {
        const pred = methodFn(trainValues, trainMonths, targetMonth, 1);
        const predicted = pred[0] || 0;
        const absError = Math.abs(actual - predicted);
        let pctError = actual > 0 ? (absError / actual) * 100 : (predicted === 0 ? 0 : 100);
        if (!isFinite(pctError) || isNaN(pctError)) pctError = 100;

        predictions.push(predicted);
        errors.push({ actual, predicted, absError, pctError, month: targetMonth, monthLabel: this._monthLabel(targetMonth) });
      } catch (e) {
        predictions.push(0);
        errors.push({ actual, predicted: 0, absError: actual, pctError: 100, month: targetMonth, monthLabel: '' });
      }
    }

    const validErrors = errors.filter(e => e.actual > 0 && isFinite(e.pctError));
    const mape = validErrors.length > 0 ? validErrors.reduce((s, e) => s + e.pctError, 0) / validErrors.length : null;
    const mae = validErrors.length > 0 ? validErrors.reduce((s, e) => s + e.absError, 0) / validErrors.length : null;
    const rmse = validErrors.length > 0 ? Math.sqrt(validErrors.reduce((s, e) => s + e.absError ** 2, 0) / validErrors.length) : null;
    // SMAPE
    const smape = validErrors.length > 0
      ? validErrors.reduce((s, e) => s + 2 * e.absError / (Math.abs(e.actual) + Math.abs(e.predicted) + 1e-10) * 100, 0) / validErrors.length
      : null;

    return { predictions, errors, mape, mae, rmse, smape };
  },

  /**
   * Multi-window backtest: test over 6, 12, 18, 24 month windows.
   */
  multiWindowBacktest(methodFn, values, months) {
    const windows = [6, 12, 18, 24];
    const results = [];
    for (const w of windows) {
      if (values.length <= w + 12) continue;
      const bt = this.backtestMethod(methodFn, values, months, w);
      results.push({ window: w, ...bt });
    }
    return results;
  },

  /**
   * Run all 15 methods, backtest each, compute weighted score.
   */
  selectBestMethod(values, months, holdout = 12) {
    const methodEntries = this._getMethodEntries();
    const allResults = [];
    let bestMAPE = Infinity, bestMethod = null, bestBacktest = null;

    for (const entry of methodEntries) {
      const bt = this.backtestMethod(entry.fn, values, months, holdout);
      const result = {
        name: entry.name, key: entry.key,
        mape: bt.mape, mae: bt.mae, rmse: bt.rmse, smape: bt.smape,
        errors: bt.errors, predictions: bt.predictions
      };

      // Multi-window score (for stability assessment)
      if (values.length > 36) {
        const mw = this.multiWindowBacktest(entry.fn, values, months);
        const mapes = mw.filter(r => r.mape !== null).map(r => r.mape);
        result.stabilityScore = mapes.length > 1
          ? Math.sqrt(mapes.reduce((s, m) => s + (m - mapes.reduce((a, b) => a + b, 0) / mapes.length) ** 2, 0) / mapes.length)
          : null;
        result.multiWindowMAPEs = mw.map(r => ({ window: r.window, mape: r.mape }));
      }

      allResults.push(result);

      if (bt.mape !== null && bt.mape < bestMAPE) {
        bestMAPE = bt.mape; bestMethod = entry; bestBacktest = bt;
      }
    }

    // Sort by MAPE
    allResults.sort((a, b) => (a.mape ?? Infinity) - (b.mape ?? Infinity));

    // Compute weighted score: MAPE(40%) + RMSE_norm(30%) + Stability(20%) + Recent(10%)
    const maxMAPE = Math.max(...allResults.filter(r => r.mape !== null).map(r => r.mape), 1);
    const maxRMSE = Math.max(...allResults.filter(r => r.rmse !== null).map(r => r.rmse), 1);
    const maxStab = Math.max(...allResults.filter(r => r.stabilityScore !== null).map(r => r.stabilityScore), 1);

    for (const r of allResults) {
      if (r.mape === null) { r.weightedScore = Infinity; continue; }
      const mapeNorm = r.mape / maxMAPE;
      const rmseNorm = r.rmse !== null ? r.rmse / maxRMSE : 0.5;
      const stabNorm = r.stabilityScore !== null ? r.stabilityScore / maxStab : 0.5;
      // Recent accuracy: avg error of last 3 backtested months
      const recentErrors = r.errors.slice(-3).filter(e => e.actual > 0);
      const recentMAPE = recentErrors.length > 0
        ? recentErrors.reduce((s, e) => s + e.pctError, 0) / recentErrors.length / maxMAPE : 0.5;

      r.weightedScore = 0.4 * mapeNorm + 0.3 * rmseNorm + 0.2 * stabNorm + 0.1 * recentMAPE;
    }

    // Re-sort by weighted score
    allResults.sort((a, b) => (a.weightedScore ?? Infinity) - (b.weightedScore ?? Infinity));

    return {
      bestMethod: bestMethod ? bestMethod.name : 'N/A',
      bestMethodKey: bestMethod ? bestMethod.key : null,
      bestMethodFn: bestMethod ? bestMethod.fn : null,
      bestMAPE, allResults, bestBacktest
    };
  },

  /**
   * Ensemble forecast: inverse-MAPE weighted average of top N.
   */
  ensembleForecast(values, months, targetMonth, allResults, topN = 3) {
    const validMethods = allResults.filter(r => r.mape !== null && r.mape < 50);
    const topMethods = validMethods.slice(0, topN);
    if (topMethods.length === 0) return this.methods.weightedSeasonalAvg(values, months, targetMonth, 1)[0];

    let totalWeight = 0, weightedSum = 0;
    for (const method of topMethods) {
      const methodFn = this.methods[method.key];
      if (!methodFn) continue;
      try {
        const pred = methodFn(values, months, targetMonth, 1);
        const weight = 1 / (method.mape + 0.1);
        weightedSum += pred[0] * weight;
        totalWeight += weight;
      } catch (e) { /* skip */ }
    }
    return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  },

  /**
   * Trimmed Mean Ensemble: drop highest & lowest, average rest.
   */
  trimmedMeanEnsemble(values, months, targetMonth, allResults, topN = 5) {
    const validMethods = allResults.filter(r => r.mape !== null && r.mape < 50);
    const top = validMethods.slice(0, topN);
    if (top.length < 3) return this.ensembleForecast(values, months, targetMonth, allResults, topN);

    const preds = [];
    for (const method of top) {
      const fn = this.methods[method.key];
      if (!fn) continue;
      try {
        const p = fn(values, months, targetMonth, 1);
        preds.push(p[0]);
      } catch (e) { /* skip */ }
    }
    if (preds.length < 3) return preds.length > 0 ? Math.round(preds.reduce((a, b) => a + b, 0) / preds.length) : 0;

    preds.sort((a, b) => a - b);
    const trimmed = preds.slice(1, -1);
    return Math.round(trimmed.reduce((a, b) => a + b, 0) / trimmed.length);
  },

  // ═══════════════════════════════════════════════════════════════
  // CONFIDENCE INTERVALS (Bootstrap)
  // ═══════════════════════════════════════════════════════════════

  computeConfidenceIntervals(values, months, targetMonth, bestMethodKey, nBoot = 500) {
    const methodFn = this.methods[bestMethodKey];
    if (!methodFn || values.length < 24) return null;

    // Compute residuals from best method (in-sample)
    const n = values.length;
    const residuals = [];
    for (let i = 12; i < n; i++) {
      try {
        const pred = methodFn(values.slice(0, i), months.slice(0, i), months[i], 1);
        if (pred[0] && isFinite(pred[0])) residuals.push(values[i] - pred[0]);
      } catch (e) { /* skip */ }
    }
    if (residuals.length < 10) return null;

    // Bootstrap: add random residual to forecast
    const baseForecast = methodFn(values, months, targetMonth, 1)[0];
    const bootstrapForecasts = [];
    for (let b = 0; b < nBoot; b++) {
      const randResidual = residuals[Math.floor(Math.random() * residuals.length)];
      bootstrapForecasts.push(baseForecast + randResidual);
    }
    bootstrapForecasts.sort((a, b) => a - b);

    const percentile = (pct) => {
      const idx = Math.floor(pct / 100 * nBoot);
      return Math.round(bootstrapForecasts[Math.min(idx, nBoot - 1)]);
    };

    return {
      point: Math.round(baseForecast),
      ci50: [percentile(25), percentile(75)],
      ci80: [percentile(10), percentile(90)],
      ci95: [percentile(2.5), percentile(97.5)],
      nBoot,
      residualStd: Math.sqrt(residuals.reduce((s, r) => s + r * r, 0) / residuals.length)
    };
  },

  // ═══════════════════════════════════════════════════════════════
  // COMPONENT-LEVEL FORECASTING
  // ═══════════════════════════════════════════════════════════════

  forecastComponent(name, values, months, options = {}) {
    const nonZero = values.filter(v => v > 0);
    const lastMonth = months[months.length - 1];
    const targetMonth = ((lastMonth) % 12) + 1;

    // Not enough data
    if (nonZero.length < 12) {
      return {
        name, hasEnoughData: false, forecast: null, backtest: null,
        decomposition: null, lastValue: values[values.length - 1] || 0,
        simpleForecast: this._simpleSeasonalForecast(values, months),
        bestMethod: 'TB mùa vụ (fallback)', mape: null, allMethods: [],
        confidenceInterval: null
      };
    }

    // Detect structural breaks
    const breakIdx = this._detectStructuralBreak(values);
    let effectiveValues = values, effectiveMonths = months;
    if (breakIdx > 0 && breakIdx > values.length * 0.3) {
      effectiveValues = values.slice(breakIdx);
      effectiveMonths = months.slice(breakIdx);
    }

    // Multi-method selection (15 methods)
    const holdout = Math.min(12, Math.floor(effectiveValues.length * 0.3));
    const selection = this.selectBestMethod(effectiveValues, effectiveMonths, holdout);

    // Generate forecasts
    let forecastValue;
    if (selection.bestMethodFn) {
      try {
        forecastValue = selection.bestMethodFn(effectiveValues, effectiveMonths, targetMonth, 1)[0];
      } catch (e) { forecastValue = NaN; }
    } else forecastValue = this._simpleSeasonalForecast(effectiveValues, effectiveMonths);

    // Ensemble forecasts
    let ensembleValue, trimmedValue;
    try { ensembleValue = this.ensembleForecast(effectiveValues, effectiveMonths, targetMonth, selection.allResults, 3); } catch (e) { ensembleValue = NaN; }
    try { trimmedValue = this.trimmedMeanEnsemble(effectiveValues, effectiveMonths, targetMonth, selection.allResults, 5); } catch (e) { trimmedValue = NaN; }

    // Select best forecast
    let usedForecast = selection.bestMAPE < 5 ? forecastValue : ensembleValue;
    let usedMethod = selection.bestMAPE < 5 ? selection.bestMethod : 'Ensemble (top 3)';

    // NaN Guard fallback chain
    if (!isFinite(usedForecast) || isNaN(usedForecast)) {
      usedForecast = isFinite(forecastValue) ? forecastValue : ensembleValue;
    }
    if (!isFinite(usedForecast) || isNaN(usedForecast)) {
      usedForecast = isFinite(trimmedValue) ? trimmedValue : null;
      usedMethod = 'Trimmed Mean';
    }
    if (!isFinite(usedForecast) || isNaN(usedForecast)) {
      usedForecast = this._simpleSeasonalForecast(effectiveValues, effectiveMonths);
      usedMethod = 'TB mùa vụ (fallback)';
    }
    if (!isFinite(usedForecast) || isNaN(usedForecast)) {
      // Last resort
      const sameMonthValues = [];
      for (let i = 0; i < effectiveValues.length; i++) {
        if (effectiveMonths[i] === targetMonth && effectiveValues[i] > 0) sameMonthValues.push(effectiveValues[i]);
      }
      if (sameMonthValues.length > 0) {
        let wSum = 0, wCount = 0;
        for (let i = 0; i < sameMonthValues.length; i++) {
          const w = i + 1; wSum += sameMonthValues[i] * w; wCount += w;
        }
        usedForecast = wSum / wCount; usedMethod = 'TB có trọng số';
      } else {
        usedForecast = values[values.length - 1] || 0; usedMethod = 'Giá trị gần nhất';
      }
    }

    // Confidence Intervals
    let ci = null;
    if (selection.bestMethodKey) {
      try { ci = this.computeConfidenceIntervals(effectiveValues, effectiveMonths, targetMonth, selection.bestMethodKey, 500); } catch (e) { /* skip */ }
    }

    // Full decomposition for visualization
    let decomposition = null;
    if (effectiveValues.filter(v => v > 0).length >= 24) {
      try { decomposition = Decomposition.decompose(effectiveValues, effectiveMonths, { trendDegree: 'auto', weightedYears: 3 }); } catch (e) { /* ignore */ }
    }

    const finalForecast = Math.round(usedForecast);
    const forecast = [{
      timeIndex: values.length, month: targetMonth,
      forecast: isFinite(finalForecast) ? finalForecast : Math.round(values[values.length - 1] || 0),
      monthLabel: this._monthLabel(targetMonth)
    }];

    // MAPE for display: use 6-month holdout too
    let mape6 = null;
    if (effectiveValues.length > 18) {
      const bt6 = this.backtestMethod(selection.bestMethodFn || this.methods.weightedSeasonalAvg, effectiveValues, effectiveMonths, 6);
      mape6 = bt6.mape;
    }

    return {
      name, hasEnoughData: true, decomposition, forecast,
      backtest: selection.bestBacktest,
      lastValue: values[values.length - 1],
      mape: selection.bestMAPE, mape6,
      bestMethod: usedMethod,
      bestMethodKey: selection.bestMethodKey,
      allMethods: selection.allResults,
      ensembleForecast: ensembleValue,
      trimmedForecast: trimmedValue,
      singleForecast: forecastValue,
      confidenceInterval: ci,
      r2: decomposition?.trend?.r2,
      trendType: decomposition?.trend?.type,
      seasonalIndices: decomposition?.seasonalIndices,
      structuralBreak: breakIdx > 0 ? breakIdx : null,
      effectiveDataLength: effectiveValues.length
    };
  },

  _detectStructuralBreak(values) {
    const n = values.length;
    if (n < 18) return -1;

    // Pass 1: Zero-to-active transition
    let lastZeroBlock = -1, consecutiveZeros = 0;
    for (let i = 0; i < n; i++) {
      if (values[i] === 0) { consecutiveZeros++; if (consecutiveZeros >= 6) lastZeroBlock = i; }
      else consecutiveZeros = 0;
    }
    if (lastZeroBlock > 0 && lastZeroBlock < n - 18) {
      for (let i = lastZeroBlock + 1; i < n; i++) { if (values[i] > 0) return i; }
    }

    // Pass 2: Level shift
    const windowSize = Math.min(6, Math.floor(n / 4));
    let maxShift = 0, breakIdx = -1;
    for (let i = windowSize; i < n - windowSize; i++) {
      const before = values.slice(i - windowSize, i).filter(v => v > 0);
      const after = values.slice(i, i + windowSize).filter(v => v > 0);
      if (before.length < 3 || after.length < 3) continue;
      const avgBefore = before.reduce((a, b) => a + b, 0) / before.length;
      const avgAfter = after.reduce((a, b) => a + b, 0) / after.length;
      if (avgBefore > 0) {
        const ratio = Math.abs(avgAfter - avgBefore) / avgBefore;
        if (ratio > maxShift && ratio > 0.3) { maxShift = ratio; breakIdx = i; }
      }
    }
    return (breakIdx > 0 && (n - breakIdx) >= 18) ? breakIdx : -1;
  },

  // ═══════════════════════════════════════════════════════════════
  // LEGACY METHODS (backward compatibility)
  // ═══════════════════════════════════════════════════════════════

  forecast(decomposition, numMonths = 1) {
    const { trend, seasonalIndices, irregularCorrection, values, months } = decomposition;
    const n = values.length;
    const lastMonth = months[n - 1];
    const forecasts = [];
    for (let i = 1; i <= numMonths; i++) {
      const futureT = n - 1 + i;
      const futureMonth = ((lastMonth - 1 + i) % 12) + 1;
      const trendValue = trend.predict(futureT);
      const seasonalValue = seasonalIndices[futureMonth];
      const irrCorr = (irregularCorrection && irregularCorrection[futureMonth]) || 1;
      forecasts.push({
        timeIndex: futureT, month: futureMonth,
        trend: trendValue, seasonal: seasonalValue, irregularCorr: irrCorr,
        forecast: Math.round(trendValue * seasonalValue * irrCorr),
        monthLabel: this._monthLabel(futureMonth)
      });
    }
    return forecasts;
  },

  backtest(values, months, holdout = 12, options = {}) {
    if (values.length <= holdout + 12) return { predictions: [], actuals: [], errors: [], mape: null, mae: null, rmse: null };
    const trainValues = values.slice(0, -holdout);
    const trainMonths = months.slice(0, -holdout);
    const testValues = values.slice(-holdout);
    const testMonths = months.slice(-holdout);

    const decomp = Decomposition.decompose(trainValues, trainMonths, {
      trendDegree: options.trendDegree || 'auto', weightedYears: options.weightedYears || 3, removeOutliers: true
    });

    const predictions = [], errors = [];
    for (let i = 0; i < holdout; i++) {
      const futureT = trainValues.length + i;
      const month = testMonths[i];
      const trendVal = decomp.trend.predict(futureT);
      const seasonalVal = decomp.seasonalIndices[month];
      const irrCorr = (decomp.irregularCorrection && decomp.irregularCorrection[month]) || 1;
      const predicted = Math.round(trendVal * seasonalVal * irrCorr);
      const actual = testValues[i];
      const absError = Math.abs(actual - predicted);
      const pctError = actual > 0 ? (absError / actual) * 100 : 0;
      predictions.push(predicted);
      errors.push({ actual, predicted, absError, pctError, month, monthLabel: this._monthLabel(month) });
    }

    const validErrors = errors.filter(e => e.actual > 0);
    const mape = validErrors.length > 0 ? validErrors.reduce((s, e) => s + e.pctError, 0) / validErrors.length : null;
    const mae = validErrors.length > 0 ? validErrors.reduce((s, e) => s + e.absError, 0) / validErrors.length : null;
    const rmse = validErrors.length > 0 ? Math.sqrt(validErrors.reduce((s, e) => s + e.absError ** 2, 0) / validErrors.length) : null;

    return { predictions, actuals: testValues, errors, mape, mae, rmse, decomposition: decomp };
  },

  _simpleSeasonalForecast(values, months) {
    return this.methods.weightedSeasonalAvg(values, months, ((months[months.length - 1]) % 12) + 1, 1)[0];
  },

  forecastAll(components, months, options = {}) {
    const results = {};
    let totalForecast = 0;
    for (const [name, values] of Object.entries(components)) {
      const result = this.forecastComponent(name, values, months, options);
      results[name] = result;
      if (result.hasEnoughData && result.forecast && result.forecast.length > 0) {
        totalForecast += result.forecast[0].forecast;
      } else if (result.simpleForecast) totalForecast += result.simpleForecast;
    }
    return { components: results, totalForecast };
  },

  // ═══════════════════════════════════════════════════════════════
  // UTILITY
  // ═══════════════════════════════════════════════════════════════

  formatNumber(num) {
    if (num === null || num === undefined || isNaN(num)) return '-';
    return Math.round(num).toLocaleString('vi-VN');
  },

  _monthLabel(month) {
    const labels = ['', 'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
                    'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
    return labels[month] || `T${month}`;
  },

  getQualityLevel(mape) {
    if (mape === null || mape === undefined) return 'unknown';
    if (mape <= 1.5) return 'excellent';
    if (mape <= 3) return 'good';
    if (mape <= 5) return 'acceptable';
    if (mape <= 10) return 'fair';
    return 'poor';
  },

  getQualityClass(mape) {
    const level = this.getQualityLevel(mape);
    switch (level) {
      case 'excellent': case 'good': return 'mape-good';
      case 'acceptable': return 'mape-warning';
      default: return 'mape-bad';
    }
  }
};
