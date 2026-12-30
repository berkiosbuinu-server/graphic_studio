Attribute VB_Name = "ModuleVentes"
Option Explicit

Public Sub EnregistrerVente()
    Dim prochaineLigne As Long
    prochaineLigne = 2
    If Range("B2").Value = "" Then
        MsgBox "Le client est obligatoire"
    Else
        Range("E2").Value = Range("C2").Value
        MsgBox "Vente prête à être enregistrée"
    End If
End Sub
