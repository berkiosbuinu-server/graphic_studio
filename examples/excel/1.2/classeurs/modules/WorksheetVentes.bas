Attribute VB_Name = "FeuilVentes"
Option Explicit

Private Sub Worksheet_Change(ByVal Target As Range)
    If Target.Address = "$C$2" Then
        Range("E2").Value = Range("C2").Value
    End If
End Sub
