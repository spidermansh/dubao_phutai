/**
 * data-parser.js
 * Parse Excel data (from default-data.js or uploaded XLSX)
 */

const DataParser = {

  /**
   * Parse default data from DEFAULT_HEADERS/DEFAULT_DATA + OVER1M_HEADERS/OVER1M_DATA globals.
   */
  parseDefaultData() {
    if (typeof DEFAULT_HEADERS === 'undefined' || typeof DEFAULT_DATA === 'undefined') {
      throw new Error('Default data not found. Please upload an Excel file.');
    }
    // 1) Process under1m from DEFAULT_DATA (skip over1m columns)
    const result = this._processUnder1mData(DEFAULT_HEADERS, DEFAULT_DATA);

    // 2) If OVER1M_DATA is available, merge customer-level over1m data
    if (typeof OVER1M_HEADERS !== 'undefined' && typeof OVER1M_DATA !== 'undefined') {
      this._mergeOver1mDefaultData(result, OVER1M_HEADERS, OVER1M_DATA);
    }

    return result;
  },

  /**
   * Parse an uploaded XLSX file for Under 1M data.
   */
  parseExcelFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: 0 });
          
          if (jsonData.length < 2) {
            reject(new Error('File Excel không có đủ dữ liệu'));
            return;
          }

          const headers = jsonData[0].map(h => String(h || '').trim());
          const rows = jsonData.slice(1).filter(row => row[0]);
          
          const result = this._processUnder1mData(headers, rows);

          // If existing over1m data, keep it
          if (typeof OVER1M_HEADERS !== 'undefined' && typeof OVER1M_DATA !== 'undefined') {
            this._mergeOver1mDefaultData(result, OVER1M_HEADERS, OVER1M_DATA);
          }

          resolve(result);
        } catch (err) {
          reject(new Error('Lỗi đọc file Excel: ' + err.message));
        }
      };
      reader.onerror = () => reject(new Error('Không thể đọc file'));
      reader.readAsArrayBuffer(file);
    });
  },

  /**
   * Process under 1M data from headers/rows.
   * Skips "trên 1 triệu" column and its old sub-components.
   */
  _processUnder1mData(headers, rows) {
    const numCols = headers.length;
    
    // Find the "trên 1 triệu" column index
    let over1mColIdx = -1;
    for (let c = 1; c < numCols; c++) {
      if (headers[c] && headers[c].toLowerCase().includes('trên 1 triệu')) {
        over1mColIdx = c;
        break;
      }
    }
    
    // Parse months
    const monthsRaw = rows.map(row => String(row[0]));
    const parsedMonths = monthsRaw.map(m => this._parseMonth(m));
    
    // Build under1m component data
    const components = {};
    const under1mSubNames = [];
    const lastUnder1mCol = over1mColIdx > 0 ? over1mColIdx : numCols;
    
    for (let c = 2; c < lastUnder1mCol; c++) {
      const name = headers[c];
      if (!name) continue;
      components[name] = rows.map(row => Math.round(Number(row[c]) || 0));
      under1mSubNames.push(name);
    }

    // Under 1M total
    const under1mTotal = rows.map(r => Math.round(Number(r[1]) || 0));
    
    // Over 1M total from original data (will be overwritten by OVER1M_DATA if available)
    const over1mTotal = over1mColIdx > 0 
      ? rows.map(r => Math.round(Number(r[over1mColIdx]) || 0))
      : rows.map(() => 0);
    
    const totalValues = rows.map((r, i) => under1mTotal[i] + over1mTotal[i]);

    const monthNumbers = parsedMonths.map(m => m.month);
    const years = parsedMonths.map(m => m.year);
    const monthLabels = parsedMonths.map(m => `T${m.month}/${m.year}`);

    return {
      headers,
      monthsRaw,
      parsedMonths,
      monthNumbers,
      years,
      monthLabels,
      components,
      totalValues,
      under1m: {
        name: headers[1] || 'dưới 1 triệu',
        total: under1mTotal,
        subComponents: {},
        subNames: under1mSubNames
      },
      over1m: {
        name: 'trên 1 triệu',
        total: over1mTotal,
        subComponents: {},
        subNames: []
      },
      numRows: rows.length,
      numCols,
      dateRange: {
        start: monthLabels[0],
        end: monthLabels[monthLabels.length - 1],
        startYear: years[0],
        endYear: years[years.length - 1]
      }
    };
  },

  /**
   * Merge OVER1M customer-level data into the main data structure.
   * Also detects and handles ramp-up periods for new customers.
   */
  _mergeOver1mDefaultData(data, over1mHeaders, over1mRows) {
    const customerNames = [];
    const customerData = {};

    // Headers: col0="tháng", col1="Tổng trên 1 triệu", col2..N = customer names
    // IMPORTANT: Skip col 0 (tháng) AND col 1 (Tổng) — start from col 2
    for (let c = 2; c < over1mHeaders.length; c++) {
      const name = String(over1mHeaders[c] || '').trim();
      if (!name) continue;
      const rawValues = over1mRows.map(row => Math.round(Number(row[c]) || 0));
      
      // ═══ RAMP-UP DETECTION ═══
      const stableValues = this._trimRampUp(rawValues);
      
      customerNames.push(name);
      customerData[name] = stableValues;
      data.components[name] = stableValues;
    }

    data.over1m.subNames = customerNames;

    // Use the pre-computed total from column 1 (NOT re-summing customers)
    // This avoids double-counting since col 1 IS already the total
    const numMonths = data.numRows;
    const over1mTotal = over1mRows.map(row => Math.round(Number(row[1]) || 0));
    
    // Sanity check: ensure the total length matches
    data.over1m.total = over1mTotal.length >= numMonths 
      ? over1mTotal.slice(0, numMonths) 
      : [...over1mTotal, ...new Array(numMonths - over1mTotal.length).fill(0)];

    // Recalculate total values
    for (let i = 0; i < numMonths; i++) {
      data.totalValues[i] = data.under1m.total[i] + data.over1m.total[i];
    }
  },

  /**
   * Detect and trim ramp-up period for a customer's time series.
   * Ramp-up = first few months after connection where values are very low
   * compared to the stable operating level.
   * 
   * Strategy:
   * 1. Find first non-zero value
   * 2. Calculate median of non-zero values (excluding first 3 months)
   * 3. If first months are < 20% of median → mark as ramp-up (set to 0)
   * 4. Also handle intermittent zeros in early period
   */
  _trimRampUp(values) {
    const result = [...values];
    
    // Find first non-zero index
    let firstNonZero = -1;
    for (let i = 0; i < values.length; i++) {
      if (values[i] > 0) { firstNonZero = i; break; }
    }
    if (firstNonZero === -1) return result; // all zeros

    // Collect all non-zero values after first 6 months of operation
    const stableStart = firstNonZero + 6;
    const stableValues = [];
    for (let i = stableStart; i < values.length; i++) {
      if (values[i] > 0) stableValues.push(values[i]);
    }
    if (stableValues.length < 3) return result; // not enough stable data

    // Calculate median of stable values
    stableValues.sort((a, b) => a - b);
    const median = stableValues[Math.floor(stableValues.length / 2)];
    
    // Threshold: values < 15% of median are considered ramp-up
    const threshold = median * 0.15;
    
    // Trim ramp-up: from firstNonZero, check consecutive months
    // Stop trimming when value exceeds threshold and stays above
    for (let i = firstNonZero; i < Math.min(firstNonZero + 12, values.length); i++) {
      if (values[i] < threshold) {
        result[i] = 0; // Mark as ramp-up
      } else {
        // Check if next 2 months are also above threshold (sustained)
        let sustained = true;
        for (let j = i + 1; j < Math.min(i + 3, values.length); j++) {
          if (values[j] < threshold) { sustained = false; break; }
        }
        if (sustained) break; // Found stable start
        else result[i] = 0; // Isolated spike during ramp-up
      }
    }
    
    return result;
  },

  /**
   * Parse Vietnamese month string like "Thg1-18", "Thg12-25" → { month, year }
   */
  _parseMonth(monthStr) {
    const str = String(monthStr).trim();
    
    // Try "Thg{M}-{YY}" format
    const match1 = str.match(/Thg(\d{1,2})-(\d{2})/i);
    if (match1) {
      return {
        month: parseInt(match1[1]),
        year: 2000 + parseInt(match1[2])
      };
    }

    // Try "T{M}/{YYYY}" format
    const match2 = str.match(/T(\d{1,2})\/(\d{4})/);
    if (match2) {
      return {
        month: parseInt(match2[1]),
        year: parseInt(match2[2])
      };
    }

    // Try "{M}/{YY}" format
    const match3 = str.match(/(\d{1,2})\/(\d{2,4})/);
    if (match3) {
      const year = parseInt(match3[2]);
      return {
        month: parseInt(match3[1]),
        year: year < 100 ? 2000 + year : year
      };
    }

    // Fallback
    return { month: 1, year: 2020 };
  },

  /**
   * Get the last N years of data.
   */
  getLastNYears(data, n = 3) {
    const maxYear = Math.max(...data.years);
    const minYear = maxYear - n + 1;
    const indices = [];
    for (let i = 0; i < data.years.length; i++) {
      if (data.years[i] >= minYear) indices.push(i);
    }
    return indices;
  },

  /**
   * Get yearly summary (total by year × month)
   */
  getYearlySummary(values, parsedMonths) {
    const summary = {};
    for (let i = 0; i < values.length; i++) {
      const { month, year } = parsedMonths[i];
      if (!summary[year]) summary[year] = {};
      summary[year][month] = values[i];
    }
    return summary;
  },

  /**
   * Compute YoY growth rate for the latest month
   */
  getYoYGrowth(values, parsedMonths) {
    if (values.length < 13) return null;
    
    const lastIdx = values.length - 1;
    const lastMonth = parsedMonths[lastIdx].month;
    
    // Find same month last year
    for (let i = lastIdx - 1; i >= 0; i--) {
      if (parsedMonths[i].month === lastMonth && parsedMonths[i].year === parsedMonths[lastIdx].year - 1) {
        if (values[i] > 0) {
          return ((values[lastIdx] - values[i]) / values[i]) * 100;
        }
      }
    }
    return null;
  },

  /**
   * Generate an Excel template file for data update.
   * Contains all existing data + one empty row for the next month.
   * The empty row is highlighted in yellow.
   */
  generateTemplate(data) {
    if (!data) throw new Error('Chưa có dữ liệu để tạo biểu mẫu');

    // Use original headers (from DEFAULT_HEADERS or uploaded file)
    const headers = data.headers;

    // Build data rows from the original DEFAULT_DATA or reconstruct from data
    let dataRows;
    if (typeof DEFAULT_DATA !== 'undefined' && typeof DEFAULT_HEADERS !== 'undefined') {
      dataRows = DEFAULT_DATA.map(row => [...row]);
    } else {
      // Reconstruct from parsed data
      dataRows = [];
      for (let i = 0; i < data.numRows; i++) {
        const row = [data.monthsRaw[i]];
        for (let c = 1; c < data.numCols; c++) {
          // We need to reconstruct each column value
          // This is tricky since data is stored by component name
          row.push(0);
        }
        dataRows.push(row);
      }
    }

    // Determine next month label
    const lastParsed = data.parsedMonths[data.parsedMonths.length - 1];
    let nextMonth = lastParsed.month + 1;
    let nextYear = lastParsed.year;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear++;
    }
    const nextMonthLabel = `Thg${nextMonth}-${String(nextYear).slice(-2)}`;

    // Create empty row for next month
    const emptyRow = new Array(headers.length).fill('');
    emptyRow[0] = nextMonthLabel;

    // Build worksheet data
    const wsData = [
      headers,
      ...dataRows,
      emptyRow
    ];

    // Create worksheet
    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Style: set column widths
    const colWidths = headers.map((h, i) => {
      if (i === 0) return { wch: 12 };
      return { wch: Math.max(12, (h || '').length + 2) };
    });
    ws['!cols'] = colWidths;

    // Highlight the empty row (last data row) in yellow
    const emptyRowIdx = wsData.length - 1; // 0-indexed row
    for (let c = 0; c < headers.length; c++) {
      const cellRef = XLSX.utils.encode_cell({ r: emptyRowIdx, c });
      if (!ws[cellRef]) {
        ws[cellRef] = { t: 's', v: '' };
      }
      ws[cellRef].s = {
        fill: { fgColor: { rgb: 'FFFDE68A' } },
        font: { bold: true },
        border: {
          top: { style: 'thin', color: { rgb: 'FFD97706' } },
          bottom: { style: 'thin', color: { rgb: 'FFD97706' } },
          left: { style: 'thin', color: { rgb: 'FFD97706' } },
          right: { style: 'thin', color: { rgb: 'FFD97706' } }
        }
      };
    }

    // Also style header row
    for (let c = 0; c < headers.length; c++) {
      const cellRef = XLSX.utils.encode_cell({ r: 0, c });
      if (ws[cellRef]) {
        ws[cellRef].s = {
          fill: { fgColor: { rgb: 'FF1E3A5F' } },
          font: { bold: true, color: { rgb: 'FFFFFFFF' } },
          alignment: { horizontal: 'center' }
        };
      }
    }

    // Create workbook
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'SanLuongDien');

    // Add instruction sheet
    const instrData = [
      ['HƯỚNG DẪN CẬP NHẬT DỮ LIỆU'],
      [''],
      ['THÊM DỮ LIỆU THÁNG MỚI:'],
      ['1. Mở sheet "SanLuongDien"'],
      [`2. Dòng cuối (tô vàng) là tháng ${nextMonth}/${nextYear} - nhập dữ liệu mới vào đây`],
      ['3. Nhập sản lượng điện (kWh) cho từng thành phần phụ tải'],
      ['4. Cột "dưới 1 triệu" = TỔNG các thành phần dưới 1 triệu'],
      ['5. Cột "trên 1 triệu" = TỔNG các thành phần trên 1 triệu'],
      [''],
      ['SỬA DỮ LIỆU CŨ:'],
      ['- Có thể sửa BẤT KỲ ô dữ liệu nào trong các dòng cũ'],
      ['- Ví dụ: phát hiện sai số liệu tháng 3/2025 → sửa trực tiếp trên file'],
      ['- Có thể thêm nhiều dòng tháng mới (không chỉ 1 tháng)'],
      ['- Có thể xóa dòng tháng nếu dữ liệu sai hoàn toàn'],
      [''],
      ['6. Lưu file (.xlsx) và nhấn "📤 Cập nhật dữ liệu" để upload lại'],
      [''],
      ['GHI CHÚ:'],
      ['- ❌ KHÔNG thay đổi tên cột (dòng header)'],
      ['- ✅ CÓ THỂ sửa/thêm/xóa dữ liệu các dòng tháng'],
      ['- Giá trị 0 = không có sản lượng'],
      [`- Dữ liệu hiện tại: ${data.numRows} tháng (${data.dateRange.start} → ${data.dateRange.end})`],
      [`- Tháng cần nhập: ${nextMonth}/${nextYear}`],
      [`- Sau khi upload: hệ thống sẽ dự báo cho tháng ${nextMonth === 12 ? 1 : nextMonth + 1}/${nextMonth === 12 ? nextYear + 1 : nextYear}`]
    ];
    const instrWs = XLSX.utils.aoa_to_sheet(instrData);
    instrWs['!cols'] = [{ wch: 80 }];
    XLSX.utils.book_append_sheet(wb, instrWs, 'HuongDan');

    // Generate filename
    const fileName = `bieu_mau_san_luong_T${nextMonth}_${nextYear}.xlsx`;

    // Download
    XLSX.writeFile(wb, fileName);

    return { fileName, nextMonth, nextYear };
  },

  /**
   * Generate system-specific template
   */
  generateSystemTemplate(data, system) {
    if (!data) throw new Error('Chưa có dữ liệu để tạo biểu mẫu');

    const lastParsed = data.parsedMonths[data.parsedMonths.length - 1];
    let nextMonth = lastParsed.month + 1;
    let nextYear = lastParsed.year;
    if (nextMonth > 12) { nextMonth = 1; nextYear++; }
    const nextMonthLabel = `Thg${nextMonth}-${String(nextYear).slice(-2)}`;

    if (system === 'under1m') {
      // Under 1M: thành phần phụ tải (giữ format cũ nhưng chỉ gồm dưới 1 triệu)
      const headers = ['tháng', 'Tổng dưới 1 triệu', ...data.under1m.subNames];
      const dataRows = [];
      for (let i = 0; i < data.numRows; i++) {
        const row = [data.monthsRaw[i], data.under1m.total[i]];
        for (const name of data.under1m.subNames) {
          row.push(data.components[name]?.[i] || 0);
        }
        dataRows.push(row);
      }

      // Empty row for next month
      const emptyRow = new Array(headers.length).fill('');
      emptyRow[0] = nextMonthLabel;

      const wsData = [headers, ...dataRows, emptyRow];
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = headers.map((h, i) => ({ wch: i === 0 ? 12 : Math.max(14, (h || '').length + 2) }));

      // Highlight empty row
      const emptyRowIdx = wsData.length - 1;
      for (let c = 0; c < headers.length; c++) {
        const cellRef = XLSX.utils.encode_cell({ r: emptyRowIdx, c });
        if (!ws[cellRef]) ws[cellRef] = { t: 's', v: '' };
        ws[cellRef].s = { fill: { fgColor: { rgb: 'FFFDE68A' } }, font: { bold: true } };
      }

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'DuoiMotTrieu');

      const fileName = `bieu_mau_duoi_1tr_T${nextMonth}_${nextYear}.xlsx`;
      XLSX.writeFile(wb, fileName);
      return { fileName, nextMonth, nextYear };

    } else {
      // Over 1M: khách hàng (mỗi cột = 1 KH)
      const customerNames = data.over1m.subNames;
      const headers = ['tháng', 'Tổng trên 1 triệu', ...customerNames];
      const dataRows = [];
      for (let i = 0; i < data.numRows; i++) {
        const row = [data.monthsRaw[i], data.over1m.total[i]];
        for (const name of customerNames) {
          row.push(data.components[name]?.[i] || 0);
        }
        dataRows.push(row);
      }

      const emptyRow = new Array(headers.length).fill('');
      emptyRow[0] = nextMonthLabel;

      const wsData = [headers, ...dataRows, emptyRow];
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = headers.map((h, i) => ({ wch: i === 0 ? 12 : Math.max(16, (h || '').length + 2) }));

      const emptyRowIdx = wsData.length - 1;
      for (let c = 0; c < headers.length; c++) {
        const cellRef = XLSX.utils.encode_cell({ r: emptyRowIdx, c });
        if (!ws[cellRef]) ws[cellRef] = { t: 's', v: '' };
        ws[cellRef].s = { fill: { fgColor: { rgb: 'FFFDE68A' } }, font: { bold: true } };
      }

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'TrenMotTrieu');

      // Add instruction sheet
      const instr = [
        ['HƯỚNG DẪN CẬP NHẬT DỮ LIỆU TRÊN 1 TRIỆU'],
        [''],
        ['- Mỗi cột = 1 khách hàng (mã điểm đo / tên)'],
        ['- Mỗi dòng = 1 tháng'],
        ['- Nhập sản lượng điện (kWh) cho từng khách hàng'],
        ['- Cột "Tổng trên 1 triệu" = TỔNG tất cả khách hàng'],
        [''],
        ['THÊM KHÁCH HÀNG MỚI:'],
        ['- Thêm cột mới bên phải cột cuối cùng'],
        ['- Nhập tên KH vào dòng header'],
        ['- Các tháng trước khi KH tồn tại: nhập 0'],
        [''],
        ['SỬA DỮ LIỆU CŨ:'],
        ['- Có thể sửa bất kỳ ô nào'],
        ['- Lưu file và upload lại']
      ];
      const instrWs = XLSX.utils.aoa_to_sheet(instr);
      instrWs['!cols'] = [{ wch: 60 }];
      XLSX.utils.book_append_sheet(wb, instrWs, 'HuongDan');

      const fileName = `bieu_mau_tren_1tr_T${nextMonth}_${nextYear}.xlsx`;
      XLSX.writeFile(wb, fileName);
      return { fileName, nextMonth, nextYear };
    }
  },

  /**
   * Parse an uploaded Over 1M customer-level Excel file.
   * Format: col0=tháng, col1=Tổng, col2..N = customer names
   */
  parseOver1mCustomerFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const jsonData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: 0 });

          if (jsonData.length < 2) { reject(new Error('File không có đủ dữ liệu')); return; }

          const headers = jsonData[0];
          const rows = jsonData.slice(1).filter(r => r[0] && String(r[0]).trim());

          // Parse month column
          const parsedMonths = rows.map(r => this._parseMonth(r[0]));
          const monthsRaw = rows.map(r => String(r[0]));

          // Customer names (skip col 0=tháng, col 1=Tổng)
          const customerNames = [];
          const customerData = {};
          for (let c = 2; c < headers.length; c++) {
            const name = String(headers[c] || '').trim();
            if (!name) continue;
            customerNames.push(name);
            customerData[name] = rows.map(r => Math.round(Number(r[c]) || 0));
          }

          // Total column
          const total = rows.map(r => Math.round(Number(r[1]) || 0));

          resolve({
            parsedMonths,
            monthsRaw,
            customerNames,
            customerData,
            total,
            numRows: rows.length
          });
        } catch (err) {
          reject(new Error('Không thể đọc file trên 1 triệu: ' + err.message));
        }
      };
      reader.onerror = () => reject(new Error('Lỗi đọc file'));
      reader.readAsArrayBuffer(file);
    });
  },

  /**
   * Merge uploaded Over 1M customer data into main data structure
   */
  mergeOver1mData(data, over1mData) {
    // Replace over1m sub-components
    const oldSubNames = data.over1m.subNames;
    // Remove old over1m components from data.components
    for (const name of oldSubNames) {
      delete data.components[name];
    }

    // Set new customer data
    data.over1m.subNames = over1mData.customerNames;
    data.over1m.total = over1mData.total;

    for (const name of over1mData.customerNames) {
      data.components[name] = over1mData.customerData[name];
    }

    // Recalculate total values
    for (let i = 0; i < data.numRows; i++) {
      data.totalValues[i] = data.under1m.total[i] + (data.over1m.total[i] || 0);
    }

    // If new data has more rows, extend
    if (over1mData.numRows > data.numRows) {
      // TODO: handle different row counts
      console.warn('Over1m data has more rows than under1m — not yet supported');
    }
  }
};
