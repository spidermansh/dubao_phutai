$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false

# ═══════════════════════════════════════════════
# EXTRACT UNDER 1M DATA  
# ═══════════════════════════════════════════════
$wb = $excel.Workbooks.Open("c:\Users\Admin\antigravity\Dubao-Phutai\bieu_mau_duoi_1tr_T6_2026.xlsx")
$ws = $wb.Sheets.Item(1)
$rows = $ws.UsedRange.Rows.Count
$cols = $ws.UsedRange.Columns.Count

Write-Host "=== UNDER 1M: $rows rows x $cols cols ==="

# Headers
$headers = @()
for ($c = 1; $c -le $cols; $c++) {
    $headers += $ws.Cells.Item(1, $c).Text.Trim()
}

# Output as JS
$sb = [System.Text.StringBuilder]::new()
[void]$sb.AppendLine("const DEFAULT_HEADERS = [")
$headerLine = ($headers | ForEach-Object { "`"$_`"" }) -join ", "
[void]$sb.AppendLine("  $headerLine")
[void]$sb.AppendLine("];")
[void]$sb.AppendLine("")
[void]$sb.AppendLine("const DEFAULT_DATA = [")

for ($r = 2; $r -le $rows; $r++) {
    $vals = @()
    for ($c = 1; $c -le $cols; $c++) {
        $cellVal = $ws.Cells.Item($r, $c).Value2
        if ($c -eq 1) {
            # Month column - keep as text
            $txt = $ws.Cells.Item($r, $c).Text.Trim()
            $vals += "`"$txt`""
        } else {
            if ($null -eq $cellVal -or $cellVal -eq "" -or $cellVal -eq "-") {
                $vals += "0"
            } else {
                $num = [Math]::Round([double]$cellVal, 0)
                $vals += "$num"
            }
        }
    }
    $line = "  [" + ($vals -join ", ") + "]"
    if ($r -lt $rows) { $line += "," }
    [void]$sb.AppendLine($line)
}
[void]$sb.AppendLine("];")

$outPath1 = "c:\Users\Admin\antigravity\Dubao-Phutai\js\default-data.js"
[System.IO.File]::WriteAllText($outPath1, $sb.ToString(), [System.Text.Encoding]::UTF8)
Write-Host "Written to $outPath1"
$wb.Close($false)

# ═══════════════════════════════════════════════
# EXTRACT OVER 1M DATA
# ═══════════════════════════════════════════════
$wb2 = $excel.Workbooks.Open("c:\Users\Admin\antigravity\Dubao-Phutai\bieu_mau_tren_1tr_T7_2026.xlsx")
$ws2 = $wb2.Sheets.Item(1)
$rows2 = $ws2.UsedRange.Rows.Count
$cols2 = $ws2.UsedRange.Columns.Count

Write-Host ""
Write-Host "=== OVER 1M: $rows2 rows x $cols2 cols ==="

$headers2 = @()
for ($c = 1; $c -le $cols2; $c++) {
    $headers2 += $ws2.Cells.Item(1, $c).Text.Trim()
}

$sb2 = [System.Text.StringBuilder]::new()
[void]$sb2.AppendLine("const OVER1M_HEADERS = [")
$headerLine2 = ($headers2 | ForEach-Object { "`"$_`"" }) -join ", "
[void]$sb2.AppendLine("  $headerLine2")
[void]$sb2.AppendLine("];")
[void]$sb2.AppendLine("")
[void]$sb2.AppendLine("const OVER1M_DATA = [")

for ($r = 2; $r -le $rows2; $r++) {
    $vals = @()
    for ($c = 1; $c -le $cols2; $c++) {
        $cellVal = $ws2.Cells.Item($r, $c).Value2
        if ($c -eq 1) {
            $txt = $ws2.Cells.Item($r, $c).Text.Trim()
            $vals += "`"$txt`""
        } else {
            if ($null -eq $cellVal -or $cellVal -eq "" -or $cellVal -eq "-") {
                $vals += "0"
            } else {
                $num = [Math]::Round([double]$cellVal, 0)
                $vals += "$num"
            }
        }
    }
    $line = "  [" + ($vals -join ", ") + "]"
    if ($r -lt $rows2) { $line += "," }
    [void]$sb2.AppendLine($line)
}
[void]$sb2.AppendLine("];")

$outPath2 = "c:\Users\Admin\antigravity\Dubao-Phutai\js\default-data-over1m.js"
[System.IO.File]::WriteAllText($outPath2, $sb2.ToString(), [System.Text.Encoding]::UTF8)
Write-Host "Written to $outPath2"
$wb2.Close($false)

$excel.Quit()
Write-Host ""
Write-Host "=== DONE ==="
