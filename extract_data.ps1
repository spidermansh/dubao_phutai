$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$wb = $excel.Workbooks.Open('c:\Users\Admin\antigravity\Dubao-Phutai\thong_ke_san_luong_dien_theo_thang.xlsx')
$ws = $wb.Worksheets.Item(1)
$rows = $ws.UsedRange.Rows.Count
$cols = $ws.UsedRange.Columns.Count

Write-Host "Rows: $rows, Cols: $cols"

# Extract headers
$headers = @()
for ($c=1; $c -le $cols; $c++) {
    $h = $ws.Cells.Item(1, $c).Text.Trim()
    $headers += $h
}

# Build JS output
$sb = [System.Text.StringBuilder]::new()
[void]$sb.AppendLine("// Auto-generated from thong_ke_san_luong_dien_theo_thang.xlsx")
[void]$sb.AppendLine("// Generated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")
[void]$sb.AppendLine("")

# Headers as array
$headerJson = "[" + (($headers | ForEach-Object { '"' + $_.Replace('"','\"') + '"' }) -join ",") + "]"
[void]$sb.AppendLine("const DEFAULT_HEADERS = $headerJson;")
[void]$sb.AppendLine("")
[void]$sb.AppendLine("const DEFAULT_DATA = [")

for ($r=2; $r -le $rows; $r++) {
    $row = @()
    for ($c=1; $c -le $cols; $c++) {
        if ($c -eq 1) {
            $val = $ws.Cells.Item($r, $c).Text.Trim()
            $row += ('"' + $val + '"')
        } else {
            $numVal = $ws.Cells.Item($r, $c).Value2
            if ($numVal -eq $null -or $numVal -eq '') {
                $row += "0"
            } else {
                $row += [math]::Round([double]$numVal, 0)
            }
        }
    }
    $line = "  [" + ($row -join ",") + "]"
    if ($r -lt $rows) { $line += "," }
    [void]$sb.AppendLine($line)
}

[void]$sb.AppendLine("];")

$sb.ToString() | Out-File -FilePath "c:\Users\Admin\antigravity\Dubao-Phutai\js\default-data.js" -Encoding UTF8
Write-Host "Done! Exported $($rows-1) rows x $cols cols"
Write-Host "Headers: $($headers -join ' | ')"

$wb.Close($false)
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null
