VERSION 5.00
Begin VB.UserForm frmPaiement
   Caption         =   "Enregistrer un paiement"
   ClientHeight    =   5400
   ClientWidth     =   7200
   StartUpPosition =   2
   Begin VB.Label lblTitre
      Caption="ENREGISTREMENT D'UN PAIEMENT": Left=360: Top=240: Width=6500: Height=480: FontBold=-1: FontSize=15
   End
   Begin VB.Label lMat
      Caption="Matricule élève": Left=360: Top=1080: Width=1800: Height=300
   End
   Begin VB.TextBox txtMatricule
      Left=2400: Top=1020: Width=4200: Height=300
   End
   Begin VB.Label lNom
      Caption="Élève": Left=360: Top=1620: Width=1800: Height=300
   End
   Begin VB.TextBox txtEleve
      Left=2400: Top=1560: Width=4200: Height=300
      Locked=-1
   End
   Begin VB.Label lMotif
      Caption="Motif": Left=360: Top=2160: Width=1800: Height=300
   End
   Begin VB.TextBox txtMotif
      Left=2400: Top=2100: Width=4200: Height=300
   End
   Begin VB.Label lMontant
      Caption="Montant": Left=360: Top=2700: Width=1800: Height=300
   End
   Begin VB.TextBox txtMontant
      Left=2400: Top=2640: Width=2400: Height=300
   End
   Begin VB.Label lMode
      Caption="Mode paiement": Left=360: Top=3240: Width=1800: Height=300
   End
   Begin VB.ComboBox cboMode
      Left=2400: Top=3180: Width=3000: Height=300
   End
   Begin VB.Label lRecu
      Caption="Reçu par": Left=360: Top=3780: Width=1800: Height=300
   End
   Begin VB.TextBox txtRecu
      Left=2400: Top=3720: Width=3000: Height=300
   End
   Begin VB.CommandButton cmdEnregistrer
      Caption="ENREGISTRER ET IMPRIMER": Left=2400: Top=4440: Width=3000: Height=600
   End
   Begin VB.CommandButton cmdFermer
      Caption="FERMER": Left=5520: Top=4440: Width=1200: Height=600
   End
End
Attribute VB_Name = "frmPaiement"
Attribute VB_PredeclaredId = True
Option Explicit

Private Sub UserForm_Initialize()
    cboMode.AddItem "Espèces": cboMode.AddItem "Mobile Money"
    cboMode.AddItem "Virement": cboMode.AddItem "Banque": cboMode.AddItem "Chèque"
End Sub

Private Sub txtMatricule_Change()
    txtEleve.Value = NomEleve(Trim(txtMatricule.Value))
End Sub

Private Sub cmdEnregistrer_Click()
    Dim ws As Worksheet, r As Long, ref As String, f As Range, ews As Worksheet
    If NomEleve(Trim(txtMatricule.Value)) = "" Then
        MsgBox "Matricule introuvable. Vérifiez l'identifiant de l'élève.", vbExclamation: Exit Sub
    End If
    If Not IsNumeric(txtMontant.Value) Or Val(txtMontant.Value) <= 0 Then
        MsgBox "Saisissez un montant supérieur à zéro.", vbExclamation: Exit Sub
    End If
    Set ews = ThisWorkbook.Worksheets("Eleves")
    Set f = ews.Columns(1).Find(What:=Trim(txtMatricule.Value), LookAt:=xlWhole)
    Set ws = ThisWorkbook.Worksheets("Paiements")
    r = ws.Cells(ws.Rows.Count, 1).End(xlUp).Row + 1
    ref = "REC-" & Format(Now, "yyyymmdd-hhnnss")
    ws.Cells(r, 1).Value = ref
    ws.Cells(r, 2).Value = Date
    ws.Cells(r, 3).Value = Trim(txtMatricule.Value)
    ws.Cells(r, 4).Value = NomEleve(Trim(txtMatricule.Value))
    ws.Cells(r, 5).Value = ews.Cells(f.Row, 7).Value
    ws.Cells(r, 6).Value = txtMotif.Value
    ws.Cells(r, 7).Value = CDbl(txtMontant.Value)
    ws.Cells(r, 8).Value = cboMode.Value
    ws.Cells(r, 9).Value = txtRecu.Value
    ActualiserTableauBord
    MsgBox "Paiement enregistré. Référence : " & ref, vbInformation
    Unload Me
End Sub

Private Sub cmdFermer_Click()
    Unload Me
End Sub
