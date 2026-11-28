
$ErrorActionPreference = "Stop"

# Read only the two required public Supabase configuration values.
function Get-EnvValue {
    param([string]$Name)

    $line = Get-Content ".env.local" |
        Where-Object {
            $_ -match "^\s*$([regex]::Escape($Name))\s*="
        } |
        Select-Object -First 1

    if (-not $line) {
        throw "$Name is missing from .env.local"
    }

    $value = ($line -split "=", 2)[1].Trim()

    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or
        ($value.StartsWith("'") -and $value.EndsWith("'"))) {
        $value = $value.Substring(1, $value.Length - 2)
    }

    return $value
}

# Load Supabase URL and publishable key without displaying them.
$env:NEXT_PUBLIC_SUPABASE_URL = Get-EnvValue "NEXT_PUBLIC_SUPABASE_URL"
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = Get-EnvValue "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"

# Securely prompt for each test account password.
function Set-SecureEnvVariable {
    param(
        [string]$Name,
        [string]$Prompt
    )

    $secure = Read-Host $Prompt -AsSecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)

    try {
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)

        if ([string]::IsNullOrWhiteSpace($plain)) {
            throw "Password cannot be empty."
        }

        [Environment]::SetEnvironmentVariable($Name, $plain, "Process")
    }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        $secure.Dispose()
    }
}

Set-SecureEnvVariable "TEST_CREATOR1_PASSWORD" "Enter creator1 password"
Set-SecureEnvVariable "TEST_CREATOR2_PASSWORD" "Enter creator2 password"
Set-SecureEnvVariable "TEST_APPROVER1_PASSWORD" "Enter approver1 password"
Set-SecureEnvVariable "TEST_LEAD1_PASSWORD" "Enter lead1 password"

Write-Host ""
Write-Host "All six required variables are loaded into this PowerShell session."
Write-Host "You can now run the integration test."
