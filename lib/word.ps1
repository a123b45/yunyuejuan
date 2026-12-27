param([string]$InputDocument, [string]$OutputPdf)
$ErrorActionPreference = "Stop"
$word = $null
$document = $null
try {
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $word.AutomationSecurity = 3
    $update = $word.Options.UpdateLinksAtOpen
    $word.Options.UpdateLinksAtOpen = $false
    $document = $word.Documents.Open($InputDocument, $false, $true, $false)
    $document.Repaginate()
    $document.ExportAsFixedFormat($OutputPdf, 17)
} finally {
    if ($document) { $document.Close(0) }
    if ($word) {
        if ($null -ne $update) { $word.Options.UpdateLinksAtOpen = $update }
        $word.Quit(0)
    }
}
