$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false

$files = Get-ChildItem 'c:\Users\Admin\antigravity\Dubao-Phutai\*.xlsx' | Where-Object { $_.Name -ne 'thong_ke_san_luong_dien_theo_thang.xlsx' }
$file = $files[0]
$wb = $excel.Workbooks.Open($file.FullName)
$ws = $wb.Sheets.Item(1)
$lastRow = $ws.UsedRange.Rows.Count
$lastCol = $ws.UsedRange.Columns.Count

$output = @()
$output += "// Auto-generated from $($file.Name)"
$output += "// Generated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
$output += ""

# Row 1 = Mã điểm đo, Row 2 = Tên KH
# Build headers: combine ID + name for clarity
$custHeaders = @()
$custHeaders += '"tháng"'
for ($c = 2; $c -le $lastCol; $c++) {
    $id = $ws.Cells.Item(1, $c).Text.Trim()
    $name = $ws.Cells.Item(2, $c).Text.Trim()
    $custHeaders += ('"' + $name + ' (' + $id + ')"')
}
$output += "const OVER1M_HEADERS = [$($custHeaders -join ',')];"
$output += ""

# Data rows (starting from row 3)
$output += "const OVER1M_DATA = ["
for ($r = 3; $r -le $lastRow; $r++) {
    $month = $ws.Cells.Item($r, 1).Text.Trim()
    if ($month -eq '') { continue }
    
    $rowVals = @()
    $rowVals += ('"' + $month + '"')
    for ($c = 2; $c -le $lastCol; $c++) {
        $raw = $ws.Cells.Item($r, $c).Value2
        if ($null -eq $raw -or $raw -eq '-' -or $raw -eq '') {
            $rowVals += '0'
        } else {
            $val = [Math]::Round([double]$raw)
            $rowVals += $val.ToString()
        }
    }
    $comma = if ($r -lt $lastRow) { ',' } else { '' }
    $output += "  [$($rowVals -join ',')]$comma"
}
$output += "];"
$output += ""

$outFile = 'c:\Users\Admin\antigravity\Dubao-Phutai\js\default-data-over1m.js'
$output | Out-File -FilePath $outFile -Encoding UTF8
Write-Host "Written to $outFile"
Write-Host "Customers: $($lastCol - 1), Months: $($lastRow - 2)"

$wb.Close($false)
$excel.Quit()
[System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
