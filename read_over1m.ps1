$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false

$files = Get-ChildItem 'c:\Users\Admin\antigravity\Dubao-Phutai\*.xlsx' | Where-Object { $_.Name -ne 'thong_ke_san_luong_dien_theo_thang.xlsx' }
$file = $files[0]
$wb = $excel.Workbooks.Open($file.FullName)
$ws = $wb.Sheets.Item(1)
$lastRow = $ws.UsedRange.Rows.Count
$lastCol = $ws.UsedRange.Columns.Count

# For each customer column, find first non-zero, non-dash value
Write-Host "=== CUSTOMER START DATES ==="
for ($c = 2; $c -le $lastCol; $c++) {
    $custID = $ws.Cells.Item(1, $c).Text
    $custName = $ws.Cells.Item(2, $c).Text
    for ($r = 3; $r -le $lastRow; $r++) {
        $val = $ws.Cells.Item($r, $c).Text.Trim()
        if ($val -ne '' -and $val -ne '-' -and $val -ne '0') {
            $month = $ws.Cells.Item($r, 1).Text
            Write-Host "Col$c | $custID | Start: $month | First: $val | Name: $custName"
            break
        }
    }
}

# Print rows 3-20 for all columns to see early pattern
Write-Host "`n=== ROWS 3-20 (months + values) ==="
for ($r = 3; $r -le 20; $r++) {
    $row = @()
    for ($c = 1; $c -le $lastCol; $c++) {
        $row += $ws.Cells.Item($r, $c).Text
    }
    Write-Host ($row -join ' | ')
}

# Print some specific rows to see when customers started appearing
Write-Host "`n=== ROWS 30-40 ==="
for ($r = 30; $r -le 40; $r++) {
    $row = @()
    for ($c = 1; $c -le $lastCol; $c++) {
        $row += $ws.Cells.Item($r, $c).Text
    }
    Write-Host ($row -join ' | ')
}

$wb.Close($false)
$excel.Quit()
[System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
