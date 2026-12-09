# Sends a review to Laizy Revue with the agency key kept in the Windows credential manager.
#
# The key is read from the entry "laizy-revue" of the service "Slipstream" (target
# "laizy-revue.Slipstream", the way Slipstream's keyring writes its keys), put in LAIZY_REVUE_CLE for
# this process only, and removed at the end. It is never printed. If LAIZY_REVUE_CLE is already set,
# it is used as is. Every argument is passed to « revue-publication.mjs publier ».
#
# A review of the client's application (.revue/application.json in the project) is published by the
# same script, without a mockup. Before it, and before reading the key, `actions-serveur.mjs
# --verifier` (skill revue-dossier) must agree: .revue/actions.json present, in the form Laizy Revue
# reads, and in agreement with the server code today. Slipstream's script does not check that
# agreement; this one stops when it fails or cannot run. `--application` is still accepted and ignored:
# the script recognises the review by the declaration.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File publier.ps1 --sans-construire [--public client] …
#   powershell -NoProfile -ExecutionPolicy Bypass -File publier.ps1 --projet . [--dossier <id>] …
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

$Arguments = @($Arguments | Where-Object { $_ -ne "--application" })

# The project: --projet <dossier> (or --projet=<dossier>), otherwise the current folder.
$Projet = (Get-Location).Path
for ($i = 0; $i -lt $Arguments.Count; $i++) {
  if ($Arguments[$i] -eq "--projet" -and $i + 1 -lt $Arguments.Count) { $Projet = $Arguments[$i + 1] }
  elseif ($Arguments[$i] -like "--projet=*") { $Projet = $Arguments[$i].Substring(9) }
}
if (-not [System.IO.Path]::IsPathRooted($Projet)) { $Projet = Join-Path (Get-Location).Path $Projet }
$Projet = [System.IO.Path]::GetFullPath($Projet)

# An application review: actions.json must agree with the server code before anything leaves.
if (Test-Path -LiteralPath (Join-Path $Projet ".revue/application.json")) {
  $Actions = Join-Path $PSScriptRoot "../../revue-dossier/scripts/actions-serveur.mjs"
  if (-not (Test-Path -LiteralPath $Actions)) {
    Write-Error "Revue d'application : actions-serveur.mjs (skill revue-dossier) est introuvable, la concordance d'actions.json avec le code du serveur ne se vérifie pas. Rien n'est envoyé."
    exit 1
  }
  & node $Actions $Projet --verifier
  if ($LASTEXITCODE -ne 0) {
    Write-Error "Revue d'application : .revue/actions.json n'est pas d'accord avec le code du serveur (ci-dessus). Relance revue-dossier (étape des actions). Rien n'est envoyé."
    exit 1
  }
}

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
try {
  & node (Join-Path $PSScriptRoot "revue-publication.mjs") publier @Arguments
  $code = $LASTEXITCODE
} finally {
  if ($posee) { Remove-Item Env:LAIZY_REVUE_CLE -ErrorAction SilentlyContinue }
}
exit $code
