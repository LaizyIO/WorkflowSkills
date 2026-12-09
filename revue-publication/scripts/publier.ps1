# Sends a review to Laizy Revue with the agency key kept in the Windows credential manager.
#
# The key is read from the entry "laizy-revue" of the service "Slipstream" (target
# "laizy-revue.Slipstream", the way Slipstream's keyring writes its keys), put in LAIZY_REVUE_CLE for
# this process only, and removed at the end. It is never printed. If LAIZY_REVUE_CLE is already set,
# it is used as is. Every argument is passed to « revue-publication.mjs publier », or, when one of
# them is --application (wherever it is), the others to « revue-application.mjs publier » (a review of
# the client's application: no mockup).
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File publier.ps1 --sans-construire [--public client] …
#   powershell -NoProfile -ExecutionPolicy Bypass -File publier.ps1 --application --projet . [--dossier <id>] …
#
# To store the key, once, in a terminal (the key is typed in a masked prompt, never shown):
#   cmdkey /generic:laizy-revue.Slipstream /user:laizy-revue /pass
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments = @())

$ErrorActionPreference = "Stop"
# Node writes UTF-8: say so to the console, so that accents read right in any terminal.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Cible = if ($env:LAIZY_REVUE_CIBLE) { $env:LAIZY_REVUE_CIBLE } else { "laizy-revue.Slipstream" }

Add-Type -Namespace RevuePublication -Name Coffre -MemberDefinition @'
[DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
public static extern bool CredReadW(string target, int type, int flags, out System.IntPtr cred);
[DllImport("advapi32.dll")]
public static extern void CredFree(System.IntPtr cred);
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct CREDENTIAL { public int Flags; public int Type; public string TargetName; public string Comment; public long LastWritten; public int CredentialBlobSize; public System.IntPtr CredentialBlob; public int Persist; public int AttributeCount; public System.IntPtr Attributes; public string TargetAlias; public string UserName; }
public static string Lire(string cible) {
  System.IntPtr p;
  if (!CredReadW(cible, 1, 0, out p)) return null;
  try {
    var c = (CREDENTIAL)Marshal.PtrToStructure(p, typeof(CREDENTIAL));
    var octets = new byte[c.CredentialBlobSize];
    Marshal.Copy(c.CredentialBlob, octets, 0, octets.Length);
    // cmdkey and keyring write UTF-16; a key is ASCII: anything else means it was written as UTF-8.
    var texte = System.Text.Encoding.Unicode.GetString(octets);
    foreach (var ch in texte) if (ch > 127) return System.Text.Encoding.UTF8.GetString(octets).Trim();
    return texte.Trim();
  } finally { CredFree(p); }
}
'@

$posee = $false
if (-not $env:LAIZY_REVUE_CLE) {
  $cle = [RevuePublication.Coffre]::Lire($Cible)
  if (-not $cle) {
    Write-Error ("Pas de clé de l'agence pour Laizy Revue dans le Gestionnaire d'identifiants de Windows ($Cible). " +
      "Enregistre-la une fois dans un terminal : cmdkey /generic:$Cible /user:laizy-revue /pass")
    exit 1
  }
  $env:LAIZY_REVUE_CLE = $cle
  Remove-Variable cle
  $posee = $true
}
$Script = "revue-publication.mjs"
if ($Arguments -contains "--application") {
  $Script = "revue-application.mjs"
  $Arguments = @($Arguments | Where-Object { $_ -ne "--application" })
}
try {
  & node (Join-Path $PSScriptRoot $Script) publier @Arguments
  $code = $LASTEXITCODE
} finally {
  if ($posee) { Remove-Item Env:LAIZY_REVUE_CLE -ErrorAction SilentlyContinue }
}
exit $code
