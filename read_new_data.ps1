$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false

# Read Under 1M file
$wb = $excel.Workbooks.Open("c:\Users\Admin\antigravity\Dubao-Phutai\bieu_mau_duoi_1tr_T6_2026.xlsx")
$ws = $wb.Sheets.Item(1)
$rows = $ws.UsedRange.Rows.Count
$cols = $ws.UsedRange.Columns.Count
Write-Host "=== UNDER 1M FILE ==="
Write-Host "Sheet: $($ws.Name), Rows: $rows, Cols: $cols"
Write-Host "--- Headers ---"
for ($c = 1; $c -le [Math]::Min($cols, 40); $c++) {
    Write-Host "  Col $c : $($ws.Cells.Item(1, $c).Text)"
}
Write-Host "--- Row 2 (first data) ---"
$line = ""
for ($c = 1; $c -le [Math]::Min($cols, 5); $c++) {
    $line += "$($ws.Cells.Item(2, $c).Text) | "
}
Write-Host $line
Write-Host "--- Last row (row $rows) ---"
$line = ""
for ($c = 1; $c -le [Math]::Min($cols, 5); $c++) {
    $line += "$($ws.Cells.Item($rows, $c).Text) | "
}
Write-Host $line
$wb.Close($false)

# Read Over 1M file
$wb2 = $excel.Workbooks.Open("c:\Users\Admin\antigravity\Dubao-Phutai\bieu_mau_tren_1tr_T7_2026.xlsx")
$ws2 = $wb2.Sheets.Item(1)
$rows2 = $ws2.UsedRange.Rows.Count
$cols2 = $ws2.UsedRange.Columns.Count
Write-Host ""
Write-Host "=== OVER 1M FILE ==="
Write-Host "Sheet: $($ws2.Name), Rows: $rows2, Cols: $cols2"
Write-Host "--- Headers ---"
for ($c = 1; $c -le [Math]::Min($cols2, 20); $c++) {
    Write-Host "  Col $c : $($ws2.Cells.Item(1, $c).Text)"
}
Write-Host "--- Row 2 (first data) ---"
$line = ""
for ($c = 1; $c -le [Math]::Min($cols2, 10); $c++) {
    $line += "$($ws2.Cells.Item(2, $c).Text) | "
}
Write-Host $line
Write-Host "--- Last row (row $rows2) ---"
$line = ""
for ($c = 1; $c -le [Math]::Min($cols2, 10); $c++) {
    $line += "$($ws2.Cells.Item($rows2, $c).Text) | "
}
Write-Host $line
$wb2.Close($false)

$excel.Quit()
