#requires -Version 5.1
<#
  db-init.ps1 - cria/atualiza o schema do faltaCalculada no PostgreSQL.

  Uso:
    powershell -File .\script\db-init.ps1                     # aplica o schema (prisma db push) - padrão
    powershell -File .\script\db-init.ps1 -Mode deploy        # aplica migrações versionadas
    powershell -File .\script\db-init.ps1 -Mode ddl           # aplica o DDL puro (script/ddl/01_schema.sql) via psql
    powershell -File .\script\db-init.ps1 -DatabaseUrl "postgresql://..."   # usa a URL só nesta execução

  Origem do DATABASE_URL (nesta ordem):
    1) parâmetro -DatabaseUrl
    2) variável de ambiente DATABASE_URL
    3) arquivo falta_calculada\.env

  Requisitos:
    - Node.js + npm
    - O modo "ddl" exige o cliente `psql` no PATH; os modos "push"/"deploy" não.
#>
[CmdletBinding()]
param(
  [ValidateSet("push", "deploy", "ddl")]
  [string]$Mode = "push",
  [string]$DatabaseUrl = ""
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDir    = (Resolve-Path (Join-Path $ScriptDir "..\falta_calculada")).Path
$DdlFile   = Join-Path $ScriptDir "ddl\01_schema.sql"

Write-Host "== faltaCalculada :: db-init ==" -ForegroundColor Cyan
Write-Host "App  : $AppDir"
Write-Host "DDL  : $DdlFile"
Write-Host "Modo : $Mode"

# --- resolve DATABASE_URL ----------------------------------------------------
if (-not $DatabaseUrl) { $DatabaseUrl = $env:DATABASE_URL }
if (-not $DatabaseUrl) {
  $envFile = Join-Path $AppDir ".env"
  if (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
    if ($line) {
      $DatabaseUrl = ($line -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
    }
  }
}
if (-not $DatabaseUrl) {
  throw "DATABASE_URL nao encontrada. Defina no .env, no ambiente, ou passe -DatabaseUrl."
}
$env:DATABASE_URL = $DatabaseUrl
Write-Host ("DB   : " + ($DatabaseUrl -replace '://([^:]+):[^@]+@', '://$1:****@'))

Push-Location $AppDir
try {
  if (-not (Test-Path "node_modules")) {
    Write-Host "-> npm install" -ForegroundColor Yellow
    npm install
  }

  switch ($Mode) {
    "push" {
      Write-Host "-> prisma db push" -ForegroundColor Yellow
      npx prisma db push
    }
    "deploy" {
      Write-Host "-> prisma migrate deploy" -ForegroundColor Yellow
      npx prisma migrate deploy
    }
    "ddl" {
      if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
        throw "psql nao encontrado no PATH. Use -Mode push (Prisma) ou instale o cliente do Postgres."
      }
      Write-Host "-> psql -f $DdlFile" -ForegroundColor Yellow
      psql $DatabaseUrl -v ON_ERROR_STOP=1 -f $DdlFile
    }
  }

  Write-Host "-> prisma generate" -ForegroundColor Yellow
  npx prisma generate

  Write-Host "OK: schema aplicado." -ForegroundColor Green
}
finally {
  Pop-Location
}
