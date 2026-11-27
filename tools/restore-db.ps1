param(
    [Parameter(Mandatory = $true)][string]$DumpFile,
    [string]$DatabaseUrl = $env:DATABASE_URL
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $DumpFile)) { throw "الملف غير موجود: $DumpFile" }
if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
    throw 'DATABASE_URL غير متوفر. مرّره كمعامل -DatabaseUrl أو كمتغير بيئة.'
}

$psql = (Get-Command psql -ErrorAction SilentlyContinue).Source
if (-not $psql) {
    $candidate = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($candidate) { $psql = $candidate.FullName }
}
if (-not $psql) {
    throw 'psql غير مثبت على الجهاز. ثبّت PostgreSQL client tools ثم أعد المحاولة.'
}

& $psql --dbname=$DatabaseUrl --file=$DumpFile
if ($LASTEXITCODE -ne 0) { throw "فشل الاستعادة برمز الخروج $LASTEXITCODE" }
Write-Output "RESTORE_OK $DumpFile"
