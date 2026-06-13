$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$wb = $excel.Workbooks.Open('c:\Users\Admin\antigravity\Dubao-Phutai\thong_ke_san_luong_dien_theo_thang.xlsx')

Write-Host "=== SHEETS ==="
foreach($ws in $wb.Worksheets) {
    Write-Host "  Sheet: $($ws.Name) - Rows: $($ws.UsedRange.Rows.Count) x Cols: $($ws.UsedRange.Columns.Count)"
}

Write-Host ""
Write-Host "=== HEADERS (Row 1-3) of Sheet 1 ==="
$ws1 = $wb.Worksheets.Item(1)
for($r=1; $r -le 3; $r++) {
    $row = @()
    for($c=1; $c -le [Math]::Min(35, $ws1.UsedRange.Columns.Count); $c++) {
        $val = $ws1.Cells.Item($r,$c).Text
        if($val -ne "") { $row += "C${c}:${val}" }
    }
    Write-Host "Row $r : $($row -join ' | ')"
}

Write-Host ""
Write-Host "=== SAMPLE DATA (Rows 4-10) ==="
for($r=4; $r -le [Math]::Min(10, $ws1.UsedRange.Rows.Count); $r++) {
    $row = @()
    for($c=1; $c -le [Math]::Min(35, $ws1.UsedRange.Columns.Count); $c++) {
        $val = $ws1.Cells.Item($r,$c).Text
        if($val -ne "") { $row += "C${c}:${val}" }
    }
    Write-Host "Row $r : $($row -join ' | ')"
}

Write-Host ""
Write-Host "=== LAST 5 ROWS ==="
$lastRow = $ws1.UsedRange.Rows.Count
for($r=[Math]::Max(4, $lastRow-4); $r -le $lastRow; $r++) {
    $row = @()
    for($c=1; $c -le [Math]::Min(35, $ws1.UsedRange.Columns.Count); $c++) {
        $val = $ws1.Cells.Item($r,$c).Text
        if($val -ne "") { $row += "C${c}:${val}" }
    }
    Write-Host "Row $r : $($row -join ' | ')"
}

# Check other sheets
if($wb.Worksheets.Count -gt 1) {
    Write-Host ""
    Write-Host "=== SHEET 2 HEADERS ==="
    $ws2 = $wb.Worksheets.Item(2)
    for($r=1; $r -le [Math]::Min(5, $ws2.UsedRange.Rows.Count); $r++) {
        $row = @()
        for($c=1; $c -le [Math]::Min(20, $ws2.UsedRange.Columns.Count); $c++) {
            $val = $ws2.Cells.Item($r,$c).Text
            if($val -ne "") { $row += "C${c}:${val}" }
        }
        Write-Host "Row $r : $($row -join ' | ')"
    }
}

$wb.Close($false)
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null
