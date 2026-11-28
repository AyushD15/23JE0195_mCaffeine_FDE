
$ErrorActionPreference = "Stop"

# Read Supabase public configuration from .env.local
$envFile = Join-Path (Get-Location) ".env.local"

if (-not (Test-Path -LiteralPath $envFile)) {
    throw ".env.local was not found. Run this script from the project root."
}

function Get-DotEnvValue {
    param(
        [string]$Name,
        [string]$Path
    )

    $escapedName = [regex]::Escape($Name)
    $line = Get-Content -LiteralPath $Path |
        Where-Object { $_ -match "^\s*$escapedName\s*=" } |
        Select-Object -First 1

    if (-not $line) {
        throw "Could not find $Name in .env.local"
    }

    $value = ($line -split "=", 2)[1].Trim()

    if ($value.Length -ge 2) {
        if (($value.StartsWith('"') -and $value.EndsWith('"')) -or
            ($value.StartsWith("'") -and $value.EndsWith("'"))) {
            $value = $value.Substring(1, $value.Length - 2)
        }
    }

    if ([string]::IsNullOrWhiteSpace($value)) {
        throw "$Name is empty in .env.local"
    }

    return $value
}

# Set public configuration in this PowerShell session
$env:NEXT_PUBLIC_SUPABASE_URL = Get-DotEnvValue "NEXT_PUBLIC_SUPABASE_URL" $envFile
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = Get-DotEnvValue "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" $envFile
$env:PO_TEST_APP_URL = "http://localhost:3000"

# Convert secure password input into process environment variables
function ConvertFrom-SecureInput {
    param([System.Security.SecureString]$Value)

    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)

    try {
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
}

Write-Host ""
Write-Host "Enter the four test account passwords."
Write-Host "Your password characters will remain hidden while typing."
Write-Host ""

$env:TEST_CREATOR1_PASSWORD = ConvertFrom-SecureInput (Read-Host "creator1@example.com password" -AsSecureString)
$env:TEST_CREATOR2_PASSWORD = ConvertFrom-SecureInput (Read-Host "creator2@example.com password" -AsSecureString)
$env:TEST_APPROVER1_PASSWORD = ConvertFrom-SecureInput (Read-Host "approver1@example.com password" -AsSecureString)
$env:TEST_LEAD1_PASSWORD = ConvertFrom-SecureInput (Read-Host "lead1@example.com password" -AsSecureString)

Write-Host ""
Write-Host "Test environment variables loaded into this PowerShell session."
