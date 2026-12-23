param([switch]$Build)
$ErrorActionPreference='Stop'
Set-Location (Resolve-Path "$PSScriptRoot/../..")
$cfg = Get-Content -Raw ../../B75_STAND/local-auth-vars-b75.json | ConvertFrom-Json
$env:NEXT_PUBLIC_SUPABASE_URL=$env:SUPABASE_URL='http://127.0.0.1:32590'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY=$env:SUPABASE_ANON_KEY=$cfg.anonKey
$env:SUPABASE_SERVICE_ROLE_KEY=$cfg.adminKey
$env:DATABASE_URL=$env:SUPABASE_DB_URL='postgresql://postgres@127.0.0.1:55464/b7_5_stand'
$env:NEXT_PUBLIC_SITE_URL='http://127.0.0.1:32518'
$env:SSTATS_ENABLED='false'
$env:BONUS2_UNIFIED_ACCRUAL_ENABLED='true'
$env:ACHIEVEMENTS_ENABLED=$env:NEXT_PUBLIC_ACHIEVEMENTS_ENABLED=$env:BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED='true'
$env:NEXT_TELEMETRY_DISABLED='1'
if ($Build) { npm run build } else { npm run start -- --hostname 127.0.0.1 --port 32518 }
exit $LASTEXITCODE
