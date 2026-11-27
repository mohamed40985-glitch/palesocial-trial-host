param(
    [string]$DatabaseUrl = $env:DATABASE_URL,
    [string]$OutDir = (Join-Path (Split-Path -Parent $PSScriptRoot) 'backups')
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
    throw 'DATABASE_URL غير متوفر. مرّره كمعامل -DatabaseUrl أو كمتغير بيئة.'
}

$pgDump = (Get-Command pg_dump -ErrorAction SilentlyContinue).Source
if (-not $pgDump) {
    $candidate = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\pg_dump.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($candidate) { $pgDump = $candidate.FullName }
}
if (-not $pgDump) {
    throw 'pg_dump غير مثبت على الجهاز. ثبّت PostgreSQL client tools ثم أعد المحاولة.'
}

if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir -Force | Out-Null }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$file = Join-Path $OutDir "palesocial-$stamp.sql"

& $pgDump --dbname=$DatabaseUrl --format=plain --no-owner --no-privileges --file=$file
if ($LASTEXITCODE -ne 0) { throw "فشل pg_dump برمز الخروج $LASTEXITCODE" }
if (-not (Test-Path $file) -or (Get-Item $file).Length -eq 0) { throw "الملف الناتج فارغ: $file" }

Write-Output "BACKUP_OK $file $((Get-Item $file).Length) bytes"
