$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$wb = $excel.Workbooks.Open('c:\Users\Admin\antigravity\Dubao-Phutai\thong_ke_san_luong_dien_theo_thang.xlsx')

Write-Host "=== ALL SHEETS ==="
foreach($ws in $wb.Worksheets) {
    Write-Host "  Sheet: $($ws.Name) - Rows: $($ws.UsedRange.Rows.Count) x Cols: $($ws.UsedRange.Columns.Count)"
}

# Sheet 1 headers rows 1-3
$ws1 = $wb.Worksheets.Item(1)
Write-Host ""
Write-Host "=== SHEET 1 HEADERS ==="
for($r=1; $r -le 3; $r++) {
    $row = @()
    for($c=1; $c -le [Math]::Min(35, $ws1.UsedRange.Columns.Count); $c++) {
        $val = $ws1.Cells.Item($r,$c).Text
        if($val.Trim() -ne "") { $row += "C${c}:${val}" }
    }
    Write-Host "Row $r : $($row -join ' | ')"
}

# Check all sheets for headers
for($s=2; $s -le $wb.Worksheets.Count; $s++) {
    $ws = $wb.Worksheets.Item($s)
    Write-Host ""
    Write-Host "=== SHEET $s ($($ws.Name)) HEADERS ==="
    for($r=1; $r -le [Math]::Min(5, $ws.UsedRange.Rows.Count); $r++) {
        $row = @()
        for($c=1; $c -le [Math]::Min(20, $ws.UsedRange.Columns.Count); $c++) {
            $val = $ws.Cells.Item($r,$c).Text
            if($val.Trim() -ne "") { $row += "C${c}:${val}" }
        }
        Write-Host "Row $r : $($row -join ' | ')"
    }
    Write-Host "..."
    $lr = $ws.UsedRange.Rows.Count
    for($r=[Math]::Max(6, $lr-2); $r -le $lr; $r++) {
        $row = @()
        for($c=1; $c -le [Math]::Min(20, $ws.UsedRange.Columns.Count); $c++) {
            $val = $ws.Cells.Item($r,$c).Text
            if($val.Trim() -ne "") { $row += "C${c}:${val}" }
        }
        Write-Host "Row $r : $($row -join ' | ')"
    }
}

$wb.Close($false)
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null
