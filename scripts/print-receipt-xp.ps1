param(
  [Parameter(Mandatory = $true)]
  [string]$JsonPath
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$raw = [System.IO.File]::ReadAllText($JsonPath, [System.Text.UTF8Encoding]::new($false))
$data = $raw | ConvertFrom-Json

$printerName = [string]$data.printerName
if ([string]::IsNullOrWhiteSpace($printerName)) {
  throw "Printer nomi ko'rsatilmagan"
}

function Format-Num([double]$val) {
  $rounded = [math]::Round($val)
  $sign = ""
  if ($rounded -lt 0) {
    $sign = "-"
    $rounded = [math]::Abs($rounded)
  }
  $s = ([long]$rounded).ToString("N0", [System.Globalization.CultureInfo]::InvariantCulture) -replace ",", " "
  return "$sign$s"
}

function Format-Uzs([double]$val) {
  return "$(Format-Num $val) so'm"
}

$receipt = $data.receipt
$storeName = if ($receipt.storeName) { [string]$receipt.storeName } else { "iComp" }
$branchName = [string]$receipt.branchName
$branchAddress = [string]$receipt.branchAddress
$branchPhone = [string]$receipt.branchPhone
$receiptNumber = [string]$receipt.receiptNumber
$cashierName = [string]$receipt.cashierName
$paymentMethod = [string]$receipt.paymentMethod

$createdStr = [string]$receipt.createdAt
try {
  $dto = [DateTimeOffset]::Parse($createdStr)
  $tz = [TimeZoneInfo]::FindSystemTimeZoneById("West Asia Standard Time")
  $localDt = [TimeZoneInfo]::ConvertTime($dto, $tz)
  $dateDisplay = $localDt.ToString("dd.MM.yyyy HH:mm")
} catch {
  $dateDisplay = $createdStr
}

$items = @()
if ($receipt.items) {
  $items = @($receipt.items)
}

# Dinamik chek balandligini hisoblash (1/100 dyuym birlikda, eni 310 = ~78.7mm)
$estimatedHeight = 260 + ($items.Count * 42)
if ($paymentMethod -eq "cash") {
  $estimatedHeight += 42
}
if ($estimatedHeight -lt 320) {
  $estimatedHeight = 320
}

$pd = New-Object System.Drawing.Printing.PrintDocument
$pd.PrinterSettings.PrinterName = $printerName
if (-not $pd.PrinterSettings.IsValid) {
  throw "Printer topilmadi yoki yaroqsiz: $printerName"
}

$pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("iCompReceipt", 310, $estimatedHeight)

$pd.add_PrintPage({
  param($sender, $ev)

  $g = $ev.Graphics
  $g.PageUnit = [System.Drawing.GraphicsUnit]::Display # 100 DPI = 1/100 inch

  $left = 8
  $width = 282
  $right = $left + $width
  $y = 10

  $brush = [System.Drawing.Brushes]::Black
  $penDash = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, 1)
  $penDash.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash

  $fontTitle = New-Object System.Drawing.Font("Arial", 13, [System.Drawing.FontStyle]::Bold)
  $fontBold = New-Object System.Drawing.Font("Arial", 8.5, [System.Drawing.FontStyle]::Bold)
  $fontReg = New-Object System.Drawing.Font("Arial", 8, [System.Drawing.FontStyle]::Regular)
  $fontSmall = New-Object System.Drawing.Font("Arial", 7.5, [System.Drawing.FontStyle]::Regular)
  $fontTotal = New-Object System.Drawing.Font("Arial", 10.5, [System.Drawing.FontStyle]::Bold)

  $fmtCenter = New-Object System.Drawing.StringFormat
  $fmtCenter.Alignment = [System.Drawing.StringAlignment]::Center

  $fmtRight = New-Object System.Drawing.StringFormat
  $fmtRight.Alignment = [System.Drawing.StringAlignment]::Far

  $fmtLeft = New-Object System.Drawing.StringFormat
  $fmtLeft.Alignment = [System.Drawing.StringAlignment]::Near

  # Sarlavha
  $rect = New-Object System.Drawing.RectangleF($left, $y, $width, 24)
  $g.DrawString($storeName.ToUpper(), $fontTitle, $brush, $rect, $fmtCenter)
  $y += 22

  $rect = New-Object System.Drawing.RectangleF($left, $y, $width, 16)
  $g.DrawString($branchName, $fontBold, $brush, $rect, $fmtCenter)
  $y += 15

  if (-not [string]::IsNullOrWhiteSpace($branchAddress)) {
    $rect = New-Object System.Drawing.RectangleF($left, $y, $width, 26)
    $g.DrawString($branchAddress, $fontSmall, $brush, $rect, $fmtCenter)
    $y += 15
  }

  if (-not [string]::IsNullOrWhiteSpace($branchPhone)) {
    $rect = New-Object System.Drawing.RectangleF($left, $y, $width, 14)
    $g.DrawString("Tel: $branchPhone", $fontSmall, $brush, $rect, $fmtCenter)
    $y += 14
  }

  $y += 4
  $g.DrawLine($penDash, $left, $y, $right, $y)
  $y += 6

  # Chek ma'lumotlari
  $rows = @(
    @("Chek №:", "#$receiptNumber"),
    @("Sana:", $dateDisplay),
    @("Kassir:", $cashierName)
  )
  foreach ($r in $rows) {
    $g.DrawString($r[0], $fontSmall, $brush, $left, $y)
    $g.DrawString($r[1], $fontSmall, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 14)), $fmtRight)
    $y += 13
  }

  $y += 3
  $g.DrawLine($penDash, $left, $y, $right, $y)
  $y += 6

  $g.DrawString("Tovar", $fontBold, $brush, $left, $y)
  $g.DrawString("Summa", $fontBold, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 14)), $fmtRight)
  $y += 15

  foreach ($item in $items) {
    $pName = [string]$item.productName
    $qty = [int]$item.quantity
    $uPrice = [double]$item.unitPrice
    $lTotal = [double]$item.lineTotal

    $nameSize = $g.MeasureString($pName, $fontBold, $width)
    $nameHeight = [math]::Ceiling($nameSize.Height)
    $g.DrawString($pName, $fontBold, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, $nameHeight + 2)), $fmtLeft)
    $y += $nameHeight + 1

    $qtyLine = "$qty x $(Format-Num $uPrice) so'm"
    $sumLine = "$(Format-Num $lTotal) so'm"
    $g.DrawString($qtyLine, $fontSmall, $brush, $left, $y)
    $g.DrawString($sumLine, $fontSmall, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 14)), $fmtRight)
    $y += 15
  }

  $y += 3
  $g.DrawLine($penDash, $left, $y, $right, $y)
  $y += 7

  # Jami
  $g.DrawString("JAMI:", $fontTotal, $brush, $left, $y)
  $g.DrawString((Format-Uzs ([double]$receipt.totalAmount)), $fontTotal, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 20)), $fmtRight)
  $y += 20

  $payLabel = if ($paymentMethod -eq "cash") { "Naqd pul" } else { "Plastik karta" }
  $g.DrawString("To'lov turi:", $fontSmall, $brush, $left, $y)
  $g.DrawString($payLabel, $fontBold, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 14)), $fmtRight)
  $y += 14

  if ($paymentMethod -eq "cash" -and $null -ne $receipt.cashReceived) {
    $g.DrawString("Naqd berildi:", $fontSmall, $brush, $left, $y)
    $g.DrawString((Format-Uzs ([double]$receipt.cashReceived)), $fontSmall, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 14)), $fmtRight)
    $y += 13

    $g.DrawString("Qaytim:", $fontBold, $brush, $left, $y)
    $g.DrawString((Format-Uzs ([double]$receipt.changeAmount)), $fontBold, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 14)), $fmtRight)
    $y += 14
  }

  $y += 5
  $g.DrawLine($penDash, $left, $y, $right, $y)
  $y += 8

  $g.DrawString("Xaridingiz uchun rahmat!", $fontReg, $brush, (New-Object System.Drawing.RectangleF($left, $y, $width, 16)), $fmtCenter)

  $ev.HasMorePages = $false
})

$pd.Print()
