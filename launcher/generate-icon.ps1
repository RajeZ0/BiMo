Add-Type -AssemblyName System.Drawing

$outPath = Join-Path $PSScriptRoot "cv-tailor.ico"
$size = 64
$bmp = New-Object System.Drawing.Bitmap($size, $size)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

# High-contrast black rounded-feel square background (#09090B)
$bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 9, 9, 11))
$g.FillRectangle($bgBrush, 0, 0, $size, $size)

# Subtle crisp white inner border
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 228, 228, 231), 2)
$g.DrawRectangle($pen, 3, 3, $size - 7, $size - 7)

# Bold white "CV" centered
$font = New-Object System.Drawing.Font("Segoe UI", 24, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center
$sf.LineAlignment = [System.Drawing.StringAlignment]::Center
$rect = New-Object System.Drawing.RectangleF(0, 1, $size, $size)
$g.DrawString("CV", $font, $fgBrush, $rect, $sf)

# Save PNG bytes inside standard Vista+ ICO container (lossless, crisp at all DPIs)
$ms = New-Object System.IO.MemoryStream
$bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
$pngBytes = $ms.ToArray()

$fs = [System.IO.File]::Create($outPath)
$bw = New-Object System.IO.BinaryWriter($fs)
# ICONDIR header
$bw.Write([UInt16]0)        # Reserved
$bw.Write([UInt16]1)        # Type: ICO
$bw.Write([UInt16]1)        # Count: 1 image
# ICONDIRENTRY
$bw.Write([Byte]$size)      # Width
$bw.Write([Byte]$size)      # Height
$bw.Write([Byte]0)          # ColorCount
$bw.Write([Byte]0)          # Reserved
$bw.Write([UInt16]1)        # Planes
$bw.Write([UInt16]32)       # BitCount
$bw.Write([UInt32]$pngBytes.Length) # BytesInRes
$bw.Write([UInt32]22)       # ImageOffset (6 + 16)
$bw.Write($pngBytes)

$bw.Close()
$fs.Close()
$ms.Close()
$g.Dispose()
$bmp.Dispose()
Write-Output "Icono generado en: $outPath"
