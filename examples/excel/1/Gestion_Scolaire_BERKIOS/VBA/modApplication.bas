Attribute VB_Name = "modApplication"
Option Explicit

Public Sub OuvrirApplication()
    frmMenu.Show
End Sub

Public Sub AfficherClasseur()
    On Error Resume Next
    ThisWorkbook.Windows(1).Visible = True
    Application.ExecuteExcel4Macro "SHOW.TOOLBAR(""Ribbon"",True)"
    Application.DisplayFormulaBar = True
    Application.DisplayStatusBar = True
    Application.DisplayFullScreen = False
End Sub

Public Function ProchainMatricule() As String
    Dim ws As Worksheet, lastRow As Long, n As Long
    Set ws = ThisWorkbook.Worksheets("Eleves")
    lastRow = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row
    n = lastRow
    ProchainMatricule = "EL-" & Format(Date, "yyyymm") & "-" & Format(n, "0000")
End Function

Public Function NomEleve(ByVal matricule As String) As String
    Dim f As Range, ws As Worksheet
    Set ws = ThisWorkbook.Worksheets("Eleves")
    Set f = ws.Columns(1).Find(What:=matricule, LookAt:=xlWhole, MatchCase:=False)
    If Not f Is Nothing Then NomEleve = Trim(ws.Cells(f.Row, 2).Value & " " & ws.Cells(f.Row, 3).Value & " " & ws.Cells(f.Row, 4).Value)
End Function

Public Sub ActualiserTableauBord()
    Application.CalculateFull
    ThisWorkbook.Worksheets("Accueil").Calculate
End Sub
